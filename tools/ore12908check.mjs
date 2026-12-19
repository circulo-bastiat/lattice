#!/usr/bin/env node
// #12908: OreFeature / ScatteredOreFeature (04j placeOre) vs .decomp 1.18.2.
//  - each cell of the sphere union is tested ONCE (vanilla's BitSet): on an all-exposed plate with discard 0.5 about half
//    of the covered cells convert (re-testing would push it toward 1 - 0.5^k);
//  - ScatteredOreFeature: nextInt(size+1) attempts at spread round((f-f)*min(i,7)) per axis, exact cell set vs the Java.
// Anti-vacuity: mutated sources must fail.
import fs from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function run(patch) {
  const M = patch ? loadEngine({ patch }) : loadEngine(); const A = M.Features.api;
  const MINY = A.MINY, H = A.H, stone = A.stateOf('stone'), iron = A.stateOf('iron_ore');
  const tgt = [{ target: { predicate_type: 'minecraft:block_match', block: 'minecraft:stone' }, state: { Name: 'minecraft:iron_ore' } }];
  const mk = () => new Uint16Array(H * 256);
  const idx = (x, y, z) => ((y - MINY) << 8) | (z << 4) | x;
  const out = {};
  // plate: stone only at y=0, air above and below => every cell exposed
  let cov = 0, conv = 0;
  for (let s = 1; s <= 400; s++) {
    const g0 = A.oreGen('ore', { size: 17, discard_chance_on_air_exposure: 0, targets: tgt });
    const g5 = A.oreGen('ore', { size: 17, discard_chance_on_air_exposure: 0.5, targets: tgt });
    const a = mk(), b = mk();
    for (let i = 0; i < 256; i++) { a[((0 - MINY) << 8) | i] = stone; b[((0 - MINY) << 8) | i] = stone; }
    cov += A.placeOre(g0, a, 0, 0, 8, 0, 8, s * 7919);
    conv += A.placeOre(g5, b, 0, 0, 8, 0, 8, s * 7919);
  }
  out.ratio = conv / cov; out.cov = cov;
  // scattered vs the Java, all stone
  let same = 0, tot = 0;
  for (let s = 1; s <= 60; s++) {
    const g = A.oreGen('scattered_ore', { size: 12, discard_chance_on_air_exposure: 0, targets: tgt });
    const SB = mk(); SB.fill(stone);
    const seed = s * 104729, X = 8, Y = 20, Z = 8;
    A.placeOre(g, SB, 0, 0, X, Y, Z, seed);
    const r = new M.Carvers.Rng(seed | 0, (seed / 65536) | 0, X * 31 + Z * 17 + Y);
    const want = new Set(), n = r.nextInt(13);
    for (let i = 0; i < n; i++) {
      const m = Math.min(i, 7), d = () => Math.round((r.nextFloat() - r.nextFloat()) * m);
      const dx = d(), dy = d(), dz = d(); want.add(idx(X + dx, Y + dy, Z + dz));
    }
    let got = 0; for (let i = 0; i < SB.length; i++) if (SB[i] === iron) { got++; if (!want.has(i)) got = -1e9; }
    tot++; if (got === want.size) same++;
  }
  out.same = same; out.tot = tot;
  return out;
}
const A = run(null);
ok(A.cov > 500, 'plate cells covered ' + A.cov);
ok(Math.abs(A.ratio - 0.5) < 0.06, 'discard 0.5 converts ~half of covered cells once each: ' + A.ratio.toFixed(3));
ok(A.same === A.tot, 'scattered ore cell sets equal the Java: ' + A.same + '/' + A.tot);
for (const [what, patch] of [
  ['no bitset dedupe', (f, s) => f === '04j_features.js' ? s.replace('if (seen.has(key)) continue;', '') : s],
  ['scattered spread floor', (f, s) => f === '04j_features.js' ? s.replace('var dx = Math.round(', 'var dx = Math.floor(') : s],
  ['scattered spread unclamped', (f, s) => f === '04j_features.js' ? s.replace('var m = Math.min(i, 7)', 'var m = i') : s],
]) {
  // found-check: the mutation must change the source (else it is a no-op break)
  { const src = fs.readFileSync(new URL('../src/04j_features.js', import.meta.url), 'utf8'); if (patch('04j_features.js', src) === src) { fails.push('mutation not found: ' + what); continue; } }
  let c = false; try { const B = run(patch); c = !(Math.abs(B.ratio - 0.5) < 0.06) || B.same !== B.tot; } catch (e) { c = true; }
  breaks++; ok(c, 'anti-vacuity: ' + what);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} ok, ${breaks} breaks caught, 0 failed`);
process.exit(fails.length ? 1 : 0);
