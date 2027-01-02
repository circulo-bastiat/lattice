// tools/waitforcheck.mjs - #14862: a waiting issue is unclaimable until the run it waits for is published, then released. Anti-vacuity below.
import { readFileSync } from 'node:fs';
import { claimFilter } from './infra/claimfilter.mjs';
import * as W from './infra/waitfor.mjs';
const GO = readFileSync(new URL('./go.mjs', import.meta.url), 'utf8');
const A = 'a'.repeat(40), B = 'b'.repeat(40);
const I = (number, body, labels = []) => ({ number, body, labels: labels.map((name) => ({ name })) });
const fake = (files, contains) => { const calls = []; const gh = async (m, p, b) => {
  calls.push([m, p, b]);
  if (m !== 'GET') return {};
  if (p.includes('/contents/')) { const k = p.includes('full-state') ? 'full' : 'gpu'; return files[k] ? { content: Buffer.from(JSON.stringify({ sha: files[k] })).toString('base64') } : null; }
  if (p.includes('/compare/')) return { status: contains(p.split('/compare/')[1]) };
  return { object: { sha: B } };
}; return { gh, calls }; };
async function verdict(M, filter, go) {
  const bad = [], want = (c, t) => { if (!c) bad.push(t); };
  const mk = () => [I(1, M.setWait('brief', 'full-run', A)), I(2, M.setWait('brief', 'gpu-run', A)), I(3, 'brief')];
  const ids = (l) => filter(l, {}).map((i) => i.number).join();
  want(ids(mk()) === '3', 'waiting issues must be unclaimable');
  want(filter([I(4, M.setWait('x', 'full-run', A), ['needs-rebase'])], {}).length === 1, 'a bounced PR is owed work even while waiting');
  let l = mk(), f = fake({}, () => 'ahead'); await M.releaseWaits(l, f.gh);
  want(ids(l) === '3', 'nothing published: still waiting');
  l = mk(); f = fake({ full: 'ccccccc', gpu: 'ccccccc' }, () => 'behind'); await M.releaseWaits(l, f.gh);
  want(ids(l) === '3', 'an older run must not release');
  l = mk(); f = fake({ full: 'ccccccc' }, () => 'ahead'); await M.releaseWaits(l, f.gh);
  want(ids(l) === '1,3', 'a published full run releases only the full-run waiter');
  want(f.calls.some(([m, p, b]) => m === 'PATCH' && p.endsWith('/1') && !/wait-for/.test(b.body)), 'the release is written to the issue');
  want(f.calls.some(([, p]) => p.endsWith(`/compare/${A}...ccccccc`)), 'the run must contain the awaited sha');
  l = mk(); await M.releaseWaits(l, fake({ gpu: 'ccccccc' }, () => 'identical').gh);
  want(ids(l) === '2,3', 'a published GPU run releases the gpu-run waiter');
  l = [I(5, 'brief\nwait-for: gpu-run')]; await M.releaseWaits(l, fake({ gpu: 'ccccccc' }, () => 'ahead').gh);
  want(ids(l) === '' && M.parseWait(l[0].body).sha === B, 'a bare line is pinned to master, not released by an old result');
  want(/await releaseWaits\(issues, gh\)[\s\S]*claimFilter\(issues/.test(go), 'go.mjs queue() must release before it filters');
  want(/setWait\(/.test(go.slice(go.indexOf('async function done()'), go.indexOf('async function check()'))), 'go.mjs done --wait-for must write the line');
  return bad;
}
const BREAKS = [
  ['filter ignores the wait', W, (l, o) => claimFilter(l.map((i) => ({ ...i, body: W.clearWait(i.body) })), o), GO],
  ['never released', { ...W, releaseWaits: async () => [] }, claimFilter, GO],
  ['released by any run', { ...W, releaseWaits: async (l, gh) => W.releaseWaits(l, async (m, p, b) => (p.includes('/compare/') ? { status: 'ahead' } : gh(m, p, b))) }, claimFilter, GO],
  ['released unpublished', { ...W, releaseWaits: async (l) => { for (const i of l) i.body = W.clearWait(i.body); } }, claimFilter, GO],
  ['queue never releases', W, claimFilter, GO.replace('await releaseWaits(issues, gh)', '')],
  ['done never writes', W, claimFilter, GO.replace(/setWait\(/g, 'noWait(')],
];
const real = await verdict(W, claimFilter, GO); let caught = 0;
for (const [n, m, f, g] of BREAKS) { if ((await verdict(m, f, g)).length) caught++; else console.log(' NOT CAUGHT:', n); }
for (const x of real) console.log(' FAIL:', x);
console.log(`waitforcheck: ${caught} breaks caught (of ${BREAKS.length})`);
process.exit(real.length || caught < BREAKS.length ? 1 : 0);
