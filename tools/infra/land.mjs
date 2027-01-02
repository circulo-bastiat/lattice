// tools/infra/land.mjs <pr> - run by .github/workflows/land.yml on a self-hosted runner. Never by a session.
// Test-merge the PR onto master, build, core suite; green -> merge through the API pinned to the tested head sha;
// conflict or red -> back to the queue with the branch KEPT (label needs-rebase on the issue, comment says why).
import { gitExec } from './gitenv.mjs';
import { burnLabelsToClear } from './claimfilter.mjs';
import { updateLocalCopy } from './localcopy.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, symlinkSync, unlinkSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scanDiff, fmt as fmtHits } from '../secretscan.mjs';
import { gh, ghAll, ROOT, findUnder, busIssue } from './gh.mjs';
import { withHostRetry } from './hostload.mjs';
import { mergeLists } from './listmerge.mjs';
import { regenClassmap } from './classmapregen.mjs';   // #11906: the generated class map is regenerated on the tested tree, never bounced as a conflict
import { workIssue, busBranch, isBusIssue } from './branchissue.mjs';
import { coveredFor, withCovered } from './coveredblock.mjs';   // #11908
import { orderQueue } from './queueorder.mjs';
import { pickBatch, mergeBatch, BATCH_DEFAULT, backoffAfter, singleHead, failedIds, suspects, halves } from './landbatch.mjs';
import { dirtyTracked } from './landtree.mjs';
import { syncGolden } from './golden.mjs';
import { publishPhone } from './phonepublish.mjs';

const sh = (c, a, o = {}) => spawnSync(c, a, { cwd: ROOT, encoding: 'utf8', ...o });
// #6767 (Dan, 13 Oct): TEST_REMOTE=mirror runs the core + anti-vacuity suites on free hosted runners in the public test mirror
// (tools/infra/mirror.mjs pushes a scrubbed snapshot of this merged tree and returns its output); build + merge stay here.
const REMOTE = process.env.MCLITE_TEST_REMOTE === 'mirror';
const suite = (args, o = {}) => REMOTE
  ? sh('node', ['tools/infra/mirror.mjs', 'run', '--', ...args], { maxBuffer: 1 << 26, timeout: 95 * 60e3 })
  : sh('node', ['tools/suite.mjs', ...args], { maxBuffer: 1 << 26, env: { ...process.env, MCLITE_PRESET: 'medium' }, ...o });
// actions/checkout already stored the job's credentials for github.com; adding our own header makes GitHub
// reject the request ("Duplicate header: Authorization"), and an error message would print it.
// #7765: test impact analysis - the stages whose mapped files the diff touches + a seeded sample, on top of --core (prints what and why)
const tiaRun = (label) => {
  try {
    const p = sh('node', ['tools/infra/tia.mjs', 'select', '--diff', 'origin/master..HEAD'], { maxBuffer: 1 << 24 });
    console.log(`${label}: ${p.stdout}${p.stderr}`);
    const ids = (p.stdout.match(/^IDS (.*)$/m) || [])[1];
    return ids ? suite(['--fast', '--only', ids]) : null;
  } catch (e) { console.log(`${label}: tia selection failed (${e.message}); core only`); return null; }
};
const git = (...a) => gitExec(a, { cwd: ROOT, encoding: 'utf8' }).trim();
// GitHub's concurrency group keeps only the NEWEST pending run and cancels the others, so a lander run never lands
// "its" PR only: it drains EVERY open PR labelled `land`, oldest first. Any surviving run empties the whole queue.
import { setPriority, constants as OS } from 'node:os';
import { logEvidence } from './browserslots.mjs';
import { sweep as rebaseSweep } from './autorebase.mjs';
import { landerKeepsOpen } from './required.mjs';
import { judge, splitByKind, dropUnfit } from './vacuity.mjs';
import { guard, APPROVAL } from './verifierguard.mjs';
import { parseOwed, owedTracked } from './owedclose.mjs';   // #11907
import { heldSevere } from './severehold.mjs';   // #14870
try { setPriority(0, OS.priority.PRIORITY_BELOW_NORMAL); } catch { /* #3921: not permitted: run as before */ }
logEvidence('lander start', ROOT);
try { const w = syncGolden(ROOT); if (w.length) console.log(`golden: ${w.length} referee golden file(s) copied from the store branch (${w.slice(0, 6).join(', ')}${w.length > 6 ? ' ...' : ''})`); } catch (e) { console.log('golden sync failed (refchecks may SKIP):', String(e.message).slice(0, 160)); }   // #6524
const LATTICE = process.env.MCLITE_LANDER === 'lattice';   // #10420: run by the mirror's land.yml, started by the hosted brain tick; no private-repo workflow is dispatched from here
const HOSTED = process.env.MCLITE_HOSTED === '1';   // a GitHub-hosted runner (Dan, 6 Oct): no PC folders, no Projects copy here
const DATA = process.env.MCLITE_DATA;   // data folders: this machine's synced Projects\mclite (set at SETUP-PC time)
const madeLinks = [];   // #136: the data junctions this run made are removed when it ends (the link only, never the data behind it)
process.on('exit', () => { for (const l of madeLinks) try { unlinkSync(l); } catch {} });
for (const d of ['jars', '.mcdata', '.mcsnd', '.chromium', '.decomp'])   // never assets/: it is generated per checkout (D-6)
  if (DATA && existsSync(join(DATA, d)) && !existsSync(join(ROOT, d))) { symlinkSync(join(DATA, d), join(ROOT, d), 'junction'); madeLinks.push(join(ROOT, d)); }
