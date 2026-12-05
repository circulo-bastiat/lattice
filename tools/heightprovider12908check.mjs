#!/usr/bin/env node
// #12908: HeightProvider ports vs .decomp 1.18.2 (Uniform/Trapezoid/VeryBiasedToBottom). A recording rng compares the
// exact nextInt bounds drawn and results with the Java, written out here. Anti-vacuity: mutated engines must fail.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const mkR = seq => { let i = 0; const log = []; return { log, nextInt(n) { log.push(n); return (seq[i++ % seq.length] * 2654435761 >>> 0) % Math.max(n, 1); } }; };
const jni = (r, mn, mx) => mn >= mx ? mn : r.nextInt(mx - mn + 1) + mn;
const ref = {
  uniform: (r, lo, hi) => hi < lo ? lo : r.nextInt(hi - lo + 1) + lo,
  trap: (r, lo, hi, p) => { if (lo > hi) return lo; const s = hi - lo; if (p >= s) return r.nextInt(s + 1) + lo;
    const e = ((s - p) / 2) | 0, t = s - e; return lo + r.nextInt(t + 1) + r.nextInt(e + 1); },
  vb: (r, lo, hi, inn) => { if (hi - lo - inn + 1 <= 0) return lo; const a = jni(r, lo + inn, hi), b = jni(r, lo, a - 1); return jni(r, lo, b - 1 + inn); },
};
function run(E) {
  const out = [];
  const A = E.Features.api;
  for (const [lo, hi] of [[0, 10], [5, 5], [7, 3], [-59, 10]]) for (let s = 1; s < 12; s++) {
    const abs = v => ({ absolute: v });
    const mk = (t, x) => Object.assign({ type: 'minecraft:' + t, min_inclusive: abs(lo), max_inclusive: abs(hi) }, x || {});
    const cases = [
      ['uniform', mk('uniform'), r => ref.uniform(r, lo, hi)],
      ['trap0', mk('trapezoid'), r => ref.trap(r, lo, hi, 0)],
      ['trap3', mk('trapezoid', { plateau: 3 }), r => ref.trap(r, lo, hi, 3)],
      ['vb', mk('very_biased_to_bottom'), r => ref.vb(r, lo, hi, 1)],
      ['vb4', mk('very_biased_to_bottom', { inner: 4 }), r => ref.vb(r, lo, hi, 4)],
    ];
    for (const [n, cfg, rf] of cases) {
      const r1 = mkR([s, s + 3, s * 7]), r2 = mkR([s, s + 3, s * 7]);
      const got = A.heightProvider(cfg, n)(r1), want = rf(r2);
      out.push(got === want && (lo === hi || r1.log.join() === r2.log.join()) ? 0 : n + ' ' + lo + '..' + hi + ' s' + s + ': ' + got + ' vs ' + want);
      if (n === 'uniform') { const g2 = E.Carvers.heightProvider(cfg)(mkR([s, s + 3, s * 7])); out.push(g2 === want ? 0 : 'carver uniform ' + lo + '..' + hi + ': ' + g2 + ' vs ' + want); }
    }
  }
  return out.filter(x => x !== 0);
}
const init = E => E.Gen.init(1, Object.assign(E.Gen.defaults(), { climate: 'vanilla', features: true }));
const E0 = loadEngine({}); init(E0);
const bad = run(E0); ok(bad.length === 0, 'matches Java: ' + bad.slice(0, 4).join(' | '));
for (const [what, patch] of [
  ['vb old shifted draws', (f, s) => s.replace('var b = ni(lo, a - 1);', 'var b = lo + inner + r.nextInt(a - lo + 1);')],
  ['carver uniform throws on empty', (f, s) => s.replace('if (hi < lo) return function () { return lo; };', "if (hi < lo) throw new Error('empty');")],
  ['trapezoid ramp off by one', (f, s) => s.replace('var total = span - edge + 1;', 'var total = span - edge;')],
]) {
  let caught = false;
  try { const E = loadEngine({ patch }); init(E); caught = run(E).length > 0; } catch (e) { caught = true; }
  breaks++; ok(caught, 'anti-vacuity: ' + what);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} ok, ${breaks} breaks caught, 0 failed`);
process.exit(fails.length ? 1 : 0);
