#!/usr/bin/env node
// rtick14908check.mjs — #14908 (AUDIT-B4m): 07b random / scheduled ticks against .decomp 1.18.2.
//   node tools/rtick14908check.mjs
// Expected values are worked from LavaFluid.onRandomTick, NyliumBlock.randomTick, SpreadableBlock.canSurvive/canSpread,
// PodzolBlock (no randomTick), IceBlock.melt, AttachedStemBlock.getStateForNeighborUpdate and ScaffoldingBlock.
// ANTI-VACUITY: edits to the real 07b source, each must fail this check.
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const A = (f) => join(MCLITE_ROOT, 'assets', f);
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '07b_behaviour.js', '07c_blockentity.js',
  '14b_physics.js', '07f_redstone.js', '07h_entities.js', '07i_entitylist.js'];
const breakers = [
  ['no lava tick', 'rules[B.LAVA] = tickLava;', ''],
  ['lava ignores burnability', 'return st !== 0 && burnableById[S.block[st]] === 1;', 'return st !== 0;'],
  ['lava walks through walls', ') return false;\n      }\n    } else {', ') continue;\n      }\n    } else {'],
  ['no nylium decay', "['crimson_nylium', 'warped_nylium'].forEach", '[].forEach'],
  ['podzol spreads', 'if (+k !== R.id.podzol) rules[k]', 'rules[k]'],
  ['lava/waterlogged cover ignored', '(((isWater(above) || isLava(above)) && fluidAmount(above) === 8) || (!isWater(above) && S.waterIn[above]))', '(isWater(above) && fluidAmount(above) === 8)'],
  ['spreads under flowing water', 'if (isWater(up) || (up !== 0 && S.waterIn[up])) continue;', ''],
  ['ice never vanishes', 'ultraWarm() ? 0 : fluidState', 'false ? 0 : fluidState'],
  ['attached stem stays', 'if (g !== 0 && S.block[g] === R.id[att[2]]) return state;', 'return state;'],
  ['wet scaffolding never re-counts', 'if (st === 0 || isFluid[S.block[st]]) return;', 'if (st === 0 || isFluid[S.block[st]] || wlSource(st)) return;'],
];

function engine(patch) {
  const M = loadEngine({ extra: EXTRA, dom: false, patch });
  const rdj = (f) => JSON.parse(readFileSync(A(f), 'utf8')), b64 = (f) => readFileSync(A(f)).toString('base64');
  M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  M.Recipes.init({ recipes: b64('recipes.bin'), recipesBytes: rdj('recipes.meta.json').jsonBytes });
  M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
  const cells = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
  const w = { get: (x, y, z) => cells.get(key(x, y, z)) || 0, set: (x, y, z, s) => { if (s) cells.set(key(x, y, z), s); else cells.delete(key(x, y, z)); } };
  w.getBlock = w.get; w.setBlock = w.set; w.getLight = () => 0xff;
  M.Behave.init(w); M.BlockEntities.init(); M.Redstone.init();
  if (!M.World) M.World = { getBlock: w.get };
  const home = M.Dim.cur;
  const S = M.States, B = M.Behave;
  // one engine per scene (loading it is the slow part): each world() empties the cells and picks the dimension
  return (dim) => { cells.clear(); B.clearSchedule(); M.Dim.cur = dim || home; return { M, S, B, w, st: (n) => S.stateOf(n), name: (x, y, z) => { const s = w.get(x, y, z); return s ? M.Reg.names[S.block[s]] : 'air'; } }; };
}
const seq = (...v) => { let i = 0; return () => (i < v.length ? v[i++] : 0.5); };

