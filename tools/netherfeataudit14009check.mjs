#!/usr/bin/env node
// netherfeataudit14009check.mjs — #14009: the two divergences the .decomp comparison of src/04z_feat_nether.js found.
//  1. BasaltColumnsFeature.CANNOT_REPLACE_BLOCKS starts with LAVA: a column never grows from a cell standing on lava.
//  2. HugeFungusFeature: `origin.y + height + 1 >= generator.getWorldHeight()` — the Nether's is 128, not the 256 column.
// Each is run on its real path (inline configured feature through Features.api) and again on a source with the fix reverted.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };

function trial(patch) {
  const M = loadEngine(patch ? { patch } : {}), F = M.Features, A = F.api, SR = M.States, G = M.Gen;
  G.init(1337, Object.assign(G.defaults(), { climate: 'vanilla' }));
  const MINY = M.CFG.WORLD_MIN_Y, H = M.CFG.CHUNK_H, id = (n) => SR.stateOf(n);
  const at = (x, y, z) => ((y - MINY) << 8) | (z << 4) | x;
  const run = (name, SB, x, y, z, n = 0) => A.runInline(A.inline('minecraft:' + name, name), SB, 0, 0, x, y, z, A.rngAt(1337 + n, 8, 0, 8));
  const o = {};
  // 1. air at y=40 standing on LAVA (y=39), netherrack below that
  { const SB = new Uint16Array(H * 256);
    for (let y = 0; y < 39; y++) for (let i = 0; i < 256; i++) SB[((y - MINY) << 8) | i] = id('netherrack');
    for (let i = 0; i < 256; i++) SB[((39 - MINY) << 8) | i] = id('lava');
    o.cols = run('large_basalt_columns', SB, 8, 40, 8, 1);
    let b = 0; const bs = SR.block[id('basalt')]; for (let i = 0; i < SB.length; i++) if (SB[i] && SR.block[SB[i]] === bs) b++;
    o.colBasalt = b; }
  // 2. nylium floor y<=123, origin y=124: 124 + h(>=4) + 1 >= 128 always
  o.fungusStem = 0; o.fungusRet = 0;
  for (let n = 20; n < 30; n++) {
    const SB = new Uint16Array(H * 256);
    for (let y = 0; y < 124; y++) for (let i = 0; i < 256; i++) SB[((y - MINY) << 8) | i] = id('crimson_nylium');
    o.fungusRet += run('crimson_fungus', SB, 8, 124, 8, n);
    const st = SR.block[id('crimson_stem')]; for (let i = 0; i < SB.length; i++) if (SB[i] && SR.block[SB[i]] === st) o.fungusStem++;
  }
  return o;
}
const real = trial();
ok(real.cols === 0 && real.colBasalt === 0, `columns on lava place nothing (${real.cols}/${real.colBasalt})`);
ok(real.fungusStem === 0 && real.fungusRet === 0, `fungus at y=124 is refused in a 128-high Nether (${real.fungusStem} stems)`);
// real path: genColumn on the_nether runs the fixed features; stems never reach the bedrock roof (y>=127) and the columns still grow
{
  const M = loadEngine({}), G = M.Gen, SR = M.States;
  G.init(1337, Object.assign(G.defaults(), { climate: 'vanilla' })); M.Dim.cur = 'the_nether';
  let stemTop = -999, basalt = 0; const stems = new Set(['crimson_stem', 'warped_stem'].map((n) => SR.block[SR.stateOf(n)])), bas = SR.block[SR.stateOf('basalt')];
  try { for (let cx = 0; cx < 6; cx++) for (let cz = 0; cz < 6; cz++) { const col = G.genColumn(cx, cz);
    for (let s = 0; s < col.sec.length; s++) { const sec = col.sec[s]; if (!sec) continue; for (let i = 0; i < 4096; i++) {
      const v = sec.u >= 0 ? sec.u : (() => { const bits = sec.b, per = 32 / bits, w = (sec.d[i >>> Math.log2(per)] >>> ((i & (per - 1)) * bits)) & ((1 << bits) - 1); return sec.p[w]; })();
      if (!v) continue; const b = SR.block[v]; if (b === bas) basalt++; else if (stems.has(b)) stemTop = Math.max(stemTop, M.CFG.WORLD_MIN_Y + s * 16 + (i >> 8)); } } } } finally { M.Dim.cur = 'overworld'; }
  ok(stemTop < 127, `genColumn Nether: highest fungus stem y=${stemTop} below the roof`);
  ok(basalt > 0, `genColumn Nether: basalt generated (${basalt})`);
}
const brk = [
  ['columns accept lava below', (f, s) => f.includes('04z_feat_nether') ? s.replace("S.noColumn[NS.Reg.id.lava] = 1;", '') : s, (o) => o.colBasalt > 0],
  ['fungus uses the 256 column', (f, s) => f.includes('04z_feat_nether') ? s.replace('y + h + 1 >= 128', 'y + h + 1 >= A.MAXY') : s, (o) => o.fungusStem > 0],
];
for (const [m, patch, caught] of brk) {
  const o = trial(patch);
  if (caught(o)) { breaks++; console.log('  ✓ break caught: ' + m); } else fails.push('break NOT caught: ' + m);
}
console.log(`netherfeataudit14009check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL: ' + f);
process.exit(fails.length ? 1 : 0);
