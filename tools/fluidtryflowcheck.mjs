#!/usr/bin/env node
// fluidtryflowcheck.mjs — #12931 (AUDIT-B4a): FlowableFluid.tryFlow / getSpread against .decomp 1.18.2.
//
//   node tools/fluidtryflowcheck.mjs
//
// Expected values are worked from .decomp/net/minecraft/fluid/FlowableFluid.java, not computed by the code under test:
//  * getSpread (l.334): a hole directly below the neighbour is distance 0; method_15742 (l.255) at call `k` looks at the cells
//    k+1 away and recurses while k < getFlowSpeed. So a hole is found up to flowSpeed+1 cells away: water (speed 4) sees
//    one 5 away, overworld lava (speed 2) one 3 away. Found -> only that way is taken, so the opposite side stays dry.
//  * tryFlow (l.116): `else if (isStill() || !method_15736(below))` spreads sideways, so a SOURCE standing on water spreads.
//    After flowing down, 3+ still same-fluid horizontal neighbours (method_15740) ALSO spread sideways that same tick.
// ANTI-VACUITY: four edits to the real 07b source, each must fail this check.
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const A = (f) => join(MCLITE_ROOT, 'assets', f);
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '07b_behaviour.js', '07c_blockentity.js',
  '14b_physics.js', '07f_redstone.js', '07h_entities.js', '07i_entitylist.js'];
const breakers = [
  ['slope search one step short', 'if (depth < reach) {', 'if (depth < reach - 1) {'],
  ['a source over water never spreads', "else if (fluidLevel(st) === 0 || !hole) spreadSides", 'else if (!hole) spreadSides'],
  ['3 still neighbours rule dropped', 'if (stills >= 3) spreadSides', 'if (false) spreadSides'],
  ['nether lava slope dropped', 'LAVA_SLOPE_WARM = 4', 'LAVA_SLOPE_WARM = 2'],
  ['nether lava decrease dropped', 'LAVA_DROPOFF_WARM = 1', 'LAVA_DROPOFF_WARM = 2'],
  ['ultrawarm test ignored', 'return !!(D && D.current && D.current().ultrawarm)', 'return false'],
  ['lava slope doubled', 'var WATER_SLOPE = 4, LAVA_SLOPE = 2;', 'var WATER_SLOPE = 4, LAVA_SLOPE = 4;'],
];

function run(patch, setup, ticks, probes, perTick, dim) {
  const M = loadEngine({ extra: EXTRA, dom: false, patch });
  const rdj = (f) => JSON.parse(readFileSync(A(f), 'utf8')), b64 = (f) => readFileSync(A(f)).toString('base64');
  M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  M.Recipes.init({ recipes: b64('recipes.bin'), recipesBytes: rdj('recipes.meta.json').jsonBytes });
  M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
  const cells = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
  const w = { get: (x, y, z) => cells.get(key(x, y, z)) || 0, set: (x, y, z, s) => { if (s) cells.set(key(x, y, z), s); else cells.delete(key(x, y, z)); } };
  w.getBlock = w.get; w.setBlock = w.set; w.getLight = () => 240;
  M.Behave.init(w); M.BlockEntities.init(); M.Redstone.init();
  if (M.Entities && M.Entities.init) M.Entities.init();
  if (M.EntityList && M.EntityList.init) M.EntityList.init();
  if (!M.World) M.World = { getBlock: w.get };
  const S = M.States, B = M.Behave;
  if (dim) M.Dim.cur = dim;
  const st = (n, l) => { let s = S.stateOf(n); if (l !== undefined) s = B.setProp(s, 'level', l); return s; };
  for (let x = -8; x <= 16; x++) for (let z = -8; z <= 8; z++) { w.set(x, -1, z, st('stone')); w.set(x, -2, z, st('stone')); }
  setup({ w, st, set: (x, y, z, s) => { w.set(x, y, z, s); B.changed(x, y, z); } });
  const wet = (x, y, z) => w.get(x, y, z) !== 0;
  const hist = [];
  for (let i = 0; i < ticks; i++) { B.tick(); M.BlockEntities.tick(); if (perTick) hist.push(probes.map(([x, y, z]) => wet(x, y, z))); }
  return perTick ? hist : probes.map(([x, y, z]) => wet(x, y, z));
}

