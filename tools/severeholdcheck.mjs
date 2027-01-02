// tools/severeholdcheck.mjs - #14870: a landing keeps a severe issue open; only a later verify pass closes it. Anti-vacuity below.
import { readFileSync } from 'node:fs';
import * as S from './infra/severehold.mjs';
import { claimFilter } from './infra/claimfilter.mjs';
import { releaseWaits } from './infra/waitfor.mjs';
import { closeIfOpen } from './infra/prelaunch.mjs';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const LAND = read('./infra/land.mjs'), GO = read('./go.mjs'), A = 'a'.repeat(40);
const world = (labels) => {
  const issue = { number: 7, state: 'open', body: 'brief', labels: labels.map((name) => ({ name })) };
  const gh = async (m, p, b) => {
    if (p.includes('/git/ref/')) return { object: { sha: A } };
    if (p.includes('/contents/')) return { content: Buffer.from(JSON.stringify({ sha: 'b'.repeat(40) })).toString('base64') };
    if (p.includes('/compare/')) return { status: 'ahead' };
    if (m === 'PATCH') Object.assign(issue, b);
    if (m === 'POST' && p.endsWith('/labels')) issue.labels.push(...b.labels.map((name) => ({ name })));
    return m === 'GET' ? { ...issue, labels: [...issue.labels] } : {};
  };
  return { issue, gh };
};
const GOOD = 'ran severeholdcheck, landed abc1234 class: grepped every close path, none left';
async function verdict(M, land, go) {
  const bad = [], want = (c, t) => { if (!c) bad.push(t); };
  let w = world(['severe']);
  want(await M.heldSevere(w.gh, 7, 'x') && w.issue.state === 'open', 'a landed severe issue stays open');
  want(claimFilter([w.issue], {}).length === 0, 'it is not claimable before a later full run');
  want(M.alreadyFixedVerdict(w.issue, GOOD).action === 'refuse', 'no close before that run');
  await releaseWaits([w.issue], w.gh);
  want(claimFilter([w.issue], {}).length === 1 && M.inVerify(w.issue.labels), 'the published run releases it as a verify pass');
  want(M.alreadyFixedVerdict(w.issue, 'passes, commit abc1234').action === 'refuse', 'the verify pass must report the class search');
  want(M.alreadyFixedVerdict(w.issue, GOOD).action === 'close', 'a verified issue closes');
  want(M.alreadyFixedVerdict(world(['severe']).issue, GOOD).action === 'hold', 'already-fixed is no first-pass close either');
  for (const l of [['bug'], ['severe', 'red-check'], ['severe', 'master-red']]) {
    w = world(l); want(!(await M.heldSevere(w.gh, 7, 'x')) && w.issue.body === 'brief', `${l} closes as before`);
  }
  w = world(['severe']); want(!(await closeIfOpen(w.gh, 7, 'm')) && w.issue.state === 'open', 'prelaunch must not close a severe issue');
  const closes = land.split('\n').filter((x) => x.includes("state: 'closed', state_reason: 'completed'"));
  want(closes.length === 2 && /if \(!\(await heldSevere\(gh, issue,/.test(closes[0]) && /else if \(issue && await heldSevere\(gh, issue,[^\n]*\n\s*else if \(issue\) await gh\('PATCH'/.test(land), 'both lander close paths ask heldSevere first');
  want(await M.heldSevere(async () => { throw new Error('down'); }, 7, 'x'), 'an unreadable issue is left open');
  want(/alreadyFixedVerdict\([\s\S]*state: 'closed', state_reason: 'completed'/.test(go) && /verifyBrief\(issue\.number\)/.test(go), 'go.mjs asks before it closes and briefs the verify pass');
  return bad;
}
const BREAKS = [
  ['lander closes severe', { ...S, heldSevere: async () => false }, LAND, GO],
  ['held without a wait', { ...S, heldSevere: async (gh, n, h) => { const r = await S.heldSevere(gh, n, h); if (r) await gh('PATCH', `/repos/{repo}/issues/${n}`, { body: 'brief' }).catch(() => {}); return r; } }, LAND, GO],
  ['already-fixed always closes', { ...S, alreadyFixedVerdict: () => ({ action: 'close' }) }, LAND, GO],
  ['lander bypasses the hold', S, LAND.replace('if (!(await heldSevere(gh, issue,', 'if (!(await skip(gh, issue,'), GO],
  ['go.mjs never asks', S, LAND, GO.replace('alreadyFixedVerdict(await', 'noVerdict(await')],
];
const log = console.log; console.log = () => {};   // the unreadable-issue case logs
const real = await verdict(S, LAND, GO); let caught = 0; const missed = [];
for (const [n, m, l, g] of BREAKS) { if ((await verdict(m, l, g)).length) caught++; else missed.push(n); }
console.log = log;
for (const n of missed) console.log(' NOT CAUGHT:', n);
for (const x of real) console.log(' FAIL:', x);
console.log(`severeholdcheck: ${caught} breaks caught (of ${BREAKS.length})`);
process.exit(real.length || caught < BREAKS.length ? 1 : 0);