git('config', 'user.name', 'MC-Lite lander'); git('config', 'user.email', 'lander@mclite.invalid');

// What a bounce comment shows: the RED rows and each failed stage's own output, never the raw tail (28 Sept: the tail
// was the suite's skip list, so three bounces said nothing about which check was red).
export function reds(out) {
  const keep = []; const seen = new Set(); let block = 0;
  for (const l of (out || '').split('\n')) {
    if (/^ [✓✗·] \S+\s+\d+ ms/.test(l) || /^(skipped|===)/.test(l)) block = 0;   // a stage's block ends at the next row
    if (/^ ✗ /.test(l) && !seen.has(l)) { seen.add(l); keep.push(l); }
    if (/^──── .* FAILED ────/.test(l)) { block = 26; keep.push(''); }
    if (block) { keep.push(l); block--; }
  }
  return keep.length ? keep.join('\n').slice(0, 3500) : out;
}

// #5760: the single path and the batch path share these.
const BATCH = Number(process.env.MCLITE_LAND_BATCH ?? BATCH_DEFAULT);   // PRs tested together; 0 or 1 = the old one-at-a-time lander
let batchOff = 0;   // single-PR rounds still to run after a red batch (finds the culprit exactly as before)
let redMembers = new Set();   // #9640: the PRs of the last red batch; the single rounds that follow go to them first
let bisectQ = [];   // #9849: groups of a red batch still to be tested (first half, second half), each as its own batch round
let narrowRest = null;   // #9743: the other members while the lander tests the one suspect of a red batch alone
const pendingAfter = [];   // the async bookkeeping of landed PRs; awaited before the auto-rebase sweep and before the run ends

// #9889: a burn-verdict `blocked` on an issue whose PR is open/bounced is stale; autorebase's `blocked` (no burn-blocked) stays
const clearBurnBlock = async (issue) => {
  const il = ((await gh('GET', `/repos/{repo}/issues/${issue}`).catch(() => null))?.labels || []).map((l) => l.name);
  for (const l of burnLabelsToClear(il)) await gh('DELETE', `/repos/{repo}/issues/${issue}/labels/${l}`).catch(() => {});
};
const bounceOne = async (n, issue, why, detail) => {
  await gh('POST', `/repos/{repo}/issues/${n}/comments`, { body: `**Lander:** ${why}\n\n\`\`\`\n${(detail || '').slice(-3500)}\n\`\`\`` });
  await gh('DELETE', `/repos/{repo}/issues/${n}/labels/land`).catch(() => {});
  if (issue) await gh('POST', `/repos/{repo}/issues/${issue}/labels`, { labels: ['needs-rebase'] });
  if (issue) await clearBurnBlock(issue);
  console.log('BOUNCED', n, why); return 'bounced';
};

// ANTI-VACUITY, enforced here instead of trusted to the session (D-30): every check the given PRs ADD must break its own
// data and report it caught ("<n> breaks caught", n > 0), or the lander will not merge it. null = fine, else {why, out}.
function antiVacuity(ranges) {
  const added = ranges.flatMap((r) => git('diff', '--name-only', '--diff-filter=A', r, '--', 'tools/stages.d/').split('\n').filter(Boolean));
  const unfit = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'tools', 'hosted-unfit.json'), 'utf8')); } catch { return {}; } })();
  const ids = dropUnfit(added.flatMap((f) => { try { return JSON.parse(readFileSync(join(ROOT, f), 'utf8')).map((e) => e.id); } catch { return []; } }), unfit);   // hosted-unfit stages run on the GPU PC, not here
  if (!ids.length) return null;
  const kinds = {}; for (const f of added) { try { for (const e of JSON.parse(readFileSync(join(ROOT, f), 'utf8'))) kinds[e.id] = e.kind; } catch { /* unreadable: no kind */ } }
  const { fastIds, browserIds } = splitByKind(ids, kinds);   // browser stages are skipped by --fast: they get their own run WITHOUT it
  const verdicts = [];
  if (fastIds.length) verdicts.push(judge(fastIds, suite(['--fast', '--only', fastIds.join(',')]).stdout, kinds, true));   // #8395: names the case (no row / FAILED / 0 breaks / skipped browser) and puts the row first
  if (browserIds.length) verdicts.push(judge(browserIds, suite(['--only', browserIds.join(',')]).stdout, kinds, false));
  const bad = verdicts.filter(Boolean); if (!bad.length) return null;
  return { why: bad.map((b) => b.why).join(' '), out: bad.map((b) => b.out).join('\n'), ids: bad.flatMap((b) => b.ids) };
}

