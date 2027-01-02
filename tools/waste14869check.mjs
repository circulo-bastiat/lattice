// waste14869check (#14869): the published waste number and the pre-push bounce gate. Each is broken on purpose and the break must be caught.
import { readFileSync } from 'node:fs';
import * as W from './infra/waste.mjs';
import * as P from './infra/preflight.mjs';
const H = 3600e3, now = Date.parse('2026-12-26T12:00:00Z');
const R = (issue, hAgo, usd, role = 'worker') => ({ role, issue, at: new Date(now - hAgo * H).toISOString(), min: 10, usd });
const at = (hAgo) => now - hAgo * H;
function verdict(measure, pre) {
  const bad = [], t = (ok, w) => { if (!ok) bad.push(w); };
  const runs = [R(1, 50, 1), R(2, 49, 2), R(3, 48, 3), R(3, 40, 4), R(4, 1, 9), R(null, 30, 1), R(5, 20, 5, 'commander')];
  const x = measure({ runs, now, ms: 7 * 864e5, lands: { 1: [at(49.9)], 3: [at(39.9)] }, handoffs: { 2: [{ at: at(49), o: 'already-fixed' }], 3: [{ at: at(48), o: 'landed' }] } });
  t(x.runs === 5 && x.usd === 11, 'judges the 5 old worker runs only');
  t(x.wastedRuns === 3 && x.wastedUsd === 7, 'empty + rework runs counted');
  t(x.causes['already fixed']?.usd === 2 && x.causes['rework after a lander bounce']?.usd === 4 && x.causes['no claim']?.usd === 1, 'causes');
  t(x.red === true && x.costShare === 0.636, 'red over the limit');
  t(measure({ runs: [R(1, 50, 1)], now, ms: 7 * 864e5, lands: { 1: [at(49)] }, handoffs: {} }).red === false, 'green when all land');
  const run = (merge, gate) => (cmd) => (cmd === 'git' ? merge : gate), ok = { status: 0, stdout: '' };
  t(pre('.', ['src/a.js'], run({ status: 1, stdout: 'abc\nsrc/a.js\ntools/core.json\n\nAuto-merging' }, ok)).join().includes('src/a.js'), 'a real conflict stops');
  t(pre('.', ['src/a.js'], run({ status: 1, stdout: 'abc\ntools/core.json\n\n' }, ok)).length === 0, 'a list-only conflict passes (the lander merges it)');
  t(pre('.', ['tools/x.mjs'], run(ok, { status: 1, stdout: '✗ x MISSING' })).length === P.GATES.length, 'a red gate stops');
  t(pre('.', ['src/a.js'], run(ok, { status: 1, stdout: '' })).length === 0, 'gates only for tools/ changes');
  return bad;
}
const real = verdict(W.measure, P.preflight);
const go = readFileSync(new URL('./go.mjs', import.meta.url), 'utf8'), met = readFileSync(new URL('./metrics.mjs', import.meta.url), 'utf8');
if (!/preflight\(dir,/.test(go)) real.push('go.mjs done does not run the preflight');
if (!/collect\(ghAll/.test(met)) real.push('metrics.mjs does not compute the waste');
const breaks = [
  [() => ({ red: false, causes: {} }), P.preflight],
  [(i) => W.measure({ ...i, lands: {} }), P.preflight],
  [(i) => W.measure({ ...i, handoffs: {} }), P.preflight],
  [(i) => ({ ...W.measure(i), red: false }), P.preflight],
  [W.measure, () => []],
  [W.measure, (d, c, r) => P.preflight(d, [...c, 'tools/y'], r)],
];
const caught = breaks.filter(([m, p]) => verdict(m, p).length).length;
for (const b of real) console.log(' FAIL: ' + b);
console.log(`waste14869check: ${real.length ? 'FAILED' : 'ok'}, ${caught} breaks caught (of ${breaks.length})`);
process.exit(real.length || caught < breaks.length ? 1 : 0);
