#!/usr/bin/env node
// lithiumbenchrun.mjs — #13378: ONE tree's side of the LITHIUM before/after bench. Runs a named world for N ticks with the
// same wrappers/seed as lithiummeasure.mjs and prints one JSON line {world, ticks, fp, entities, mean, p95, sub:{name:ms/tick}, absent}.
// It is copied into the baseline worktree by lithiumbench.mjs and uses that tree's own src (loadsrc is relative to this file).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const ASSETS = join(MCLITE_ROOT, 'assets');
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const WORLD = arg('--world', 'flat200'), TICKS = +arg('--ticks', 200);
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '14d_survival.js', '07b_behaviour.js', '07_world.js',
  '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '07f_redstone.js',
  '07m_breed.js', '07n_tame.js', '07q_effects.js', '07r_mount.js', '07u_leash.js', '07v_spell.js', '07w_passive.js', '07za_explosion.js', '07zu_poi.js', '07zx_particle.js', '07zzo_stats.js'];
const POINTS = [
  ['pathfinding', 'Ai', 'findPath'], ['pathfinding', 'Ai', 'findSwimPath'],
  ['goal/sensor ticking', 'EntityList', 'tickMob'], ['goal/sensor ticking', 'Ai', 'runningGoals'],
  ['POI search', 'Poi', 'getInCircle'], ['POI search', 'Poi', 'getPosition'], ['POI search', 'Poi', 'tick'],
  ['entity-vs-block collision', 'Physics', 'move'], ['VoxelShape lookup (shapeAt)', 'Physics', 'shapeAt'],
  ['entity-vs-entity lookup', 'EntityList', 'mergeNear'], ['entity-vs-entity lookup', 'EntityList', 'pushAround'], ['entity-vs-entity lookup', 'EntityList', 'all'],
  ['block entities (hopper/furnace)', 'BlockEntities', 'tick'],
  ['redstone updates', 'Redstone', 'update'], ['redstone updates', 'Redstone', 'diodeTick'], ['redstone updates', 'Redstone', 'torchTick'], ['redstone updates', 'Redstone', 'observerTick'],
  ['explosions', 'Explosion', 'explode'], ['other entity ticking', 'EntityList', 'tickOne'],
  ['random ticks', 'World', 'randomTick'], ['spawning', 'Spawn', 'tick'],
];
const SUBS = ['pathfinding', 'goal/sensor ticking', 'POI search', 'entity-vs-block collision', 'VoxelShape lookup (shapeAt)', 'entity-vs-entity lookup',
  'block entities (hopper/furnace)', 'redstone updates', 'explosions', 'other entity ticking', 'random ticks', 'spawning', 'fluid ticks', 'scheduled tick queue'];

const M = loadEngine({ extra: EXTRA, dom: false });
const im = JSON.parse(readFileSync(join(ASSETS, 'items.meta.json'), 'utf8'));
M.Items.init({ items: readFileSync(join(ASSETS, 'items.bin')).toString('base64'), itemsBytes: im.rawBytes });
const rm = JSON.parse(readFileSync(join(ASSETS, 'recipes.meta.json'), 'utf8'));
M.Recipes.init({ recipes: readFileSync(join(ASSETS, 'recipes.bin')).toString('base64'), recipesBytes: rm.jsonBytes });
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8')) });
M.Entities.init(); M.EntityList.init(); M.BlockEntities.init(); M.Behave.init(M.World);
if (M.Ai.init) M.Ai.init();
if (M.Redstone && M.Redstone.init) M.Redstone.init();
if (M.Explosion && M.Explosion.init) M.Explosion.init();

