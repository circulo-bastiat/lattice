#!/usr/bin/env node
// audit14493check.mjs — #14493: 04u desert_pyramid was hand-made. The written piece must equal K.DesertTempleGenerator.ops() (04w2,
// .decomp DesertTempleGenerator) cell for cell in all four rotations, with 4 chests facing the middle, logged with chests/desert_pyramid,
// and fillDownwards(sandstone) under local y -5.
import { loadEngine } from './loadsrc.mjs';
function trial(mut, patch) {
  const M = loadEngine({ dom: false, ...(patch ? { patch } : {}) });
  M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const f = [], chk = (c, m) => { if (!c && f.length < 8) f.push(m); };
  const ST = M.Structures, SU = M.StructSurface, S = M.States, G = M.StructureClasses.DesertTempleGenerator;
  const MINY = M.CFG.WORLD_MIN_Y, H = M.CFG.CHUNK_H, ops = G.ops();
  // expected final block per local cell, evaluated here from the pristine op list
  const exp = new Map(), chests = [], downs = [];
  for (const o of ops) {
    if (o[0] === 'block') exp.set(`${o[2]},${o[3]},${o[4]}`, o[1]);
    else if (o[0] === 'fill') { for (let y = o[2]; y <= o[5]; y++) for (let x = o[1]; x <= o[4]; x++) for (let z = o[3]; z <= o[6]; z++) exp.set(`${x},${y},${z}`, (x === o[1] || x === o[4] || y === o[2] || y === o[5] || z === o[3] || z === o[6]) ? o[7] : o[8]); }
    else if (o[0] === 'down') downs.push([o[2], o[3], o[4]]);
    else chests.push([o[2], o[3], o[4]]);
  }
  chk(chests.length === 4 && downs.length === 441, `op list: ${chests.length} chests, ${downs.length} downs`);
  if (mut) mut(G);
  const state = (n) => { const m = /^(\w+)\[(\w+)\]$/.exec(n); return n === 'air' ? 0 : m ? ST.api.withProp(S.stateOf(m[1]), 'facing', m[2]) : S.stateOf(n); };
  const DIR = ['north', 'east', 'south', 'west'];
  for (let rot = 0; rot < 4; rot++) {
    let pieces = null, at0;
    for (let cx = -300; cx < 300 && !pieces; cx += 7) for (let cz = -300; cz < 300 && !pieces; cz += 7) { at0 = [cx, cz]; pieces = ST.defs.desert_pyramid.grammar.expand({ cx, cz }, { nextInt: (n) => (n === 4 ? rot : 0), nextFloat: () => 0.5 }); }
    chk(pieces && pieces.length === 1, 'one piece (no beard)');
    if (!pieces) return f;
    const p = pieces[0];
    chk(p.ox === at0[0] << 4 && p.oz === at0[1] << 4, 'box starts at the chunk corner');
    const SBs = new Map();
    const SB = (cx, cz) => { const k = cx + ',' + cz; if (!SBs.has(k)) SBs.set(k, new Int32Array(H * 256)); return SBs.get(k); };
    M.Gen.chestLog = [];
    for (let cx = p.ox >> 4; cx <= (p.ox + 20) >> 4; cx++) for (let cz = p.oz >> 4; cz <= (p.oz + 20) >> 4; cz++) SU.write(SB(cx, cz), cx, cz, p);
    const world = (x, z) => rot === 0 ? [p.ox + x, p.oz + z] : rot === 1 ? [p.ox + 20 - z, p.oz + x] : rot === 2 ? [p.ox + 20 - x, p.oz + 20 - z] : [p.ox + z, p.oz + 20 - x];
    const at = (x, y, z) => { const [wx, wz] = world(x, z); return SB(wx >> 4, wz >> 4)[((p.oy + y - MINY) << 8) | ((wz & 15) << 4) | (wx & 15)]; };
    const rotated = (st) => rot && st ? M.Jigsaw.rotateStateReal(st, rot) : st;
    const isChest = new Set(chests.map((c) => c.join(',')));
    for (let y = -14; y <= 14; y++) for (let x = 0; x < 21; x++) for (let z = 0; z < 21; z++) {
      const k = `${x},${y},${z}`; if (isChest.has(k)) continue;
      let e = exp.has(k) ? state(exp.get(k)) : 0;
      // the test world is all air, so fillDownwards runs from y -5 to the bottom wherever no op writes
      if (!exp.has(k) && y <= -5) e = state('sandstone');
      chk(at(x, y, z) === rotated(e), `rot ${rot} cell ${k} = ${S.name(at(x, y, z))}, vanilla ${S.name(rotated(e))}`);
    }
    const logged = new Set(M.Gen.chestLog.map((c) => c.join(',')));
    chk(M.Gen.chestLog.length === 4 && logged.size === 4, `rot ${rot}: ${M.Gen.chestLog.length} chest logs`);
    for (const [x, y, z] of chests) {
      const [wx, wz] = world(x, z), [cwx, cwz] = world(10, 10);
      const facing = DIR[cwz < wz ? 0 : cwx > wx ? 1 : cwz > wz ? 2 : 3];
      chk(at(x, y, z) === state(`chest[${facing}]`), `rot ${rot} chest ${x},${y},${z} = ${S.name(at(x, y, z))}, want facing ${facing}`);
      chk(logged.has([wx, p.oy + y, wz, 'minecraft:chests/desert_pyramid'].join(',')), `rot ${rot} chest ${x},${z} has no loot`);
    }
  }
  return f;
}
const base = trial();
let ok = base.length === 0, caught = 0;
if (!ok) console.log('FAIL: ' + base.join('\n  '));
const edit = (find, put) => (file, src) => { if (file !== '04u_struct_surface.js') return src; if (!src.includes(find)) throw new Error('break did not match: ' + find); return src.replace(find, put); };
const mutOps = (fn) => (G) => { const o = G.ops(); fn(o); G.ops = () => o; };
const breaks = [
  [mutOps((o) => { o[0][7] = o[0][8] = 'stone'; })],
  [mutOps((o) => { o.find((x) => x[0] === 'block')[1] = 'cut_sandstone'; })],
  [null, edit('piece.downsFirst = true;', 'piece.downsFirst = false;')],
  [null, edit('piece.chestLoot = ', 'piece.chestNone = ')],
  [null, edit("z < 10 ? 'south'", "z < 10 ? 'north'")],
];
for (const b of breaks) { if (trial(...b).length) caught++; else { ok = false; console.log('break not caught'); } }
console.log(`audit14493: ${caught} breaks caught (desert pyramid = DesertTempleGenerator, 4 rotations)`);
process.exit(ok ? 0 : 1);