function scene(patch) {
  const fails = []; let pass = 0;
  const ok = (c, m) => { if (c) pass++; else fails.push(m); };
  // 1. hole at distance d: the far side (-1,0,0) is dry iff the hole was found (d <= speed+1), and (1,0,0) is wet either way.
  for (const [fluid, speed, ticks] of [['water', 4, 200], ['lava', 2, 900]]) {
    for (let d = 1; d <= speed + 2; d++) {
      const [far, near] = run(patch, ({ w, st, set }) => { w.set(d, -1, 0, 0); set(0, 0, 0, st(fluid, 0)); }, ticks, [[-1, 0, 0], [1, 0, 0]]);
      ok(near, `${fluid} hole ${d}: the way to the hole is wet`);
      ok(far === (d > speed + 1), `${fluid} hole ${d}: far side ${far ? 'wet' : 'dry'}, vanilla finds holes up to ${speed + 1} away`);
    }
  }
  // 1b. ultrawarm lava (LavaFluid.java l.140-166: speed 4 / decrease 1 / delay 10 in the Nether, 2 / 2 / 30 elsewhere):
  //     hole search reaches 5 away, and a flat lava source spreads 7 cells (amount 8-k) instead of 3 (8-2k).
  for (let d = 4; d <= 6; d++) {
    const [far] = run(patch, ({ w, st, set }) => { w.set(d, -1, 0, 0); set(0, 0, 0, st('lava', 0)); }, 300, [[-1, 0, 0]], false, 'the_nether');
    ok(far === (d > 5), `nether lava hole ${d}: far side ${far ? 'wet' : 'dry'}, ultrawarm speed 4 finds holes up to 5 away`);
  }
  for (const [dim, reachX] of [['the_nether', 7], ['overworld', 3]]) {
    const [inR, outR] = run(patch, ({ st, set }) => set(0, 0, 0, st('lava', 0)), 400, [[reachX, 0, 0], [reachX + 1, 0, 0]], false, dim);
    ok(inR && !outR, `${dim} flat lava reaches exactly ${reachX} cells`);
  }
  // 2. a source on a source spreads sideways (the lower cell is still water, so the upper one is `isStill`).
  const [side] = run(patch, ({ st, set }) => { set(0, 0, 0, st('water', 0)); set(0, 1, 0, st('water', 0)); }, 200, [[-1, 1, 0]]);
  ok(side, 'a source standing on water spreads sideways');
  // 3. down + sideways in one tick with 3 still neighbours: the same tick (0,-1,0) first turns wet, (0,0,-1) does too.
  const h = run(patch, ({ w, st, set }) => {
    w.set(0, -1, 0, 0); w.set(0, -2, 0, 0); w.set(0, -3, 0, 0);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, 0]]) set(x, 0, z, st('water', 0));
  }, 12, [[0, -1, 0], [0, 0, -1]], true);
  const first = h.findIndex((r) => r[0]);
  ok(first >= 0, 'the hole below fills');
  ok(first >= 0 && h[first][1], '3 still neighbours: sideways spread happens the tick the cell flows down');
  return { pass, fails };
}

const base = scene(undefined);
let breaks = 0; const bad = [];
for (const [name, from, to] of breakers) {
  let hit = false;
  const r = scene((f, src) => { if (f === '07b_behaviour.js') { if (src.includes(from)) hit = true; return src.replace(from, to); } return src; });
  if (!hit) bad.push('anti-vacuity: pattern not found: ' + name);
  else if (r.fails.length) breaks++; else bad.push('anti-vacuity: not caught: ' + name);
}
for (const f of [...base.fails, ...bad]) console.log('  ✗ ' + f);
if (base.fails.length || bad.length) { console.log(`FAIL ${base.fails.length} failures, ${bad.length} anti-vacuity problems`); process.exit(1); }
console.log('================ fluidtryflowcheck (FlowableFluid.tryFlow / getSpread) ================');
console.log(` assertions passed .. ${base.pass}`);
console.log(' failures ........... 0');
console.log(` breaks caught ...... ${breaks}`);
