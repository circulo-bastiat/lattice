#!/usr/bin/env node
// worldtypegolden.mjs — #13606: MC-Lite's amplified and large_biomes worlds vs what the REAL 1.18.2 server generated
// (tools/golden/worldtype-golden-1.18.2.json, written by tools/worldtype-pregen.mjs; seed 1337, 196 chunks per type).
// SOFT PARITY (worldgen is the "middle path", D-172): per type, the top-block-y residual (engine - vanilla) and the surface
// biome agreement are MEASURED and printed as the deviation record, and held to bounds a few points looser than measured.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({}); const G = M.Gen, B = M.Biomes, S = M.Section, SR = M.States, CFG = M.CFG, MINY = CFG.WORLD_MIN_Y;
const gold = JSON.parse(readFileSync(new URL('./golden/worldtype-golden-1.18.2.json', import.meta.url), 'utf8'));
const bare = (n) => String(n).replace(/^minecraft:/, '');
const AIR = /^(air|cave_air|void_air)$/;
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL — ' + m); } };
// BOUNDS: [min biome agreement %, min within-4-blocks height %, max |median residual|]
const BOUND = { amplified: [95, 30, 3], large_biomes: [97, 65, 3] };   // measured 98.99/36.3/-1 and 99.97/74.5/0 on 10 Dec 2026
function measure(type, mut) {
  G.init(gold.seed >>> 0, Object.assign(G.defaults(), { climate: 'vanilla', worldType: type }));
  let n = 0, bioOk = 0, near = 0, exact = 0; const res = [];
  for (const r of gold.types[type]) {
    const col = G.genColumn(r.cx, r.cz);
    for (let ci = 0; ci < 256; ci++) {
      const x = ci & 15, z = ci >> 4; let top = -999;
      for (let sy = CFG.SECTIONS_Y - 1; sy >= 0 && top === -999; sy--) for (let yy = 15; yy >= 0; yy--) {
        const id = S.get(col.sec[sy], (yy << 8) | ci); if (id && !AIR.test(SR.name(id))) { top = MINY + sy * 16 + yy; break; }
      }
      let vt = r.top[ci], vb = r.bio[ci]; if (mut && mut.dy) vt += mut.dy; if (mut && mut.biome) vb = mut.biome;
      if (vt === -999 || top === -999) continue;
      n++; const d = top - vt; res.push(d); if (d === 0) exact++; if (Math.abs(d) <= 4) near++;
      if (bare(B.name(G.biomeAt3((r.cx << 4) + x, vt, (r.cz << 4) + z))) === vb) bioOk++;
    }
  }
  res.sort((a, b) => a - b);
  return { n, bio: 100 * bioOk / n, near: 100 * near / n, exact: 100 * exact / n, med: res[res.length >> 1], p10: res[Math.floor(n * 0.1)], p90: res[Math.floor(n * 0.9)] };
}
const check = (type, m, tag) => {
  const [b, h, md] = BOUND[type];
  return m.bio >= b && m.near >= h && Math.abs(m.med) <= md;
};
for (const type of Object.keys(BOUND)) {
  const m = measure(type);
  console.log(`${type}: ${m.n} columns · biome agree ${m.bio.toFixed(2)}% · height exact ${m.exact.toFixed(1)}% within4 ${m.near.toFixed(1)}% · residual median ${m.med} p10 ${m.p10} p90 ${m.p90}`);
  ok(m.n >= 40000, `${type}: only ${m.n} columns compared`);
  ok(check(type, m), `${type}: outside the soft-parity bound ${JSON.stringify(BOUND[type])}`);
}
// anti-vacuity: break the golden data and the verdict must flip
let breaks = 0;
for (const type of Object.keys(BOUND)) {
  for (const mut of [{ dy: 40 }, { biome: 'deep_dark' }]) { if (!check(type, measure(type, mut))) breaks++; else ok(false, `${type}: break ${JSON.stringify(mut)} not caught`); }
}
console.log(`${breaks + 4} assertions, ${fails} failures, ${breaks} breaks caught`);
ok(breaks === 4, 'not every break was caught');
console.log(fails ? `${fails} failed` : 'worldtypegolden OK');
process.exit(fails ? 1 : 0);
