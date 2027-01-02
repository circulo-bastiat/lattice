#!/usr/bin/env node
// dripstoneaudit14490check.mjs — #14490: the dripstone cluster chance and large dripstone profile against
// DripstoneClusterFeature.dripstoneChance / DripstoneHelper.scaleHeightFromRadius (.decomp 1.18.2).
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
// independent transcription of DripstoneHelper.scaleHeightFromRadius
function ref(d, s, hs, b) {
  if (d < b) d = b;
  const q = d / s * 0.384;
  const v = hs * (0.75 * Math.pow(q, 1.3333333333333333) - Math.pow(q, 0.6666666666666666) - 0.3333333333333333 * Math.log(q));
  return Math.max(v, 0) / 0.384 * s;
}
function measure(patch) {
  const M = loadEngine({ extra: ['07_world.js'], dom: false, ...(patch ? { patch } : {}) });
  const D = M.Features.dripMath;
  let height = true;
  for (const s of [2, 5, 12, 19]) for (const d of [0, 1, 3.5, s]) for (const b of [0.3, 1.2]) for (const hs of [0.4, 2])
    if (Math.abs(D.scaleHeight(d, s, hs, b) - ref(d, s, hs, b)) > 1e-9) height = false;
  // span 3, edge chance 0.1: on the rim 0.1, one in 0.4, three or more in 1
  const c = (dx, dz) => D.chance(5, 7, dx, dz, 3, 0.1);
  const chance = Math.abs(c(5, 0) - 0.1) < 1e-9 && Math.abs(c(4, 0) - 0.4) < 1e-9 && c(0, 0) === 1 && Math.abs(c(0, 7) - 0.1) < 1e-9;
  return { height, chance };
}
const A = measure();
ok(A.height, 'large_dripstone profile = scaleHeightFromRadius');
ok(A.chance, 'dripstone_cluster chance thins by distance to the nearer edge');
for (const [key, from, to] of [['height', 'Math.pow(t, 4 / 3)', 'Math.pow(t, 5 / 3)'], ['chance', 'rz - Math.abs(dz)), 0, span', 'rz), 0, span']]) {
  breaks++;
  ok(!measure((f, t) => {
    if (f !== '04p_feat_cold.js') return t;
    if (!t.includes(from)) throw new Error('break target not found: ' + from);
    return t.replace(from, to);
  })[key], 'anti-vacuity: ' + key + ' break must be seen');
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