let lastMergeSha = null;   // #9683: the master sha GitHub returned for the last merge this run pushed
// the push: the API merge pinned to the tested head sha. Returns null when merged, else the error.
async function apiMerge(n, pr) {
  try { pr.covered = coveredFor(sh, n); } catch { pr.covered = []; }   // #11908: what this PR newly covers, for the issue's covered block after the merge
  const merge = () => gh('PUT', `/repos/{repo}/pulls/${n}/merge`, { merge_method: 'merge', sha: pr.head.sha, commit_title: `land #${n}: ${pr.title}` }).then((r) => { lastMergeSha = (r && r.sha) || null; return r; });   // #9683: the new master
  try { await merge(); return null; }
  catch (e) {
    // #94: the workflow's own token may not write .github/workflows/* (28 Sept: PR #93 was tested green, then refused
    // with "without `workflows` permission"). Retry once as Dan's PAT (Projects/_secrets), which may.
    const f = /workflows?`? permission/i.test(e.message) ? findUnder(join('_secrets', 'github-token.txt')) : null;
    let e2 = e;
    if (f) {
      const old = process.env.GH_TOKEN;
      process.env.GH_TOKEN = readFileSync(f, 'utf8').trim();
      try { await merge(); e2 = null; console.log(`merged #${n} as the PAT (it changes a workflow file)`); } catch (x) { e2 = x; }
      if (old === undefined) delete process.env.GH_TOKEN; else process.env.GH_TOKEN = old;
    }
    return e2;
  }
}

