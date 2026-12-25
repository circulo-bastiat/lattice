#!/usr/bin/env node
// #14494: the jungle_pyramid piece against JungleTempleGenerator, cell for cell. The reference is tools/golden/jungle-temple-ops-1.18.2.json
// (transliterated from .decomp by tools/jungletemple-golden.mjs), replayed here with its own facing transform and the same random stream,
// for all four facings; then a real generated temple (blocks, chest/dispenser loot log) and the two loot tables.
import fs from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
const OPS = JSON.parse(fs.readFileSync(new URL('./golden/jungle-temple-ops-1.18.2.json', import.meta.url), 'utf8'));
const M = loadEngine({ extra: ['07c_blockentity.js', '07e_loot.js'], dom: false });
M.Loot.init({ loot: fs.readFileSync(new URL('../assets/loot.bin', import.meta.url)).toString('base64'), lootBytes: JSON.parse(fs.readFileSync(new URL('../assets/loot.meta.json', import.meta.url), 'utf8')).jsonBytes });
M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const A = M.Structures.api, SU = M.StructSurface, ST = M.Structures, S = M.States;
const stream = () => { let s = 1; return { nextFloat: () => (s = (s * 16807) % 2147483647) / 2147483647 }; };
const CW = { north: 'east', east: 'south', south: 'west', west: 'north' }, FL = { north: 'south', south: 'north' };
const OPQ = /^(cobblestone|mossy_cobblestone|chiseled_stone_bricks|dispenser|sticky_piston)\b/;
const DIR = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
/** expected world-relative cells 'x,y,z' -> 'name[props]' and loot rows */
function expect(facing) {
  const rnd = stream(), cells = new Map(), loot = [];
  const pos = (x, z) => [[x, 14 - z], [z, x], [x, z], [14 - z, x]][facing];
  const tw = (v) => { if (facing === 2 || facing === 3) v = FL[v] || v; if (facing === 1 || facing === 3) v = CW[v] || v; return v; };
  for (const [x, y, z, spec, table] of OPS) {
    const [wx, wz] = pos(x, z), k = [wx, y, wz].join();
    let v;
    if (spec === '?') v = rnd.nextFloat() < 0.4 ? 'mossy_cobblestone' : 'cobblestone';
    else if (spec === 'chest') {
      const near = (d) => cells.get([wx + DIR[d][0], y, wz + DIR[d][1]].join()) || 'air';
      const op = Object.keys(DIR).filter((d) => OPQ.test(near(d)));
      const opp = (d) => CW[CW[d]];
      let f;
      if (op.length === 1) f = opp(op[0]);
      else { f = 'north'; if (op.includes(f)) f = opp(f); if (op.includes(f)) f = CW[f]; if (op.includes(f)) f = opp(f); }
      v = 'chest[facing=' + f + ']';
    } else v = spec.replace(/^([a-z_]+)\[(.*)\]$/, (m, n, p) => n + '[' + p.split(',').map((kv) => kv.split('=').map(tw).join('=')).join(',') + ']');
    cells.set(k, v);
    if (table) loot.push([wx, y, wz, 'minecraft:' + table].join());
  }
  return { cells, loot };
}
const stateOf = (spec) => {
  if (spec === 'air') return 0;
  const m = /^([a-z_]+)(?:\[(.*)\])?$/.exec(spec); let st = A.stateOf(m[1]);
  for (const kv of (m[2] ? m[2].split(',') : [])) { const [k, v] = kv.split('='); st = A.withProp(st, k, v); }
  return st;
};
/** number of differing cells / loot rows between the built piece and the reference */
function diff(piece, facing) {
  const e = expect(facing), got = new Map(), c = piece.cells;
  for (let i = 0; i < c.length; i += 4) got.set([c[i], c[i + 1], c[i + 2]].join(), c[i + 3] === -1 ? 0 : c[i + 3]);
  let bad = Math.abs(got.size - e.cells.size);
  for (const [k, v] of e.cells) if (got.get(k) !== stateOf(v)) bad++;
  const l = piece.loot.map((r) => r.join()).sort().join('|');
  if (l !== e.loot.sort().join('|')) bad++;
  return bad;
}
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
ok(S.ready !== false && ['tripwire_hook', 'sticky_piston', 'repeater', 'dispenser', 'lever'].every((n) => A.stateOf(n) > 0), 'blocks resolve');
for (let f = 0; f < 4; f++) {
  const p = SU.jungleTemplePiece(0, 0, 70, f, stream());
  ok(diff(p, f) === 0, `facing ${f}: ${diff(p, f)} cells differ from JungleTempleGenerator`);
  ok(p.x1 === (f & 1 ? 14 : 11) && p.z1 === (f & 1 ? 11 : 14) && p.y0 === 70, 'box ' + f);
}
const br = (mut) => { const p = SU.jungleTemplePiece(0, 0, 70, 1, stream()); mut(p); if (diff(p, 1) > 0) breaks++; else fails.push('anti-vacuity: mutation not caught'); };
br((p) => { p.cells[3] = p.cells[3] === A.stateOf('cobblestone') ? A.stateOf('mossy_cobblestone') : A.stateOf('cobblestone'); });
br((p) => { p.loot.pop(); });
br((p) => { p.cells.length -= 4; });
if (diff(SU.jungleTemplePiece(0, 0, 70, 1, stream()), 3) > 0) breaks++; else fails.push('anti-vacuity: wrong facing not caught');

// a generated temple: the writer puts the piece in the world and logs its loot
const si = ST.sets.findIndex((s) => String(s.name).endsWith('jungle_temples'));
let at = null;
for (let rz = -8; rz <= 8 && !at; rz++) for (let rx = -8; rx <= 8 && !at; rx++) at = ST.startsOfRegion(si, rx, rz).find((s) => s.def.name === 'jungle_pyramid') || null;
ok(at, 'a jungle temple start exists');
if (at) {
  const p = at.pieces.find((q) => q.kind === 'blocks'), chests = [], cols = new Map();
  ok(at.pieces.length === 1, 'one piece: no beard, no shave');
  for (let cz = p.z0 >> 4; cz <= p.z1 >> 4; cz++) for (let cx = p.x0 >> 4; cx <= p.x1 >> 4; cx++) { const col = M.Gen.genColumn(cx, cz); cols.set(cx + ',' + cz, col); chests.push(...(col.chests || [])); }
  const at3 = (x, y, z) => { const col = cols.get((x >> 4) + ',' + (z >> 4)), ly = y - M.CFG.WORLD_MIN_Y; return M.Section.get(col.sec[ly >> 4], ((ly & 15) << 8) | ((z & 15) << 4) | (x & 15)); };
  let n = 0, bad = 0;
  for (let i = 0; i < p.cells.length; i += 4) { if (p.cells[i + 3] < 0) continue; n++; if (at3(p.ox + p.cells[i], p.oy + p.cells[i + 1], p.oz + p.cells[i + 2]) !== p.cells[i + 3]) bad++; }
  ok(n > 800 && bad <= n * 0.01, `generated world: ${bad}/${n} temple blocks differ`);
  const mine = chests.filter((c) => /jungle_temple/.test(c[3]));
  ok(mine.length === 4 && mine.filter((c) => /dispenser$/.test(c[3])).length === 2, 'loot log: 2 chests + 2 dispensers, got ' + mine.length);
}
for (const t of ['chests/jungle_temple', 'chests/jungle_temple_dispenser']) ok((M.Loot.rollTable(t, {}) || []).length > 0, 'loot table ' + t + ' rolls');
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  ✗ ' + f);
process.exit(fails.length ? 1 : 0);
