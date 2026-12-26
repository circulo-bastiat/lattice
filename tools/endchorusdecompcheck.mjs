#!/usr/bin/env node
// endchorusdecompcheck.mjs — #14010: ChorusFlowerBlock.generate places step by step (.decomp ChorusFlowerBlock.java:181-189):
// a step whose neighbours are blocked returns AFTER the earlier steps were placed. Also pins the RNG draw order.
import { loadEngine } from './loadsrc.mjs';
let fails = 0, breaks = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
function run(M) {
  M.Reg.init && 0; M.EndTerrain.init(1n);
  const ET = M.EndTerrain, B = ET.state().B, map = new Map(), k = (x, y, z) => x + ',' + y + ',' + z;
  const w = { get: (x, y, z) => map.get(k(x, y, z)) || 0, set: (x, y, z, s) => map.set(k(x, y, z), s) };
  map.set(k(0, 0, 0), 0); map.set(k(0, -1, 0), B.end_stone);
  map.set(k(1, 2, 0), B.end_stone);                       // blocks step i=1 (y+2) whatever the height
  // find a seed whose first nextInt(4)+1+1 >= 3 so step 1 is reached
  let seed = 0, rnd, h;
  for (;; seed++) { rnd = new M.Noise.LegacyRandom(BigInt(seed)); h = rnd.nextInt(4) + 2; if (h >= 3) break; }
  rnd = new M.Noise.LegacyRandom(BigInt(seed));
  ET.generateChorus(w, rnd, 0, 0, 0);
  return { placedStep0: w.get(0, 1, 0) !== 0 && w.get(0, 0, 0) !== 0, notStep1: w.get(0, 2, 0) === 0, noFlower: w.get(0, 3, 0) !== B.chorus_flower && w.get(0, 4, 0) !== B.chorus_flower };
}
const R = run(loadEngine());
for (const [n, v] of Object.entries(R)) ok(v, 'real: ' + n);
try {
  const M2 = loadEngine({ patch: (f, s) => { if (f !== '04za_end.js') return s;
    const a = "      if (!surroundedByAir(w, x, y + i + 1, z, -1)) return;\n      w.set(x, y + i + 1, z, chorusState(w, x, y + i + 1, z));\n      w.set(x, y + i, z, chorusState(w, x, y + i, z));\n    }";
    if (!s.includes(a)) throw new Error('break did not match');
    return s.replace(a, "      if (!surroundedByAir(w, x, y + i + 1, z, -1)) return;\n    }\n    for (i = 0; i < h; i++) { w.set(x, y + i + 1, z, chorusState(w, x, y + i + 1, z)); w.set(x, y + i, z, chorusState(w, x, y + i, z)); }"); } });
  const bad = Object.values(run(M2)).some((v) => !v);
  if (bad) { breaks++; console.log('  ✓ break caught: all-or-nothing chorus stem'); } else { fails++; console.log('FAIL BREAK NOT CAUGHT'); }
} catch (e) { fails++; console.log('FAIL ' + e.message); }
console.log('endchorusdecompcheck: 4 assertions, ' + fails + ' failures, ' + breaks + ' breaks caught');
process.exit(fails ? 1 : 0);
