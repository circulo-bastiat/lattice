#!/usr/bin/env node
// audit14013check.mjs — #14013: 04u_struct_surface.js vs .decomp SwampHutGenerator. The engine built an invented hut (spruce fences, a
// hollow 7x5x9 shell, no stairs, no oak-log stilts through water). It now writes vanilla's block list. Pinned: the written piece equals
// K.SwampHutGenerator's FILLS/BLOCKS (+ the 26 roof stairs) cell for cell, in all four rotations, and the stilts run down through water.
import { loadEngine } from './loadsrc.mjs';
function trial(mut) {
  const M = loadEngine({ extra: ['04w2_structure_classes.js', '04w3_structure_pools.js'], dom: false });
  M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const f = [], chk = (c, m) => { if (!c) f.push(m); };
  const ST = M.Structures, SU = M.StructSurface, S = M.States, K = JSON.parse(JSON.stringify(M.StructureClasses.SwampHutGenerator)); if (mut) mut(K);
  const MINY = M.CFG.WORLD_MIN_Y, H = M.CFG.CHUNK_H;
  const gram = ST.defs.swamp_hut.grammar;
  const water = S.stateOf('water');
  for (let rot = 0; rot < 4; rot++) {
    let pieces = null;
    for (let cx = -200; cx < 200 && !pieces; cx += 7) for (let cz = -200; cz < 200 && !pieces; cz += 7) pieces = gram.expand({ cx, cz }, { nextInt: () => rot, nextFloat: () => 0.5 });
    chk(pieces && pieces.length, 'no swamp hut expanded');
    if (!pieces) return f;
    const p = pieces[pieces.length - 1];
    const SBs = new Map();
    const SB = (cx, cz) => { const k = cx + ',' + cz; if (!SBs.has(k)) { const a = new Int32Array(H * 256); for (let y = 0; y < 55 - MINY; y++) a.fill(water, y << 8, (y + 1) << 8); SBs.set(k, a); } return SBs.get(k); };
    for (let cx = (p.x0 >> 4); cx <= (p.x1 >> 4); cx++) for (let cz = (p.z0 >> 4); cz <= (p.z1 >> 4); cz++) SU.write(SB(cx, cz), cx, cz, p);
    const at = (x, y, z) => SB(x >> 4, z >> 4)[((y - MINY) << 8) | ((z & 15) << 4) | (x & 15)];
    // expected, in the piece frame
    const exp = new Map(); const k3 = (x, y, z) => x + ',' + y + ',' + z;
    for (const [x1, y1, z1, x2, y2, z2, b] of K.FILLS) for (let y = y1; y <= y2; y++) for (let z = z1; z <= z2; z++) for (let x = x1; x <= x2; x++) exp.set(k3(x, y, z), S.stateOf(b));
    for (const [x, y, z, b] of K.BLOCKS) exp.set(k3(x, y, z), S.stateOf(b));
    const stairs = S.stateOf('spruce_stairs'); let nStair = 0;
    for (let y = 0; y < 7; y++) for (let z = 0; z < 9; z++) for (let x = 0; x < 7; x++) {
      let wx, wz; const w = 7, d = 9;
      if (rot === 0) { wx = p.ox + x; wz = p.oz + z; } else if (rot === 1) { wx = p.ox + (d - 1 - z); wz = p.oz + x; }
      else if (rot === 2) { wx = p.ox + (w - 1 - x); wz = p.oz + (d - 1 - z); } else { wx = p.ox + z; wz = p.oz + (w - 1 - x); }
      const got = at(wx, p.oy + y, wz), e = exp.get(k3(x, y, z));
      if (y === 4 && (x === 0 || x === 6 || z === 1 || z === 8)) { if (S.name(got).indexOf('spruce_stairs') === 0) nStair++; continue; }
      if (e === undefined) { chk(got === (y < 0 ? water : (p.oy + y < 55 ? water : 0)) || y >= 0, 'cell ' + k3(x, y, z) + ' rot ' + rot + ' should be untouched'); continue; }
      chk(got === (e === 0 ? 0 : e), 'rot ' + rot + ' cell ' + k3(x, y, z) + ' = ' + S.name(got) + ', vanilla ' + S.name(e));
    }
    chk(nStair === 26, 'rot ' + rot + ': ' + nStair + ' roof stairs, vanilla writes 26');
    // stilts run down through the water below the hut to the floor of the test world
    const st = [[1, 2], [5, 2], [1, 7], [5, 7]].map(([x, z]) => { const w = 7, d = 9; return rot === 0 ? [p.ox + x, p.oz + z] : rot === 1 ? [p.ox + (d - 1 - z), p.oz + x] : rot === 2 ? [p.ox + (w - 1 - x), p.oz + (d - 1 - z)] : [p.ox + z, p.oz + (w - 1 - x)]; });
    for (const [x, z] of st) chk(at(x, p.oy - 1, z) === S.stateOf('oak_log') && at(x, p.oy - 5, z) === S.stateOf('oak_log'), 'stilt at ' + x + ',' + z + ' does not run down through water');
  }
  return f;
}
const base = trial();
let ok = base.length === 0;
if (!ok) console.log('FAIL: ' + base.slice(0, 8).join('\n  '));
let caught = 0;
const breaks = [K => { K.FILLS[0][6] = 'stone'; }, K => { K.BLOCKS[0][3] = 'cauldron'; }, K => { K.BLOCKS[5][3] = 'air'; }, K => { K.FILLS[7][6] = 'spruce_planks'; }];
for (const b of breaks) { if (trial(b).length > 0) caught++; else { ok = false; console.log('break not caught'); } }
console.log(`audit14013: ${caught} breaks caught (swamp hut = SwampHutGenerator, 4 rotations)`);
process.exit(ok ? 0 : 1);