function scene(patch) {
  const fails = []; let pass = 0;
  const ok = (c, m) => { if (c) pass++; else fails.push(m); };
  const tick = (t, rnd) => t.B.randomTick(0, 0, 0, rnd);
  // lava, n = 1 (nextInt(3) = 1): one step straight up (dx = dz = 0) into air beside planks
  const world = engine(patch);
  let t = world(); t.w.set(0, 0, 0, t.st('lava')); t.w.set(1, 1, 0, t.st('oak_planks'));
  tick(t, seq(0.4, 0.5, 0.5)); ok(t.name(0, 1, 0) === 'fire', 'lava lights air beside planks');
  t = world(); t.w.set(0, 0, 0, t.st('lava')); t.w.set(1, 1, 0, t.st('stone'));
  tick(t, seq(0.4, 0.5, 0.5)); ok(t.name(0, 1, 0) === 'air', 'stone does not burn');
  // n = 2, the first step is stone (blocksMovement): the walk ends there
  t = world(); t.w.set(0, 0, 0, t.st('lava')); t.w.set(0, 1, 0, t.st('stone')); t.w.set(1, 2, 0, t.st('oak_planks'));
  tick(t, seq(0.7, 0.5, 0.5, 0.5, 0.5)); ok(t.name(0, 2, 0) === 'air', 'a solid cell stops the walk');
  // n = 0: three horizontal picks, the first at (1,0,0) burnable with air above
  t = world(); t.w.set(0, 0, 0, t.st('lava')); t.w.set(1, 0, 0, t.st('oak_planks'));
  tick(t, seq(0, 0.9, 0.5)); ok(t.name(1, 1, 0) === 'fire', 'lava lights the top of planks beside it');
  // nylium
  for (const [cover, want] of [[null, 'crimson_nylium'], ['stone', 'netherrack']]) {
    t = world(); t.w.set(0, 0, 0, t.st('crimson_nylium')); if (cover) t.w.set(0, 1, 0, t.st(cover));
    tick(t, seq()); ok(t.name(0, 0, 0) === want, `nylium under ${cover || 'air'} -> ${want}`);
  }
  // podzol: no random tick at all
  t = world(); ok(!t.B.hasRandomTick(t.st('podzol')) && t.B.hasRandomTick(t.st('mycelium')), 'podzol has no randomTick, mycelium has');
  // grass death under full fluid / waterlogged cover
  for (const [name, state] of [['lava', (q) => q.st('lava')], ['waterlogged slab', (q) => q.B.setProp(q.B.setProp(q.st('oak_slab'), 'type', 'top'), 'waterlogged', true)]]) {
    t = world(); t.w.set(0, 0, 0, t.st('grass_block')); t.w.set(0, 1, 0, state(t)); tick(t, seq());
    ok(t.name(0, 0, 0) === 'dirt', `grass dies under ${name}`);
  }
  // flowing water (level 3 -> fluid level 5) does not kill the grass under it
  t = world(); t.w.set(0, 0, 0, t.st('grass_block')); t.w.set(0, 1, 0, t.B.setProp(t.st('water'), 'level', 3)); tick(t, seq());
  ok(t.name(0, 0, 0) === 'grass_block', 'grass survives under flowing water');
  // spread: target (1,0,0) = picks (2/3, 3/5, 1/3) -> +1, 0, 0
  for (const flowing of [false, true]) {
    t = world(); t.w.set(0, 0, 0, t.st('grass_block')); t.w.set(1, 0, 0, t.st('dirt'));
    if (flowing) t.w.set(1, 1, 0, t.B.setProp(t.st('water'), 'level', 3));
    tick(t, seq(0.9, 0.7, 0.5)); ok(t.name(1, 0, 0) === (flowing ? 'dirt' : 'grass_block'), `spread ${flowing ? 'refused under flowing water' : 'onto open dirt'}`);
  }
  // ice
  for (const [dim, want] of [[undefined, 'water'], ['the_nether', 'air']]) {
    t = world(dim); t.w.set(0, 0, 0, t.st('ice')); tick(t, seq()); ok(t.name(0, 0, 0) === want, `ice melts to ${want}`);
  }
  // attached stem: removing the gourd it faces reverts it to a stem of age 7; with the gourd it stays
  for (const gone of [false, true]) {
    t = world(); t.w.set(0, -1, 0, t.st('farmland')); t.w.set(1, -1, 0, t.st('dirt'));
    t.w.set(0, 0, 0, t.B.setProp(t.st('attached_melon_stem'), 'facing', 'east'));
    t.w.set(1, 0, 0, gone ? 0 : t.st('melon')); t.B.changed(1, 0, 0);
    ok(t.name(0, 0, 0) === (gone ? 'melon_stem' : 'attached_melon_stem'), gone ? 'gourd gone -> stem' : 'gourd present -> attached');
    if (gone) ok(t.B.propName(t.w.get(0, 0, 0), 'age') === '7', 'the reverted stem is age 7');
  }
  // waterlogged scaffolding on stone: its scheduled tick re-counts distance 7 -> 0
  t = world(); t.w.set(0, -1, 0, t.st('stone'));
  t.w.set(0, 0, 0, t.B.setProp(t.B.setProp(t.st('scaffolding'), 'distance', 7), 'waterlogged', true));
  t.B.scheduledTick(0, 0, 0); ok(t.B.propName(t.w.get(0, 0, 0), 'distance') === '0', 'waterlogged scaffolding re-counts');
  // the burnable list is the Material.burnable() blocks of the jar extract (carpet, replaceable plant, wood, bamboo x2, wool, tnt, leaves)
  t = world();
  const bad = [];
  for (const line of readFileSync(join(MCLITE_ROOT, 'tools/golden/block-materials-1.18.2.tsv'), 'utf8').split('\n')) {
    if (!line || line[0] === '#') continue;
    const [n, m] = line.split('\t');
    if (t.M.Reg.id[n] === undefined) continue;
    t.w.set(0, 0, 0, t.M.Reg.realFirst[t.M.Reg.id[n]] + t.M.Reg.defaultState[t.M.Reg.id[n]]);
    if (t.B.isBurnableMaterial(0, 0, 0) !== 'dgzBCDEF'.includes(m)) bad.push(n);
  }
  ok(!bad.length, 'burnable list matches the materials extract: ' + bad.slice(0, 5));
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
console.log(`rtick14908check: ${base.pass} assertions, 0 failures, ${breaks} breaks caught`);
