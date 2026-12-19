#!/usr/bin/env node
// fluidcanfillcheck.mjs — #13144: FlowableFluid.canFill against .decomp 1.18.2 (l.377).
//
//   node tools/fluidcanfillcheck.mjs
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
  ['canFill answers true for everything', 'if (CANFILL_NO[b] === 1) return false;', ''],
  ['blocksMovement test dropped', "if (S.solidMat[b] === 1 && n2 !== 'cobweb'", "if (false && n2 !== 'cobweb'"],
  ['sugar_cane not refused', "'sugar_cane', ", ''],
  ['receivesFlow ignored', 'return coversUnitSquare(rects);\n  };\n  B.coversRect', 'return false;\n  };\n  B.coversRect'],
  ['lava height gate dropped', 'isWater(cur) && fluidAmount(cur) < 4) return;', 'isWater(cur) && false) return;'],
  ['non-blocking blocks refused', "return true;\n  }\n  B.canFill", "return false;\n  }\n  B.canFill"],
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
  setup({ M, w, st, set: (x, y, z, s) => { w.set(x, y, z, s); B.changed(x, y, z); } });
  const wet = (x, y, z) => w.get(x, y, z) !== 0;
  const hist = [];
  for (let i = 0; i < ticks; i++) { B.tick(); M.BlockEntities.tick(); if (perTick) hist.push(probes.map(([x, y, z]) => wet(x, y, z))); }
  return probes.map(([x, y, z]) => M.Reg.names[M.States.block[w.get(x, y, z)]] || 'air');
}

// block -> does water (placed beside it) replace it?  Expected from FlowableFluid.canFill, not from the code under test.
const CASES = [['torch', true], ['stone_button', true], ['cobweb', true], ['carpet_white', true], ['white_carpet', true],
  ['oak_door', false], ['oak_sign', false], ['ladder', false], ['sugar_cane', false], ['seagrass', false], ['kelp', false],
  ['stone', false], ['anvil', false], ['enchanting_table', false], ['cauldron', false], ['oak_planks', false], ['nether_portal', false]];
function scene(patch) {
  const fails = []; let pass = 0;
  for (const [name, fills] of CASES) {
    let known = true;
    const [now] = run(patch, ({ w, st, set }) => {
      const s = st(name); if (!s) { known = false; return; }
      w.set(1, 0, 0, s); set(0, 0, 0, st('water', 0));
    }, 12, [[1, 0, 0]]);
    if (!known) continue;
    const replaced = now === 'water';
    if (replaced === fills) pass++; else fails.push(`${name}: water ${replaced ? 'replaced' : 'kept off'} it, vanilla canFill is ${fills}`);
  }
  // LavaFluid.canBeReplacedWith: lava falling onto water needs height >= 0.444 (amount >= 4). Level 7 = amount 1: lava does not flow.
  for (const [lvl, stoned] of [[7, false], [5, false], [0, true]]) {
    const [below] = run(patch, ({ w, st, set }) => { w.set(0, -1, 0, st('stone')); for (let x = 0; x <= lvl; x++) w.set(x, 0, 0, st('water', lvl - x)); set(0, 0, 0, st('water', lvl)); set(0, 1, 0, st('lava', 0)); },
      40, [[0, 0, 0]]);
    const got = below === 'stone';
    if (got === stoned) pass++; else fails.push(`lava onto water level ${lvl}: stone=${got}, vanilla ${stoned}`);
  }
  run(patch, ({ M }) => {
    const c = M.Behave.canFill, id = M.Reg.id;     // blocks whose own tick would remove them in a scene
    for (const [n, e] of [['bubble_column', false], ['redstone_wire', true], ['lever', true]]) {
      if (id[n] === undefined) continue;
      if (c(M.States.stateOf(n)) === e) pass++; else fails.push(`canFill(${n}) should be ${e}`);
    }
  }, 0, []);
  run(patch, ({ M, st }) => {
    const sc = M.Behave.adjacentSidesCover, a = M.States.stateOf('air') || 0, stn = st('stone');
    // VoxelShapes.adjacentSidesCoverSquare: a full cube's face seals the pair from either side; two empty faces do not.
    for (const [x, d, y, e] of [[a, 3, stn, true], [stn, 2, a, true], [a, 1, a, false], [stn, 0, stn, true]]) {
      if (sc(x, d, y) === e) pass++; else fails.push(`adjacentSidesCover(${x},${d},${y}) should be ${e}`);
    }
  }, 0, []);
  if (pass < 10) fails.push('too few cases known: ' + pass);
  return { fails, pass };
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
console.log('================ fluidcanfillcheck (FlowableFluid.canFill) ================');
console.log(` assertions passed .. ${base.pass}`);
console.log(' failures ........... 0');
console.log(` breaks caught ...... ${breaks}`);