const landedPrs = [];   // #14769: what this run merged, for the phone app publish at the end
// the bookkeeping after a merge: nothing here can fail a landing, and the batch path runs it in the background (pendingAfter)
async function afterMerge(n, pr, issue) {
  if (issue && isBusIssue(await gh('GET', `/repos/{repo}/issues/${issue}`).catch(() => null))) issue = undefined;   // #10967: never close the bus
  landedPrs.push(n);
  if (issue) await gh('DELETE', `/repos/{repo}/issues/${issue}/labels/needs-rebase`).catch(() => {});
  // GitHub's "Closes #N" keyword in the PR body does NOT auto-close the issue when the merge happens through this
  // API token/proxy (verified: #56 and #58 both stayed open after their landing PRs merged with "Closes #N" bodies,
  // which is why they kept resurfacing in the queue as "already done" loops) - close it explicitly, every time.
  const isReq = issue ? await gh('GET', `/repos/{repo}/issues/${issue}`).then((x) => (x.labels || []).some((l) => l.name === 'request')).catch(() => false) : false;   // #14780: one PR never closes a request of Dan's; settle() (tools/infra/requests.mjs) judges it
  const part = (pr.body || '').includes('<!-- mclite:part -->');   // #4646: `done --part`: tested work lands, the issue stays open and unblocked
  const ib = issue ? (await gh('GET', `/repos/{repo}/issues/${issue}`).catch(() => ({}))).body : '';   // #7767: required items unticked = never close
  const reqOpen = !part && landerKeepsOpen(ib, pr.body);
  if (issue && reqOpen) {
    await gh('POST', `/repos/{repo}/issues/${issue}/comments`, { body: `**Landed** by #${n} but the issue stays open: its required items are not all ticked with evidence in the PR (#7767).` }).catch(() => {});
    await gh('DELETE', `/repos/{repo}/issues/${issue}/labels/blocked`).catch(() => {});
  } else if (issue && part) {
    const owed = ((pr.body || '').match(/\*\*Owed[^\n]*/) || ['(see the PR)'])[0];
    // #11907: nothing owed, or every owed item is already tracked by another OPEN issue: the issue is a husk; close it here instead of spending a worker run on it
    const ot = owedTracked(parseOwed(owed), issue);
    const live = ot.close ? await Promise.all(ot.refs.map((k) => gh('GET', `/repos/{repo}/issues/${k}`).then((x) => !x.pull_request && x.state === 'open').catch(() => false))) : [];
    if (ot.close && live.every(Boolean)) {
      await gh('POST', `/repos/{repo}/issues/${issue}/comments`, { body: `**Landed** by #${n}. ${ot.refs.length ? `What is left is tracked in ${ot.refs.map((k) => '#' + k).join(', ')}, so this issue closes (#11907).` : 'Nothing is owed, so this issue closes (#11907).'}` }).catch(() => {});
      if (!(await heldSevere(gh, issue, `**Landed** by #${n}.`))) await gh('PATCH', `/repos/{repo}/issues/${issue}`, { state: 'closed', state_reason: 'completed' }).catch((e) => console.log('issue close failed', e.message));
    } else {
      await gh('POST', `/repos/{repo}/issues/${issue}/comments`, { body: `**Partly landed** by #${n} (the issue stays open). ${owed}` }).catch(() => {});
      await gh('DELETE', `/repos/{repo}/issues/${issue}/labels/blocked`).catch(() => {});
    }
  } else if (issue && isReq) await gh('POST', `/repos/{repo}/issues/${issue}/comments`, { body: `from: brain\n\nMerged: #${n}. ${pr.title || ''}`.trim() }).catch(() => {});
  else if (issue && await heldSevere(gh, issue, `**Landed** by #${n}.`)) console.log('severe: left open for its verify pass', issue);   // #14870
  else if (issue) await gh('PATCH', `/repos/{repo}/issues/${issue}`, { state: 'closed', state_reason: 'completed' }).catch((e) => console.log('issue close failed', e.message));
  if (issue && part && !reqOpen && (pr.covered || []).length) {   // #11908: a partial landing records its classes in the issue body's machine-managed block
    try { const cur = await gh('GET', `/repos/{repo}/issues/${issue}`); const nb = cur.state === 'open' ? withCovered(cur.body, pr.covered) : cur.body; if (nb !== cur.body) await gh('PATCH', `/repos/{repo}/issues/${issue}`, { body: nb }); } catch (e) { console.log('covered block failed', String(e.message).slice(0, 120)); }
  }
  await gh('DELETE', `/repos/{repo}/git/refs/heads/${pr.head.ref}`).catch(() => {});
  console.log('LANDED', n);
}

async function refuseBus(n, pr) {   // #10967: a PR whose branch names the bus issue is never landed ("Closes #N" would close the bus)
  await gh('POST', `/repos/{repo}/issues/${n}/comments`, { body: `**Lander:** branch ${pr.head.ref} names the message bus issue, which must never be claimed or closed by a PR. Not landed (#10967).` }).catch(() => {});
  await gh('PATCH', `/repos/{repo}/pulls/${n}`, { state: 'closed' }).catch(() => {});
  console.log('REFUSED', n, 'bus issue'); return 'refused';
}

async function refuseClosed(n, issue) {   // #9750: shared by the single path and the batch (a closed-issue PR used to hold a batch seat until a single round reached it)
  await gh('POST', `/repos/{repo}/issues/${n}/comments`, { body: `**Lander:** issue #${issue} was closed while this was in progress, so this is not landed. Reopen the issue to land it.` });
  await gh('PATCH', `/repos/{repo}/pulls/${n}`, { state: 'closed' });
  console.log('REFUSED', n, 'issue closed'); return 'refused';
}
async function landOne(n) {
  const pr = await gh('GET', `/repos/{repo}/pulls/${n}`);
  if (pr.state !== 'open' || !pr.labels.some((l) => l.name === 'land')) return 'skipped';
  if (await busBranch(pr.head.ref, (k) => gh('GET', `/repos/{repo}/issues/${k}`))) return refuseBus(n, pr);   // #10967
  const issue = await workIssue(pr.head.ref, (k) => gh('GET', `/repos/{repo}/issues/${k}`));   // #9513: never a `bus` issue
  if (issue && (await gh('GET', `/repos/{repo}/issues/${issue}`)).state === 'closed') return refuseClosed(n, issue);   // closed as obsolete meanwhile
  const bounce = (why, detail) => bounceOne(n, issue, why, detail);
  git('fetch', '-q', 'origin', '+refs/heads/master:refs/remotes/origin/master', `+pull/${n}/head:pr`);   // explicit: never a stale master
  git('reset', '-q', '--hard', 'origin/master');
  // #4972: a tree that is dirty right after `reset --hard` is the LANDER's fault (10 Oct: CRLF blobs under eol=lf bounced every PR for 90 min).
  // Do not blame the PR: keep its `land` label, raise ONE severe issue, and let the next run retry.
  const dirty = dirtyTracked(sh('git', ['status', '--porcelain']).stdout);
  if (dirty.length) {
    const title = 'INFRA (severe): the lander tree is dirty right after reset --hard, so no PR can land';
    const body = `Seen while landing #${n}: \`git status\` after \`reset --hard origin/master\` lists ${dirty.length} tracked file(s): ${dirty.slice(0, 12).join(', ')}. Usually a CRLF blob under eol=lf (run \`node tools/eolcheck.mjs\`). The PR keeps its \`land\` label.`;
    const open = await gh('GET', '/repos/{repo}/issues?labels=lander-dirty&state=open&per_page=5').catch(() => []);
    if (open.length) await gh('POST', `/repos/{repo}/issues/${open[0].number}/comments`, { body }).catch(() => {});
    else await gh('POST', '/repos/{repo}/issues', { title, body, labels: ['lander-dirty', 'bug', 'severe', 'infra'] }).catch(() => {});
    console.log('LANDER TREE DIRTY', n, dirty.slice(0, 12).join(', ')); return 'skipped';
  }
  { // #7766: a PR that weakens the verifier's own files waits for a `**Commander` note
    const rd = (ref, f) => { const r = sh('git', ['show', `${ref}:${f}`]); return r.status ? null : r.stdout; };
    const files = git('diff', '--name-only', 'origin/master...pr').split('\n').filter(Boolean).map((path) => ({ path, before: rd('origin/master', path), after: rd('pr', path) }));
    const g = guard({ files, set: JSON.parse(readFileSync(join(ROOT, 'tools/protected.json'), 'utf8')) });
    if (g.holds.length && !(await ghAll(`/repos/{repo}/issues/${n}/comments`)).some((c) => APPROVAL.test(c.body || ''))) {
      await gh('POST', `/repos/{repo}/issues/${n}/labels`, { labels: ['verifier-change'] }).catch(() => {});
      await gh('DELETE', `/repos/{repo}/issues/${n}/labels/land`).catch(() => {});
      await gh('POST', `/repos/{repo}/issues/${n}/comments`, { body: `**Lander:** HELD for the commander (#7766, verifier-change). Rules hit:\n- ${g.holds.join('\n- ')}\nA comment starting \`**Commander\` approves it; re-label \`land\` after.` });
      console.log('HELD', n, g.holds.join('; ')); return 'held';
    }
  }
  const m = sh('git', ['merge', '--no-ff', '-q', '-m', `land #${n}`, 'pr']);
  if (m.status) {
    // #1612: conflicts ONLY in the shared ratchet lists are finished by a 3-way merge by key (tools/infra/listmerge.mjs);
    // the build and core suite below judge the result like any other merge
    const why = mergeLists(ROOT);
    if (why) { sh('git', ['merge', '--abort']); return bounce('conflicts with master; the next session rebases this branch (it is kept).', m.stdout + m.stderr + '\n(list auto-merge: ' + why + ')'); }
    console.log(`#${n}: the conflicts were only in the shared lists; merged them by key`);
  }
  const rg = regenClassmap(ROOT, (m) => console.log(`#${n}: ${m}`));   // #11906
  if (rg.why && !rg.why.startsWith('skipped')) return bounce('the class map could not be regenerated on master + this PR.', rg.why);
  // #1632: a red that carries a host-load signature (out of memory, never reached the game) is re-run before it bounces
  const retry = (run) => withHostRetry(run, { log: (m) => console.log(`#${n}: ${m}`) });
  const b = retry(() => sh('node', ['tools/suite.mjs', '--fast', '--to', 'build'], { maxBuffer: 1 << 26 }));   // generate assets/ + build
  if (b.status) return bounce('the build fails on master + this PR.', reds(b.stdout + b.stderr));
  const s = retry(() => suite(['--core']));
  if (s.status) return bounce('the core suite is red on master + this PR.', reds(s.stdout + s.stderr));
  const ti = tiaRun(`#${n}`);
  if (ti && ti.status) return bounce('a stage selected from the diff (impact analysis / sample) is red on master + this PR.', reds(ti.stdout + ti.stderr));
  // ANTI-VACUITY, enforced here instead of trusted to the session (D-30): every check this PR ADDS must break its own
  // data and report it caught ("<n> breaks caught", n > 0), or the lander will not merge it
  const sec = scanDiff('origin/master...pr');   // #7769: a secret in the diff bounces (file:line + kind, never the secret)
  if (sec.length) return bounce('secret scan: the diff adds what looks like a credential - remove it and rotate it.', fmtHits(sec));
  const av = antiVacuity(['origin/master...pr']);
  if (av) return bounce(av.why, av.out);
  // #11906: the regenerated map exists only in the tested tree; give the PR branch that tree first so the merge GitHub makes IS the tested tree
  if (rg.changed) { try { const { healBranch } = await import('./landheal.mjs'); const sha = await healBranch({ gh, sh, n, pr }); if (sha) pr.head.sha = sha; } catch (e) { console.log(`#${n}: heal failed: ${e.message}`); } }
  let refused = await apiMerge(n, pr);
  // #9500: GitHub does its own textual merge; a conflict only in a shared list (core.json) that WE merged by key and tested is healed onto the PR branch, then retried once
  if (refused && /merge conflicts/i.test(String(refused.message))) { try { const { healBranch } = await import('./landheal.mjs'); const sha = await healBranch({ gh, sh, n, pr }); if (sha) { pr.head.sha = sha; refused = await apiMerge(n, pr); } } catch (e) { console.log(`#${n}: heal failed: ${e.message}`); } }
  if (refused) return bounce(`GitHub refused the merge (${refused.message}); the next session updates this branch from master (it is kept).`, '');   // never crash the queue
  await afterMerge(n, pr, issue); return 'landed';
}

// #5760: the merge train. ONE tester: the PRs merge onto master one after another, ONE build + core + anti-vacuity run judges the lot, then the
// pushes go out in order (each pinned to its tested head sha; the tested tree is what lands) and the bookkeeping runs in the background while the
// next batch is already building. Returns the number landed (>= 0, the round is done) or -1 (nothing batched: the single path takes this round).
// Any red or refusal pushes NOTHING further and backs off to single-PR rounds, which find the culprit exactly as before.
async function landBatch(nums, more = [], size = nums.length) {
  const prs = [];
  for (const n of [...nums, ...more]) {   // #9750: a seat freed by a closed / just-landed PR is topped up from the rest of the queue (batches ran 2-3 wide with 55 waiting)
    if (prs.length >= size) break;
    const pr = await gh('GET', `/repos/{repo}/pulls/${n}`);
    if (pr.state !== 'open' || !pr.labels.some((l) => l.name === 'land')) continue;
    if (await busBranch(pr.head.ref, (k) => gh('GET', `/repos/{repo}/issues/${k}`))) { await refuseBus(n, pr); continue; }   // #10967
    const issue = await workIssue(pr.head.ref, (k) => gh('GET', `/repos/{repo}/issues/${k}`));   // #9513: never a `bus` issue
    if (issue && (await gh('GET', `/repos/{repo}/issues/${issue}`)).state === 'closed') { await refuseClosed(n, issue); continue; }   // #9750: refused here, not left to a single round
    // #9699: no bounce on GitHub's `dirty` here: a conflict only in the shared lists (core.json) is merged by key and healed; mergeBatch leaves out (and the loop below bounces) any other conflict
    prs.push({ n, pr, issue, ref: `pr${n}` });
  }
  if (prs.length < 2) return -1;
  git('fetch', '-q', 'origin', '+refs/heads/master:refs/remotes/origin/master', ...prs.map((p) => `+pull/${p.n}/head:pr${p.n}`));
  git('reset', '-q', '--hard', 'origin/master');
  if (dirtyTracked(sh('git', ['status', '--porcelain']).stdout).length) return -1;   // the single path raises the lander-dirty issue
  const { members, excluded, heads, regen } = mergeBatch(sh, prs, () => mergeLists(ROOT), (n) => { const r = regenClassmap(ROOT, (m) => console.log(`batch #${n}: ${m}`)); return r.changed; });   // #11906
  console.log(`[${new Date().toISOString().slice(11, 19)}] batch of ${prs.length}: ${members.length} merged (${members.map((n) => '#' + n).join(' ')})` + (excluded.length ? `; left for the single path: ${excluded.map((n) => '#' + n).join(' ')}` : ''));
  for (const n of excluded) { const p = prs.find((x) => x.n === n); await bounceOne(n, p.issue, 'conflicts with master; the next session rebases this branch (it is kept).', ''); }   // #7872: never leave a conflicting PR labelled land
  if (members.length < 2) return -1;
  const retry = (run) => withHostRetry(run, { log: (m) => console.log(`batch: ${m}`) });
  // #9849: a red stage is rerun ONCE on the same merged tree; green on the rerun = `flaky-in-batch`, logged, and the batch carries on
  const flaky = (o) => {
    const ids = failedIds((o.stdout || '') + (o.stderr || '')); if (!ids.length) return false;
    const again = suite(['--fast', '--only', ids.join(',')]);
    if (again.status) return false;
    console.log(`flaky-in-batch: ${ids.join(' ')} red in the batch, green on the rerun of the same tree (PRs ${members.map((n) => '#' + n).join(' ')})`); return true;
  };
  const red = (what, o) => { batchOff = 0; redMembers = new Set(members); const pending = bisectQ; bisectQ = [...halves(members), ...pending];   // the second half of an earlier red stays queued behind   // #9849: bisect, not 3 single rounds
    console.log(`batch RED (${what}): nothing pushed, bisecting: ${bisectQ.map((g) => g.map((n) => '#' + n).join(' ')).join(' | ')}`); if (o) console.log(reds((o.stdout || '') + (o.stderr || '')).slice(0, 1500));
    try {   // #9743: the red check names its culprit - one member changes it or a file it reads: test that member alone first (its own core run proves it before any bounce)
      const files = Object.fromEntries(members.map((n) => [n, git('diff', '--name-only', `origin/master...pr${n}`).split('\n').filter(Boolean)]));
      const s = suspects(failedIds((o && (o.stdout || '') + (o.stderr || '')) || ''), files, (id) => { try { return readFileSync(join(ROOT, 'tools', id + '.mjs'), 'utf8'); } catch { return ''; } });
      if (s.length === 1) { bisectQ = pending; batchOff = 1; redMembers = new Set(s); narrowRest = members.filter((n) => n !== s[0]); console.log(`batch RED: the red check points at #${s[0]} alone - one single round on it first (#9743)`); }
    } catch (e) { console.log(`batch RED: suspect step failed (${String(e.message).slice(0, 160)}) - the old 3 rounds`); }   // never silent
    return 0; };   // #9640: say WHICH check was red
  const b = retry(() => sh('node', ['tools/suite.mjs', '--fast', '--to', 'build'], { maxBuffer: 1 << 26 }));
  if (b.status) return red('build', b);
  const s = retry(() => suite(['--core']));
  if (s.status && !flaky(s)) return red('core', s);
  for (const n of members) { const sec = scanDiff(`origin/master...pr${n}`); if (sec.length) { const p = prs.find((x) => x.n === n); await bounceOne(n, p.issue, 'secret scan: the diff adds what looks like a credential - remove it and rotate it.', fmtHits(sec)); return 0; } }
  const ti = tiaRun('batch');
  if (ti && ti.status && !flaky(ti)) return red('impact-selected stages', ti);
  const av = antiVacuity(members.map((n) => `origin/master...pr${n}`));
  if (av) {   // #6428: bounce exactly the PRs that ADD a vacuous check and keep batching the rest (no batchOff: the culprit is gone, not unknown)
    const culprits = members.filter((n) => git('diff', '--name-only', '--diff-filter=A', `origin/master...pr${n}`, '--', 'tools/stages.d/').split('\n').filter(Boolean)
      .some((f) => { try { return JSON.parse(readFileSync(join(ROOT, f), 'utf8')).some((e) => av.ids.includes(e.id)); } catch { return false; } }));
    if (!culprits.length) return red('anti-vacuity');
    for (const n of culprits) { const p = prs.find((x) => x.n === n); await bounceOne(n, p.issue, av.why, av.out); }
    return 0;
  }
  let count = 0, expect = git('rev-parse', 'origin/master');   // #9683: GitHub's master must be exactly what this batch pushed so far before a member is healed
  for (const n of members) {
    const p = prs.find((x) => x.n === n);
    const healMember = async () => {   // #9683 + #11906: member n's own tested tree (members 1..n, lists merged by key, class map regenerated) goes onto its PR branch
      try {
        const cur = (await gh('GET', '/repos/{repo}/git/ref/heads/master')).object.sha;
        if (cur === expect) { const { healBranch } = await import('./landheal.mjs'); const sha = await healBranch({ gh, sh, n, pr: p.pr, head: heads[n], master: cur }); if (sha) { p.pr.head.sha = sha; return true; } }
        else console.log(`batch: #${n} not healed - master moved outside this batch (${String(cur).slice(0, 8)} vs ${String(expect).slice(0, 8)})`);
      } catch (e) { console.log(`batch: #${n} heal failed: ${String(e.message).slice(0, 160)}`); }
      return false;
    };
    const healed = regen && regen[n] && heads && heads[n] ? await healMember() : false;   // #11906: a regenerated map differs from GitHub's textual merge even when that merge is clean
    let err = await apiMerge(n, p.pr);
    // #9683: every member edits the one-line core.json; GitHub merges each PR textually against the master the earlier members made. Heal member n with its
    // own tested tree (members 1..n, merged by key), never when master moved outside this batch (that tree would revert the foreign commit).
    if (err && !healed && /merge conflicts/i.test(String(err.message)) && heads && heads[n] && (await healMember())) err = await apiMerge(n, p.pr);
    if (err) { batchOff = 3; console.log(`batch: GitHub refused #${n} (${String(err.message).slice(0, 160)}); pushing stops here, the rest stay queued and the single path takes over`); break; }
    count++; expect = lastMergeSha || expect;
    pendingAfter.push(afterMerge(n, p.pr, p.issue).catch((e) => console.log('bookkeeping failed', n, String(e.message).slice(0, 120))));
  }
  return count;
}

let landed = 0;
const skippedNow = new Set();   // #9621: PRs landOne skipped this run (a stale list entry, a dirty tree): not the head again
const T0 = Date.now();   // land.yml kills a job at 60 min; stop at 45 and hand over (below) so a long queue is never cut mid-PR
for (let round = 0; round < 50 && Date.now() - T0 < 45 * 60e3; round++) {
  const queue = orderQueue(await gh('GET', '/repos/{repo}/issues?state=open&labels=land&sort=created&direction=asc&per_page=100')).filter((n) => !skippedNow.has(n));   // #2632: `priority` PRs first
  if (!queue.length) break;
  let take, bisecting = false;
  if (bisectQ.length) {   // #9849: the next group of a red batch: batch it if 2+, else the single path takes the one PR
    const grp = bisectQ.shift().filter((n) => queue.includes(n)); bisecting = true;
    if (!grp.length) continue;
    redMembers = new Set(grp); take = grp.length > 1 ? grp : [];
  } else take = pickBatch(queue, BATCH, batchOff);   // #5760: the merge train; [] = the old one-at-a-time round
  if (take.length) {
    let k = -1;
    try { k = await landBatch(take, bisecting ? [] : queue.filter((n) => !take.includes(n) && !redMembers.has(n)).slice(0, 8), bisecting ? take.length : BATCH); } catch (e) { console.log('batch path failed, the single path takes over:', String(e.message).slice(0, 200)); batchOff = 3; bisectQ = []; }
    if (k >= 0) { landed += k; continue; }
  }
  const head = singleHead(queue, redMembers);   // #9640: after a red batch the culprit is among its members
  const r = await landOne(head);
  console.log(`single #${head}: ${r}${batchOff ? ` (batch backoff: ${batchOff} round(s) left)` : ''} [${new Date().toISOString().slice(11, 19)}]`);   // #9678: a time per round   // #9640: the log never goes silent again
  batchOff = backoffAfter(batchOff, r);   // #9640: a skipped head (ghost, closed) does not use up the backoff
  redMembers.delete(head);   // #9678: landed / bounced / held / skipped - never this run's single head again (the labels=land list lags a landing)
  if (narrowRest && r !== 'skipped') {   // #9743: the suspect was tested alone; if it was not the culprit after all, the rest get the usual single rounds
    if (r === 'landed') { batchOff = Math.min(2, narrowRest.length); redMembers = new Set(narrowRest); console.log(`single #${head}: the suspect landed - the culprit is among #${narrowRest.join(' #')}`); }
    narrowRest = null;
  }
  if (!batchOff) redMembers.clear();
  if (r === 'landed') landed++;
  else if (r === 'skipped') skippedNow.add(head);   // #9621: never spin on the same head for the rest of the run
}
await Promise.all(pendingAfter);   // #5760: the background bookkeeping of the batches, before the sweep and the end of the run
// #14769: a landing that changed the phone app publishes it here; a failure turns this run red (exit 1) and files an issue
if (await publishPhone({ prs: landedPrs, gh, ghAll, run: () => sh('node', ['tools/phone-web/deploy.mjs'], { timeout: 5 * 60e3 }) }) === 'failed') process.exitCode = 1;
// 30 Sept: a run stops after 50 rounds or 45 minutes; with no workers pushing, nothing else would start the next run and the rest of
// the queue sat. Still PRs labelled land -> this run dispatches the next lander run itself.
{ const left = (await gh('GET', '/repos/{repo}/issues?state=open&labels=land&per_page=1')).filter((i) => i.pull_request).length;
  if (left && !LATTICE) await gh('POST', '/repos/{repo}/actions/workflows/land.yml/dispatches', { ref: 'master' }).then(() => console.log('queue not empty (50 rounds / 45 min): next lander run dispatched')).catch((e) => console.log('lander re-dispatch failed:', e.message)); }
// a merge made with the workflow's own token does not fire `push` workflows, so start the full suite explicitly
if (landed && !HOSTED && !REMOTE) await gh('POST', '/repos/{repo}/actions/workflows/full-suite.yml/dispatches', { ref: 'master' }).catch((e) => console.log('full-suite not dispatched:', e.message));   // hosted / TEST_REMOTE=mirror: the 2-hourly schedule runs the full suite (a run costs ~90-130 runner-minutes; #7698: a dispatch per landing ran it 15x in 8 h)
if (landed && HOSTED && !LATTICE) await gh('POST', '/repos/{repo}/actions/workflows/localcopy.yml/dispatches', { ref: 'master' }).catch((e) => console.log('localcopy not dispatched:', e.message));   // the PC copy updates on the PC
else if (landed) { try { updateLocalCopy(DATA); } catch (e) { console.log('Projects copy not updated:', e.message); } }   // #1684: do not wait for a full suite that every landing cancels
// #4976 (10 Oct: 90 min of bounces waited on the brain VM's 15-min health pass, which was itself down): the lander re-queues the PRs it just
// bounced for a conflict that GitHub says is clean, itself, on this machine, right now. Labelling `land` fires land.yml again, so the loop closes
// with no other component. The second pass is for GitHub's lazy `mergeable` (null until the first read computed it).
try {
  const post = (to, text) => busIssue().then((b) => gh('POST', `/repos/{repo}/issues/${b}/comments`, { body: `to: ${to}\nfrom: lander\n\n${text}` }));
  for (let pass = 0; pass < 2; pass++) {
    const r = await rebaseSweep({ gh, ghAll, post });
    for (const a of r.acts) console.log('auto-rebase:', a);
    for (const e of r.errors) console.log('auto-rebase error:', e);
    if (pass === 0) await new Promise((res) => setTimeout(res, 20e3));
  }
} catch (e) { console.log('auto-rebase sweep failed:', String(e.message).slice(0, 200)); }
console.log(`queue drained: ${landed} landed`);
// a hosted run leaves no PC log file (sessions cannot download job logs): one bus line is the record
if (HOSTED && landed) await gh('POST', `/repos/{repo}/issues/${await busIssue()}/comments`, { body: `to: log\nfrom: lander\n\nlander (hosted, ${Math.round((Date.now() - T0) / 60000)} min): ${landed} landed` }).catch(() => {});
logEvidence('lander end', ROOT);
