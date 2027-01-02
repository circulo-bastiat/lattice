// tools/claimfiltercheck.mjs - #8981: runs tools/infra/claimfilter.mjs on fixture issues; each rule is broken in turn and must be caught.
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = new URL('./infra/', import.meta.url);
const L = (...n) => n.map((name) => ({ name }));
const I = (number, labels = [], body = '', extra = {}) => ({ number, labels: L(...labels), body, ...extra });
async function verdict(mod) {
  const bad = [], { claimFilter, branchTaken, burnLabelsToClear } = mod;
  const issues = [I(1), I(2, ['tracking']), I(3, [], '', {}), I(10, [], 'Depends on: #1'), I(11, [], 'Depends on: #2'), I(12, [], 'Depends on: #999'),
    I(13, [], 'Builds on: #1'), I(14, ['blocked']), I(15, ['pc-gpu']), I(16, ['needs-pc']), I(17, ['tracking']), I(18, [], 'x', { pull_request: {} }), I(19, [], 'Depends on: #18'), I(20, ['needs-java']), I(21, ['opus']), I(22, ['opus', 'needs-java'])];
  const ok = (n, vm = true) => claimFilter(issues, { vm }).some((i) => i.number === n);
  const want = (c, m) => { if (!c) bad.push(m); };
  want(!ok(10), 'Depends on an open normal issue must be excluded');
  want(ok(11), 'Depends on a tracking umbrella must be claimable');
  want(ok(12), 'Depends on a closed issue must be claimable');
  want(ok(13), 'Builds on must be claimable');
  want(!ok(14), 'blocked must be excluded');
  want(!ok(15) && !ok(16), 'pc-gpu / needs-pc must be excluded for a vm worker');
  want(ok(15, false), 'pc-gpu must stay claimable off the vm');
  want(ok(19), 'Depends on a pull request must be claimable');
  want(!ok(20) && ok(20, false), 'needs-java must be excluded for a vm worker and claimable off the vm');
  // #14821: Dan's request issues belong to the requests role, and never close, so they are no blocker either
  const rq = claimFilter([I(60, ['request', 'req:owed']), I(61, [], 'Depends on: #60'), I(62, ['request', 'needs-rebase'])], { vm: true }).map((i) => i.number).join();
  want(rq === '61,62', `a request is not worker work (unless its PR bounced) and blocks nothing (got ${rq})`);
  // #14854: the umbrella is unclaimable only while EVERY red in it has its own open red-check issue
  const U = (reds, labels = []) => I(70, ['master-red', 'severe', ...labels], `Full suite at abc: **2 red** - ${reds}\n\nlog`);
  const R = (number, id, labels = ['red-check']) => I(number, labels, '', { title: `RED ${id}: full-suite check red on master` });
  const um = (list) => claimFilter(list, { vm: true }).some((i) => i.number === 70);
  want(!um([U('a-check, b'), R(71, 'a-check'), R(72, 'b')]), 'an umbrella whose reds all have their own issue must be unclaimable');
  want(um([U('a-check, b'), R(71, 'a-check')]), 'an umbrella with a red that has no issue must stay claimable');
  want(um([U('a, b'), R(71, 'a-check'), R(72, 'b')]), 'a red id must match whole, not as a prefix of another check');
  want(um([U('b'), R(72, 'b', ['bug'])]), 'only a red-check issue takes a red over');
  want(um([U('b'), R(72, 'b', ['red-check'])].map((i) => (i.number === 72 ? { ...i, pull_request: {} } : i))), 'a pull request takes no red over');
  want(um([I(70, ['master-red'], 'filed by hand'), R(72, 'b')]), 'an umbrella with no report line must stay claimable');
  want(um([U('b', ['needs-rebase']), R(72, 'b')]), 'a bounced umbrella PR must stay claimable');
  // #10601: the 3-hand-off block expires after 12 h quiet; every other block stays
  const NOW = Date.parse('2026-10-29T12:00:00Z'), H = (h) => new Date(NOW - h * 3600e3).toISOString();
  const hb = [I(40, ['blocked', 'handoff-blocked'], '', { updated_at: H(1) }), I(41, ['blocked', 'handoff-blocked'], '', { updated_at: H(13) }), I(42, ['blocked'], '', { updated_at: H(500) }), I(43, ['blocked', 'needs-rebase'], '', { updated_at: H(500) })];
  const hok = (n) => claimFilter(hb, { vm: true, now: NOW }).some((i) => i.number === n);
  want(!hok(40), 'a handoff-blocked issue touched 1 h ago must stay excluded');
  want(hok(41), 'a handoff-blocked issue quiet for 13 h must be claimable again');
  want(!hok(42) && !hok(43), 'a plain blocked issue (autorebase, brain, commander) must never expire');
  want(burnLabelsToClear(['blocked', 'handoff-blocked']).join() === 'blocked,handoff-blocked', 'a hand-off block must be cleared when a PR opens');
  want(burnLabelsToClear(['blocked']).length === 0, 'a plain block must not be cleared');
  // #11332: a bounced PR is never blocked by the hand-off rule; a stale hand-off block on one is claimable
  const lc = (t) => [{ body: '**Hand-off** x' }, { body: `**Lander:** ${t}` }];
  want(mod.handoffMayBlock(['needs-rebase'], []) === false, 'needs-rebase must never be hand-off blocked');
  want(mod.handoffMayBlock([], lc('merge conflict in x')) === false, 'a newest lander conflict must never be hand-off blocked');
  want(mod.handoffMayBlock([], [{ body: '**Hand-off** a' }]) === true, 'a plain issue may still be hand-off blocked');
  want(claimFilter([I(50, ['blocked', 'handoff-blocked', 'needs-rebase'], '', { updated_at: H(1) })], { vm: true, now: NOW }).length === 1, 'a handoff-blocked bounced issue must be claimable');
  const pool = (opus, vm = true) => claimFilter(issues, { vm, opus }).map((i) => i.number);
  want(!pool(false).includes(21) && !pool(false).includes(22), 'the Sonnet pool must not claim `opus` issues');
  want(pool(true).includes(21) && !pool(true).includes(1) && !pool(true).includes(22), 'the Opus pool claims only `opus` issues (and still no needs-java on the vm)');
  const rev = new Set(); rev.rebase = new Set();
  want(branchTaken('work/5-a', { age: 0.1, message: 'wip' }, rev, 3), 'a fresh held branch must be taken');
  want(!branchTaken('work/5-a', { age: 0.1, message: 'handoff: released' }, rev, 3), 'a released branch must be claimable');
  want(!branchTaken('work/5-a', { age: 9, message: 'wip' }, rev, 3), 'a stale branch must be claimable');
  return bad;
}
const src = readFileSync(new URL('claimfilter.mjs', dir), 'utf8');
// #10841: go.mjs realQueue (what status / the fill shape count) must not drop `blocked` again: claimFilter already let the expired hand-off blocks through
const goSrc = readFileSync(new URL('../go.mjs', dir), 'utf8');
const rqLine = (g) => (g.match(/^const realQueue = .*$/m) || [''])[0];
const rqBad = (g) => /\bblocked\b/.test(rqLine(g).replace(/\/\/.*$/, '')) || !rqLine(g);
const rqReal = rqBad(goSrc);
const rqMut = rqBad(goSrc.replace('(needs-pc|pc-gpu)', '(needs-pc|pc-gpu|blocked)'));
const BREAKS = [
  ['a request is claimable', (s) => s.replace("!(lab(i, 'request') && !lab(i, 'needs-rebase')) && ", '')],
  ['a request blocks its follow-up', (s) => s.replace(" && !lab(i, 'request')).map", ').map')],
  ['a bounced request PR is stranded', (s) => s.replace("(lab(i, 'request') && !lab(i, 'needs-rebase'))", "lab(i, 'request')")],
  ['bounced PR may be blocked', (s) => s.replace("!names.includes('needs-rebase') && ", '')],
  ['lander conflict ignored', (s) => s.replace('&& !landerBounced(comments)', '')],
  ['bounced handoff block not stale', (s) => s.replace(" || lab(i, 'handoff-blocked')) && lab(i, 'needs-rebase')", ") && lab(i, 'needs-rebase')")],
  ['handoff block never expires', (s) => s.replace(' || staleHandoffBlock(i, now))', ')')],
  ['handoff block expires at once', (s) => s.replace('> HANDOFF_BLOCK_HOURS * 3600e3', '> 0')],
  ['any block expires', (s) => s.replace("lab(i, 'handoff-blocked') && now -", 'now -')],
  ['handoff labels not cleared on a PR', (s) => s.replace(" || names.includes('handoff-blocked') ?", ' ?')],
  ['split umbrella claimable', (s) => s.replace(" || redsSplit(i, issues)", '')],
  ['one tracked red hides the umbrella', (s) => s.replace(".split(',').every(", ".split(',').some(")],
  ['any issue takes a red over', (s) => s.replace('lab(o, RED_LABEL) && ', '')],
  ['bounced umbrella stranded', (s) => s.replace("(parseWait(i.body) || redsSplit(i, issues)) && !lab(i, 'needs-rebase')", 'parseWait(i.body) || redsSplit(i, issues)')],
  ['open dependency ignored', (s) => s.replace('.some((d) => openNums.has(d))', '.some((d) => false)')],
  ['tracking counts as open dependency', (s) => s.replace("!i.pull_request && !lab(i, 'tracking') && ", '!i.pull_request && ')],
  ['pull request counts as open dependency', (s) => s.replace("issues.filter((i) => !i.pull_request && !lab(i, 'tracking')", "issues.filter((i) => !lab(i, 'tracking')")],
  ['blocked claimable', (s) => s.replace("(!lab(i, 'blocked') || staleBurnBlock(i) || staleHandoffBlock(i, now)) && ", '')],
  ['needs-pc / pc-gpu claimable', (s) => s.replace("(lab(i, 'needs-pc') || lab(i, 'pc-gpu') || lab(i, 'needs-java'))", 'false')],
  ['needs-java claimable on the vm', (s) => s.replace(" || lab(i, 'needs-java')", '')],
  ['opus pool mixed with the rest', (s) => s.replace("lab(i, 'opus') === opus", 'true')],
  ['held branch claimable', (s) => s.replace("return !!head && isHeld(", "return false && isHeld(")],
  ['released branch held', (s) => s.replace('isHeld({ age: head.age', 'isHeld({ age: head.age, message: "", x: 0').replace('message: head.message, bouncedFree', 'bouncedFree')],
];
const tmp = mkdtempSync(join(tmpdir(), 'cf-'));
copyFileSync(new URL('heldnow.mjs', dir), join(tmp, 'heldnow.mjs'));
copyFileSync(new URL('briefguard.mjs', dir), join(tmp, 'briefguard.mjs'));
copyFileSync(new URL('phaselane.mjs', dir), join(tmp, 'phaselane.mjs'));
copyFileSync(new URL('redissues.mjs', dir), join(tmp, 'redissues.mjs'));
let n = 0;
const load = async (s) => { const f = join(tmp, `cf${n++}.mjs`); writeFileSync(f, s); return import(pathToFileURL(f).href); };
const real = await verdict(await load(src)); let caught = 0;
for (const [name, mk] of BREAKS) { const b = mk(src); if (b !== src && (await verdict(await load(b))).length) { caught++; console.log(' ✓ break caught:', name); } else console.log(' NOT CAUGHT:', name); }
if (rqReal) real.push('go.mjs realQueue drops `blocked`: expired hand-off blocks count as 0 claimable (#10841)');
if (rqMut) { caught++; console.log(' ✓ break caught: realQueue drops blocked'); } else console.log(' NOT CAUGHT: realQueue drops blocked');
for (const x of real) console.log(' FAIL:', x);
console.log(`claimfiltercheck: ${real.length} failed; ${caught} breaks caught (of ${BREAKS.length + 1})`);
process.exit(real.length || caught < BREAKS.length + 1 ? 1 : 0);
