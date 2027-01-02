#!/usr/bin/env node
// featwire13395check.mjs — #13395: kelp, lake, spring_feature, geode, vegetation_patch, waterlogged_vegetation_patch are
// reachable from G.genColumn in real overworld worlds (run counts through the real path); the nether four are covered by
// netherfeatwirecheck. Also pins the two vanilla quotes in 04n (Lake shell tests, RootSystem below-check) to .decomp.
import fs from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const KEYS = ['kelp', 'lake', 'spring_feature', 'geode', 'vegetation_patch', 'waterlogged_vegetation_patch'];
const HOOK = "var __r0 = F.register; F.register = function (k, mk) { return __r0.call(F, k, function (c, n) { var o = mk(c, n); if (o && o.run) { var r = o.run; o.run = function () { var v = r.apply(this, arguments); var H = (NS.__hits = NS.__hits || {}); H[k] = H[k] || [0, 0]; H[k][0]++; if (v > 0) H[k][1]++; return v; }; } return o; }); };\n";
const FILES = ['04m_feat_water.js', '04n_feat_terrain.js'];
const FIRST = {}; let ONLY = null;
function trial(cut) {
  const M = loadEngine({ extra: ['07l_spawn.js'], dom: false, patch: (f, t) => {
    if (!FILES.includes(f)) return t;
    t = t.replace('var F = NS.Features;', 'var F = NS.Features;\n' + HOOK);
    if (cut && f === cut.f) { const a = "F.register('" + cut.k + "'"; if (!t.includes(a)) throw new Error('cut not found: ' + a); t = t.replace(a, "void ('" + cut.k + "'"); }
    return t;
  } });
  M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const left = new Set(KEYS);
  if (ONLY) { M.Gen.genColumn(ONLY[0], ONLY[1]); return M.__hits || {}; }
  for (let r = 0; r < 40 && left.size; r += 4) for (let cz = -r; cz <= r; cz += 2) for (let cx = -r; cx <= r; cx += 2) {
    M.Gen.genColumn(cx * 3, cz * 3);
    const H = M.__hits || {};
    for (const k of KEYS) if (H[k] && H[k][0] > 0 && left.has(k)) { left.delete(k); FIRST[k] = [cx * 3, cz * 3]; }
  }
  return M.__hits || {};
}
const A = trial();
for (const k of KEYS) ok(A[k] && A[k][0] > 0, `${k}: run through G.genColumn (${JSON.stringify(A[k])})`);
const where = { kelp: '04m_feat_water.js', spring_feature: '04m_feat_water.js', vegetation_patch: '04m_feat_water.js', waterlogged_vegetation_patch: '04m_feat_water.js', lake: '04n_feat_terrain.js', geode: '04n_feat_terrain.js' };
for (const k of KEYS) {
  breaks++;
  let g = {};
  if (!FIRST[k]) { ok(false, k + ' never ran, no column to cut-test'); continue; }
  ONLY = FIRST[k];
  try { g = trial({ f: where[k], k }); } catch (e) { if (/cut not found/.test(e.message)) { fails.push(e.message); continue; } }
  ok(!(g[k] && g[k][0] > 0), `anti-vacuity: cutting register('${k}') must stop it running`);
}
const d = '.decomp/net/minecraft/world/gen/feature/';
if (fs.existsSync(d + 'LakeFeature.java')) {
  const L = fs.readFileSync(d + 'LakeFeature.java', 'utf8'), R = fs.readFileSync(d + 'RootSystemFeature.java', 'utf8');
  ok(/>= 4 && \$\$26\.isLiquid\(\)/.test(L) && /< 4 && !\$\$26\.isSolid\(\)/.test(L), 'Lake shell quote (04n:189-190) matches .decomp');
  ok(/isIn\(FluidTags\.field_15518\) \|\| !\$\$0\.getBlockState\(\$\$7\)\.getMaterial\(\)\.isSolid\(\)/.test(R), 'RootSystem below quote (04n:686-687) matches .decomp');
  breaks++; ok(!/>= 5 && \$\$26/.test(L), 'anti-vacuity: altered quote pattern would fail');
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