const prof = { ms: Object.create(null), absent: [], stack: [] };
const add = (k, ms) => { prof.ms[k] = (prof.ms[k] || 0) + ms; };
for (const [sys, ns, fn] of POINTS) {
  const o = M[ns], f = o && o[fn];
  if (typeof f !== 'function') { prof.absent.push(ns + '.' + fn); continue; }
  o[fn] = function () {
    const st = prof.stack, fr = { t0: performance.now(), child: 0 }; st.push(fr);
    try { return f.apply(this, arguments); } finally { st.pop(); const dt = performance.now() - fr.t0; if (st.length) st[st.length - 1].child += dt; add(sys, dt - fr.child); }
  };
}
{
  const B = M.Behave, W = M.World, S = M.States, orig = B.scheduledTick;
  B.scheduledTick = function (x, y, z) {
    const st = prof.stack, fr = { t0: performance.now(), child: 0 }; let sys = 'scheduled tick queue';
    try { const b = W.getBlock(x, y, z), n = b ? S.block[b] : 0; if (n && (n === M.Reg.id.water || n === M.Reg.id.lava)) sys = 'fluid ticks'; } catch (e) { /* classify only */ }
    st.push(fr);
    try { return orig.call(this, x, y, z); } finally { st.pop(); const dt = performance.now() - fr.t0; if (st.length) st[st.length - 1].child += dt; add(sys, dt - fr.child); }
  };
}

const W = M.World, S = M.States, EL = M.EntityList, BE = M.BlockEntities, CH = M.CH;
const st = (n) => S.stateOf(n) | 0;
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
function chunks(r) { W.init(1); for (let cx = -r; cx <= r; cx++) for (let cz = -r; cz <= r; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); } BE.clear(); }
const TYPES = ['cow', 'pig', 'sheep', 'chicken', 'zombie', 'villager', 'skeleton', 'spider'];

function flat200() { // identical to lithiummeasure.mjs's scenario
  chunks(2);
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) W.setBlock(x, 3, z, st('stone'));
  for (let i = 0; i < 12; i++) {
    const x = -20 + i * 2;
    W.setBlock(x, 4, 20, st('chest')); BE.get(x, 4, 20) || BE.create(x, 4, 20, 'chest');
    W.setBlock(x, 5, 20, st('hopper')); const h = BE.get(x, 5, 20) || BE.create(x, 5, 20, 'hopper');
    if (h && h.items) h.items[0] = M.Inventory.stack('cobblestone', 64);
    W.setBlock(x, 4, 22, st('furnace')); BE.get(x, 4, 22) || BE.create(x, 4, 22, 'furnace');
  }
  for (let x = -20; x < 20; x++) W.setBlock(x, 4, -20, st('redstone_wire'));
  for (let x = -20; x < 20; x += 4) W.setBlock(x, 4, -21, st('redstone_torch'));
  for (let x = -5; x <= 5; x++) for (let z = 8; z <= 12; z++) W.setBlock(x, 4, z, st('water'));
  W.setBlock(0, 8, 10, st('water')); W.setBlock(3, 8, 10, st('lava'));
  for (let i = 0; i < 200; i++) EL.spawn(TYPES[i % 8], (rnd() - 0.5) * 40 + 0.5, 4, (rnd() - 0.5) * 30 - 5 + 0.5);
  for (let x = -5; x <= 5; x++) for (let z = 8; z <= 12; z++) M.Behave.scheduleFluidTick(x, 4, z, 1 + ((x + z) & 7));
  M.Behave.scheduleFluidTick(0, 8, 10, 1); M.Behave.scheduleFluidTick(3, 8, 10, 1);
  if (M.Poi && M.Poi.rescanNow) M.Poi.rescanNow();
}
const hgt = (x, z) => 20 + Math.round(6 * Math.sin(x * 0.11) + 5 * Math.cos(z * 0.09) + 3 * Math.sin((x + z) * 0.23));
function terrain() { // deterministic rolling hills (grass/dirt/stone), a pond, trees, 120 mobs; no worldgen so both trees build the same world
  chunks(2);
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) {
    const h = hgt(x, z);
    for (let y = 2; y < h - 3; y++) W.setBlock(x, y, z, st('stone'));
    for (let y = h - 3; y < h; y++) W.setBlock(x, y, z, st('dirt'));
    W.setBlock(x, h, z, st('grass_block'));
  }
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) { const h = hgt(x, z); for (let y = h; y <= h + 1; y++) W.setBlock(x, y, z, st('water')); }
  for (let i = 0; i < 25; i++) { const x = Math.round((rnd() - 0.5) * 50), z = Math.round((rnd() - 0.5) * 50), h = hgt(x, z); for (let y = 1; y <= 4; y++) W.setBlock(x, h + y, z, st('oak_log')); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) W.setBlock(x + dx, h + 5, z + dz, st('oak_leaves')); }
  for (let i = 0; i < 120; i++) { const x = (rnd() - 0.5) * 50, z = (rnd() - 0.5) * 50; EL.spawn(TYPES[i % 8], Math.floor(x) + 0.5, hgt(Math.floor(x), Math.floor(z)) + 1, Math.floor(z) + 0.5); }
  if (M.Poi && M.Poi.rescanNow) M.Poi.rescanNow();
}
function many() { // 'many entities' (LITHIUM-7): 600 mobs crammed into a 16x16 pen on a flat floor, the pairwise-scan worst case
  chunks(2);
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) W.setBlock(x, 3, z, st('stone'));
  for (let i = -9; i <= 9; i++) for (let y = 4; y <= 6; y++) { W.setBlock(i, y, -9, st('stone')); W.setBlock(i, y, 9, st('stone')); W.setBlock(-9, y, i, st('stone')); W.setBlock(9, y, i, st('stone')); }
  for (let i = 0; i < 600; i++) EL.spawn(TYPES[i % 8], (rnd() - 0.5) * 16 + 0.5, 4, (rnd() - 0.5) * 16 + 0.5);
  if (M.Poi && M.Poi.rescanNow) M.Poi.rescanNow();
}

