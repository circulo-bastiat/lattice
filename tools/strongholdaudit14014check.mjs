#!/usr/bin/env node
// strongholdaudit14014check.mjs — #14014: .decomp comparison of src/04x_struct_stronghold.js, the numbers that CAN be held to the jar.
//  StoneBrickRandomizer thresholds (0.2/0.5/0.55), the piece budget (depth > 50), the span (<= 112 of the start's min), the 11 piece box sizes.
import { readFileSync } from 'node:fs';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const J = readFileSync(MCLITE_ROOT + '.decomp/net/minecraft/structure/StrongholdGenerator.java', 'utf8');
const SRCF = readFileSync(MCLITE_ROOT + 'src/04x_struct_stronghold.js', 'utf8');

// jar: thresholds in order, depth and span limits
const thr = [...J.slice(J.indexOf('class StoneBrickRandomizer')).matchAll(/< (0\.\d+)F/g)].slice(0, 3).map((m) => Math.round(parseFloat(m[1]) * 100));
const jarDepth = +/if \(\$\$7 > (\d+)\)/.exec(J)[1];
const jarSpan = +/<= (\d+) && Math\.abs/.exec(J)[1];
// jar piece dims: SIZE_X/Y/Z per class
const dims = {};
for (const m of J.matchAll(/(?:public )?static class (\w+) extends StrongholdGenerator\.Piece \{([\s\S]*?)\n    \}\n/g)) {
  const g = (n) => { const r = new RegExp(n + ' = (\\d+)').exec(m[2]); return r ? +r[1] : null; };
  dims[m[1]] = [g('SIZE_X'), g('SIZE_Y'), g('SIZE_Z')];
}
dims.LeftTurn = dims.RightTurn = dims.Turn; // SIZE_* live on the abstract Turn
const MAP = { Corridor: 'straight', LeftTurn: 'left_turn', RightTurn: 'right_turn', SquareRoom: 'room_crossing', FiveWayCrossing: 'five_crossing',
  Stairs: 'straight_stairs', SpiralStaircase: 'stairs_down', PrisonHall: 'prison_hall', ChestCorridor: 'chest_corridor', Library: 'library', PortalRoom: 'portal_room' };

function trial(patch) {
  const M = loadEngine(patch ? { patch } : {});
  const o = { wall: [], dims: {} };
  M.Gen.init(20260924, Object.assign(M.Gen.defaults(), { climate: 'vanilla', features: true }));
  const ST = M.Structures;
  for (const [lim] of ST.WALL_MIX) { o.wall.push(lim); }
  o.wall = o.wall.slice(0, 3);
  o.depth = +/MAX_DEPTH = (\d+)/.exec(patch ? patch('04x_struct_stronghold.js', SRCF) : SRCF)[1];
  o.span = +/MAX_SPAN = (\d+)/.exec(patch ? patch('04x_struct_stronghold.js', SRCF) : SRCF)[1];
  const src = patch ? patch('04x_struct_stronghold.js', SRCF) : SRCF;
  for (const m of src.matchAll(/\{ name: '(\w+)',\s+w: (\d+), h: (\d+), d: (\d+)/g)) o.dims[m[1]] = [+m[2], +m[3], +m[4]];
  return o;
}
function judge(o) {
  const bad = [];
  if (o.wall.join() !== thr.join()) bad.push('wall ' + o.wall + ' vs ' + thr);
  if (o.depth !== jarDepth) bad.push('depth');
  if (o.span !== jarSpan) bad.push('span');
  for (const [jc, en] of Object.entries(MAP)) {
    const j = dims[jc]; const e = o.dims[en];
    if (!j || j.includes(null)) { bad.push('no jar dims ' + jc); continue; }
    if (!e || e.join() !== j.join()) bad.push('dims ' + en + ' ' + e + ' vs ' + j);
  }
  return bad;
}
ok(thr.join() === '20,50,55', 'jar thresholds parsed ' + thr);
ok(jarDepth === 50 && jarSpan === 112, 'jar limits parsed');
const real = judge(trial());
ok(real.length === 0, 'engine matches jar: ' + real.join('; '));
const brk = [
  ['mossy threshold', (f, s) => f.includes('04x_struct') ? s.replace("[50, 'mossy_stone_bricks']", "[30, 'mossy_stone_bricks']") : s],
  ['depth', (f, s) => f.includes('04x_struct') ? s.replace('MAX_DEPTH = 50', 'MAX_DEPTH = 40') : s],
  ['span', (f, s) => f.includes('04x_struct') ? s.replace('MAX_SPAN = 112', 'MAX_SPAN = 100') : s],
  ['library depth', (f, s) => f.includes('04x_struct') ? s.replace('w: 14, h: 11, d: 15', 'w: 14, h: 11, d: 14') : s],
];
for (const [m, patch] of brk) {
  if (judge(trial(patch)).length) { breaks++; console.log('  ✓ break caught: ' + m); } else fails.push('break NOT caught: ' + m);
}
console.log(`strongholdaudit14014check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL: ' + f);
process.exit(fails.length ? 1 : 0);
