#!/usr/bin/env node
// #12908: IntProvider ports vs .decomp 1.18.2. ClampedNormalIntProvider.next = (int)clamp(gaussian, min, max): truncation
// toward zero, never rounding. biased_to_bottom = min + nextInt(nextInt(max-min+1)+1). Anti-vacuity: mutants must fail.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const init = E => E.Gen.init(1, Object.assign(E.Gen.defaults(), { climate: 'vanilla', features: true }));
function run(E) {
  const bad = [], A = E.Features.api;
  // constant-gaussian rng: nextFloat pair (u, v) gives g = sqrt(-2 ln u) cos(2 pi v); find results over a sweep
  const cfg = { type: 'minecraft:clamped_normal', value: { mean: 2.5, deviation: 0.0, min_inclusive: -3, max_inclusive: 9 } };
  const f = A.intProvider(cfg, 't'); const r = { nextFloat: () => 0.3 };
  if (f(r) !== 2) bad.push('mean 2.5 dev 0 must truncate to 2, got ' + f(r));
  const cn = A.intProvider({ type: 'minecraft:clamped_normal', value: { mean: -2.5, deviation: 0, min_inclusive: -3, max_inclusive: 9 } }, 't');
  if (cn(r) !== -2) bad.push('mean -2.5 must truncate toward zero to -2, got ' + cn(r));
  const cc = A.intProvider({ type: 'minecraft:clamped_normal', value: { mean: 100.9, deviation: 0, min_inclusive: 0, max_inclusive: 7 } }, 't');
  if (cc(r) !== 7) bad.push('clamp high: ' + cc(r));
  // biased_to_bottom: record the nextInt bounds
  const log = [], rr = { nextInt: n => { log.push(n); return n - 1; } };
  const bb = A.intProvider({ type: 'minecraft:biased_to_bottom', value: { min_inclusive: 2, max_inclusive: 6 } }, 't')(rr);
  // Java: min + nextInt(nextInt(5)+1): inner bound 5 -> 4, outer bound 5 -> 4, result 6
  if (log.join() !== '5,5' || bb !== 6) bad.push('biased_to_bottom draws ' + log.join() + ' -> ' + bb);
  return bad;
}
const E0 = loadEngine({}); init(E0);
const bad = run(E0); ok(bad.length === 0, 'matches Java: ' + bad.join(' | '));
for (const [what, patch] of [
  ['rounds instead of truncating', (f, s) => s.replace('return x | 0;', 'return Math.round(x);')],
  ['no clamp', (f, s) => s.replace('x = x < nl ? nl : (x > nh ? nh : x);\n        return x | 0;', 'return x | 0;')],
  ['biased draws shifted', (f, s) => s.replace('return bl + r.nextInt(x - bl + 1); }', 'return bl + r.nextInt(x - bl); }')],
]) {
  let caught = false;
  try { const E = loadEngine({ patch }); init(E); caught = run(E).length > 0; } catch (e) { caught = true; }
  breaks++; ok(caught, 'anti-vacuity: ' + what);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} ok, ${breaks} breaks caught, 0 failed`);
process.exit(fails.length ? 1 : 0);