function fingerprint() {
  let h = 0x811c9dc5 | 0; const mix = (v) => { h ^= v | 0; h = Math.imul(h, 0x01000193); };
  for (let x = -30; x <= 30; x++) for (let y = 2; y <= 40; y++) for (let z = -30; z <= 30; z++) mix(W.getBlock(x, y, z));
  for (const e of EL.all()) { mix(e.id); for (const c of String(e.type)) mix(c.charCodeAt(0)); mix(Math.round(e.x * 1e4)); mix(Math.round(e.y * 1e4)); mix(Math.round(e.z * 1e4)); }
  const items = []; BE.forEach((be) => { if (be.items) for (const s of be.items) if (s) items.push(s.n | 0); });
  for (const n of items) mix(n);
  return (h >>> 0).toString(16) + '/' + EL.count() + 'e/' + items.length + 'i';
}

Math.random = (() => { let rs = 987654321; return () => ((rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296); })();
({ flat200, terrain, many })[WORLD]();
for (const k of Object.keys(prof.ms)) delete prof.ms[k]; // setup is not tick cost
const per = [], subTick = {}; for (const k of SUBS) subTick[k] = [];
let prevMs = {};
for (let i = 0; i < TICKS; i++) {
  const a = performance.now();
  if (WORLD === 'flat200') {
    if (i === TICKS >> 1 && M.Explosion && M.Explosion.ready) M.Explosion.explode(null, 0.5, 5, -10, 4, true, Math.random);
    if (i % 40 === 0) for (let z = 8; z <= 12; z += 4) M.Behave.scheduleFluidTick(0, 8, z, 1);
    if (i % 40 === 0) W.setBlock(-20, 4, -22, S.stateOf(i % 80 ? 'air' : 'redstone_block') | 0);
  }
  if (M.Behave.ready) M.Behave.tick();
  if (W.randomTick) W.randomTick(M.Behave.rng);
  EL.tick();
  if (M.Spawn && M.Spawn.ready) M.Spawn.tick();
  BE.tick();
  per.push(performance.now() - a);
  for (const k of SUBS) { const v = prof.ms[k] || 0; subTick[k].push(v - (prevMs[k] || 0)); prevMs[k] = v; }
}
const tot = per.reduce((a, b) => a + b, 0), sorted = per.slice().sort((a, b) => a - b);
const sub = {}, subP95 = {}; for (const k of SUBS) { sub[k] = (prof.ms[k] || 0) / TICKS; const a = subTick[k].slice().sort((x, y) => x - y); subP95[k] = a[Math.floor(a.length * 0.95)]; }
console.log(JSON.stringify({ world: WORLD, ticks: TICKS, fp: fingerprint(), entities: EL.count(), mean: tot / TICKS, p95: sorted[Math.floor(sorted.length * 0.95)], sub, subP95, absent: prof.absent }));
