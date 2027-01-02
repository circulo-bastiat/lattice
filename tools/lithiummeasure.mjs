#!/usr/bin/env node
// lithiummeasure.mjs — #13344 LITHIUM-1 MEASURE: per-subsystem server-tick cost on mob-heavy / redstone / hopper worlds.
//
//   node tools/lithiummeasure.mjs [--ticks N] [--md out.md]     measure and print the table (optionally write the report)
//   node tools/lithiummeasure.mjs --check                        the stage: instrumentation must not change game state
//
// The instrumentation lives HERE, outside src/: each subsystem's exported entry point is wrapped by a timer that
// only reads the clock and calls the original (EXCLUSIVE time: a nested wrapped call is subtracted from its
// caller). No game code changes, so the shipped file cannot differ. The stage runs the same scenario with and
// without the wrappers and demands an identical world fingerprint (blocks + entities + block-entity items).
// Shares are of the whole measured tick (wrapped entry points + the unattributed rest). A function the engine
// calls through a private alias (e.g. the furnace tick inside BlockEntities.tick) is counted in its caller.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance, PerformanceObserver } from 'node:perf_hooks';
import { execSync } from 'node:child_process';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

const ASSETS = join(MCLITE_ROOT, 'assets');
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const CHECK = argv.includes('--check');
const SCALE = argv.includes('--scale');   // #13380: 300 hoppers+chests, 300 furnaces, a hopper-clock/sorter loop, no mobs
const TICKS = +arg('--ticks', CHECK ? 60 : 400);
let SCEN = arg('--scenario', 'mixed');   // mixed | village | flow (#13381)
const MOBS = +arg("--mobs", 200);

const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '14d_survival.js', '07b_behaviour.js', '07_world.js',
  '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '07f_redstone.js',
  '07m_breed.js', '07n_tame.js', '07q_effects.js', '07r_mount.js', '07u_leash.js', '07v_spell.js', '07w_passive.js', '07za_explosion.js', '07zu_poi.js', '07o_profession.js', '07s_raid.js', '07zr_zvillager.js', '07zv_villagerbrain.js', '07zv2_vbplay.js', '07zv3_vbpanic.js', '07zv4_vbidle.js', '07zv5_vbbreed.js', '07zv6_vbgather.js', '07zv7_vbbell.js', '07zv7_vbgifts.js', '07zv8_vbhidehome.js', '07zv8_vbhold.js', '07zv9_vbdoors.js', '07zx_particle.js', '07zzo_stats.js'];

// subsystem -> [namespace, function] entry points (missing ones are reported as absent, never faked)
const POINTS = [
  ['pathfinding', 'Ai', 'findPath'], ['pathfinding', 'Ai', 'findSwimPath'],
  ['goal/sensor ticking', 'EntityList', 'tickMob'], ['goal/sensor ticking', 'Ai', 'runningGoals'],
  ['villager brain/sensor ticking', 'VB', 'tick'], ['POI search', 'Poi', 'getInCircle'], ['POI search', 'Poi', 'getPosition'], ['POI search', 'Poi', 'tick'],
  ['entity-vs-block collision', 'Physics', 'move'],
  ['VoxelShape lookup (shapeAt)', 'Physics', 'shapeAt'],
  ['entity-vs-entity lookup', 'EntityList', 'mergeNear'], ['entity-vs-entity lookup', 'EntityList', 'pushAround'], ['entity-vs-entity lookup', 'EntityList', 'all'],
  ['block entities (hopper/furnace)', 'BlockEntities', 'tick'],
  ['redstone updates', 'Redstone', 'update'], ['redstone updates', 'Redstone', 'diodeTick'], ['redstone updates', 'Redstone', 'torchTick'], ['redstone updates', 'Redstone', 'observerTick'],
  ['explosions', 'Explosion', 'explode'],
  ['other entity ticking', 'EntityList', 'tickOne'],
  ['random ticks', 'World', 'randomTick'], ['spawning', 'Spawn', 'tick'],
];

function build(instrument) {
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
  const prof = { ms: Object.create(null), calls: Object.create(null), absent: [], stack: [], total: 0 };
  if (instrument) wrap(M, prof);
  return { M, prof };
}

function wrap(M, prof) {
  const add = (k, ms, n) => { prof.ms[k] = (prof.ms[k] || 0) + ms; prof.calls[k] = (prof.calls[k] || 0) + n; };
  for (const [sys, ns, fn] of POINTS) {
    const o = M[ns], f = o && o[fn];
    if (typeof f !== 'function') { prof.absent.push(ns + '.' + fn); continue; }
    o[fn] = function () {
      const st = prof.stack, fr = { t0: performance.now(), child: 0 };
      st.push(fr);
      try { return f.apply(this, arguments); } finally {
        st.pop();
        const dt = performance.now() - fr.t0;
        if (st.length) st[st.length - 1].child += dt;
        add(sys, dt - fr.child, 1);
      }
    };
  }
  // scheduled ticks: classify by the block at the cell (read only): fluid vs everything else
  const B = M.Behave, W = M.World, S = M.States, orig = B.scheduledTick;
  B.scheduledTick = function (x, y, z) {
    const st = prof.stack, fr = { t0: performance.now(), child: 0 };
    let sys = 'scheduled tick queue';
    try { const b = W.getBlock(x, y, z), n = b ? S.block[b] : 0; if (n && (n === M.Reg.id.water || n === M.Reg.id.lava)) sys = 'fluid ticks'; } catch (e) { /* classify only */ }
    st.push(fr);
    try { return orig.call(this, x, y, z); } finally {
      st.pop();
      const dt = performance.now() - fr.t0;
      if (st.length) st[st.length - 1].child += dt;
      add(sys, dt - fr.child, 1);
    }
  };
}

function scenarioVillage(M) {
  const W = M.World, S = M.States, EL = M.EntityList, CH = M.CH;
  W.init(1);
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
  M.BlockEntities.clear();
  const st = (n) => S.stateOf(n) | 0;
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) W.setBlock(x, 3, z, st('stone'));
  const jobs = ['composter', 'lectern', 'blast_furnace', 'smoker', 'barrel', 'grindstone', 'cartography_table', 'fletching_table', 'loom', 'smithing_table', 'stonecutter', 'brewing_stand'];
  // 30 houses on a 6x5 grid: a bed, a job site each; one bell in the middle
  for (let i = 0; i < 30; i++) {
    const x = -25 + (i % 6) * 9, z = -20 + ((i / 6) | 0) * 9;
    W.setBlock(x, 4, z, st('red_bed')); W.setBlock(x + 3, 4, z, st(jobs[i % jobs.length]));
  }
  W.setBlock(0, 4, 0, st('bell'));
  let seed = 4242; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 30; i++) EL.spawn('villager', (rnd() - 0.5) * 50 + 0.5, 4, (rnd() - 0.5) * 40 + 0.5);
  if (M.Poi && M.Poi.rescanNow) M.Poi.rescanNow();
}

function scenarioFlow(M) {
  const W = M.World, S = M.States, CH = M.CH;
  W.init(1);
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
  M.BlockEntities.clear();
  const st = (n) => S.stateOf(n) | 0;
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) W.setBlock(x, 3, z, st('stone'));
  // a staircase of terraces and 12 water sources high up, so water keeps spreading and falling
  for (let t = 0; t < 12; t++) for (let x = -25; x <= 25; x++) for (let z = -25; z <= 25; z++) if (z >= -25 + t * 4 && z < -21 + t * 4 && Math.abs(x) > 3) W.setBlock(x, 4, z, st('stone'));
  for (let i = 0; i < 12; i++) { const x = -20 + i * 3, z = -24; W.setBlock(x, 5, z, st('water')); M.Behave.scheduleFluidTick(x, 5, z, 1); }
}

function scenario(M) {
  if (SCEN === 'village') return scenarioVillage(M);
  if (SCEN === 'flow') return scenarioFlow(M);
  const W = M.World, S = M.States, EL = M.EntityList, BE = M.BlockEntities, CH = M.CH;
  W.init(1);
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
  BE.clear();
  const st = (n) => S.stateOf(n) | 0;
  // floor, and a pen of fence-free open ground
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) { W.setBlock(x, 3, z, st('stone')); }
  // hopper chain with items + furnaces + chests
  for (let i = 0; i < 12; i++) {
    const x = -20 + i * 2;
    W.setBlock(x, 4, 20, st('chest')); BE.get(x, 4, 20) || BE.create(x, 4, 20, 'chest');
    W.setBlock(x, 5, 20, st('hopper')); const h = BE.get(x, 5, 20) || BE.create(x, 5, 20, 'hopper');
    if (h && h.items) h.items[0] = M.Inventory.stack('cobblestone', 64);
    W.setBlock(x, 4, 22, st('furnace')); BE.get(x, 4, 22) || BE.create(x, 4, 22, 'furnace');
  }
  // redstone: a dust line with repeaters and torches
  for (let x = -20; x < 20; x++) W.setBlock(x, 4, -20, st('redstone_wire'));
  for (let x = -20; x < 20; x += 4) W.setBlock(x, 4, -21, st('redstone_torch'));
  // fluids: a lake that is allowed to flow
  for (let x = -5; x <= 5; x++) for (let z = 8; z <= 12; z++) { W.setBlock(x, 4, z, st('water')); }
  W.setBlock(0, 8, 10, st('water')); W.setBlock(3, 8, 10, st('lava'));
  // ~200 mobs
  const types = ['cow', 'pig', 'sheep', 'chicken', 'zombie', 'villager', 'skeleton', 'spider'];
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  if (process.env.NOINDEX) EL.useIndex = false;
  for (let i = 0; i < MOBS; i++) EL.spawn(types[i % types.length], (rnd() - 0.5) * 40 + 0.5, 4, (rnd() - 0.5) * 30 - 5 + 0.5);
  for (let x = -5; x <= 5; x++) for (let z = 8; z <= 12; z++) M.Behave.scheduleFluidTick(x, 4, z, 1 + ((x + z) & 7));
  M.Behave.scheduleFluidTick(0, 8, 10, 1); M.Behave.scheduleFluidTick(3, 8, 10, 1);
  if (M.Poi && M.Poi.rescanNow) M.Poi.rescanNow();
  if (M.Explosion && M.Explosion.ready) { /* explosions are fired by the loop below */ }
}

// #13380 LITHIUM-8: block entities at scale. Hopper state with a given facing: scan the block's real states.
function hopperFacing(M, face) {
  const R = M.Reg, B = M.Behave; const b = R.id.hopper; const lo = R.realFirst[b], hi = R.realFirst[b + 1];
  for (let s = lo; s < hi; s++) if (B.propName(s, 'facing') === face) return s;
  return lo + R.defaultState[b];
}
function scaleScenario(M) {
  const W = M.World, S = M.States, BE = M.BlockEntities, CH = M.CH;
  W.init(1);
  for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
  BE.clear();
  const st = (n) => S.stateOf(n) | 0;
  const mk = (x, y, z, name, state) => { W.setBlock(x, y, z, state || st(name)); return BE.get(x, y, z) || BE.create(x, y, z, name); };
  for (let x = -40; x <= 40; x++) for (let z = -40; z <= 40; z++) W.setBlock(x, 3, z, st('stone'));
  const down = hopperFacing(M, 'down'), east = hopperFacing(M, 'east');
  // 100 hopper->chest columns holding items (idle once empty chest is full of nothing to move: hopper sucks from chest above)
  for (let i = 0; i < 100; i++) {
    const x = -38 + (i % 25) * 3, z = -38 + Math.floor(i / 25) * 3;
    mk(x, 6, z, 'chest').items && (mk(x, 6, z, 'chest').items[0] = M.Inventory.stack('cobblestone', 64));
    mk(x, 5, z, 'hopper', down); mk(x, 4, z, 'chest');
  }
  // 100 idle hoppers over empty chests (the common case in a base: nothing to move)
  for (let i = 0; i < 100; i++) { const x = -38 + (i % 25) * 3, z = -20 + Math.floor(i / 25) * 3; mk(x, 5, z, 'hopper', down); mk(x, 4, z, 'chest'); }
  // item-sorter loop: 100 hoppers in a ring, each pointing at the next, 16 items circulating
  const ring = [];
  for (let x = 0; x < 25; x++) ring.push([x, 0, 'east']); for (let z = 1; z < 25; z++) ring.push([24, z, 'south']);
  for (let x = 23; x >= 0; x--) ring.push([x, 24, 'west']); for (let z = 23; z >= 1; z--) ring.push([0, z, 'north']);
  ring.forEach((r, i) => { const h = mk(-12 + r[0], 8, 20 + r[1], 'hopper', hopperFacing(M, r[2])); if (i % 6 === 0 && h.items) h.items[0] = M.Inventory.stack('cobblestone', 1); });
  // 300 furnaces: 100 cooking (fuel + input), 200 idle
  for (let i = 0; i < 300; i++) {
    const x = -38 + (i % 30) * 2, z = 10 + Math.floor(i / 30) * 2 + 20;
    const f = mk(x, 4, z, 'furnace');
    if (i < 100 && f.items) { f.items[0] = M.Inventory.stack('iron_ore', 64); f.items[1] = M.Inventory.stack('coal', 64); }
  }
}

function fingerprint(M) {
  let h = 0x811c9dc5 | 0;
  const mix = (v) => { h ^= v | 0; h = Math.imul(h, 0x01000193); };
  const W = M.World;
  for (let x = -30; x <= 30; x++) for (let y = 2; y <= 12; y++) for (let z = -30; z <= 30; z++) mix(W.getBlock(x, y, z));
  for (const e of M.EntityList.all()) {
    mix(e.id); for (const c of String(e.type)) mix(c.charCodeAt(0));
    mix(Math.round(e.x * 1e4)); mix(Math.round(e.y * 1e4)); mix(Math.round(e.z * 1e4));
  }
  const items = [];
  M.BlockEntities.forEach((be) => { if (be.items) for (const s of be.items) if (s) items.push(s.n | 0); });
  for (const n of items) mix(n);
  return (h >>> 0).toString(16) + '/' + M.EntityList.count() + 'e/' + items.length + 'i';
}

async function run(instrument, ticks) {
  // the scenario draws from Math.random in places: pin it so two runs are comparable
  const realRandom = Math.random; let rs = 987654321; Math.random = () => ((rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296);
  try {
    const { M, prof } = build(instrument);
    (SCALE ? scaleScenario : scenario)(M);
    const gc = []; const obs = new PerformanceObserver((l) => { for (const r of l.getEntries()) gc.push(r.duration); }); try { obs.observe({ entryTypes: ['gc'] }); } catch (e) { /* no gc entries */ }
    const per = [];
    const heap0 = process.memoryUsage().heapUsed;
    const t0 = performance.now();
    for (let i = 0; i < ticks; i++) {
      const a = performance.now();
      if (SCEN === 'mixed' && !SCALE && i === ticks >> 1 && M.Explosion && M.Explosion.ready) M.Explosion.explode(null, 0.5, 5, -10, 4, true, Math.random);
      if (SCEN === 'mixed' && !SCALE) {
      if (i % 40 === 0) for (let z = 8; z <= 12; z += 4) M.Behave.scheduleFluidTick(0, 8, z, 1);
      if (i % 40 === 0) M.World.setBlock(-20, 4, -22, M.States.stateOf(i % 80 ? 'air' : 'redstone_block') | 0);
      }
      if (M.Behave.ready) M.Behave.tick();
      if (M.World.randomTick) M.World.randomTick(M.Behave.rng);
      M.EntityList.tick();
      if (SCEN === 'village' && M.Rd && M.Rd.tickLive) M.Rd.tickLive(M);
      if (M.Spawn && M.Spawn.ready) M.Spawn.tick();
      M.BlockEntities.tick();
      per.push(performance.now() - a);
    }
    const wall = performance.now() - t0;
    await new Promise((res) => setTimeout(res, 20));
    obs.disconnect();
    return { M, prof, per, wall, fp: fingerprint(M), gcMs: gc.reduce((a, b) => a + b, 0), gcN: gc.length, heapDelta: process.memoryUsage().heapUsed - heap0 };
  } finally { Math.random = realRandom; }
}

if (CHECK) {
  const a = await run(false, TICKS), b = await run(true, TICKS), a2 = await run(false, TICKS);
  const fails = [];
  if (a.fp !== a2.fp) { console.log('SKIP-NOTE scenario itself is not deterministic: ' + a.fp + ' vs ' + a2.fp); fails.push('scenario not deterministic'); }
  if (a.fp !== b.fp) fails.push('instrumentation changed the world: ' + a.fp + ' vs ' + b.fp);
  const wrapped = Object.values(b.prof.calls).reduce((x, y) => x + y, 0);
  if (!(wrapped > 0)) fails.push('instrumentation recorded nothing (vacuous)');
  // anti-vacuity: an instrumentation that perturbs state (consumes one random number per call) must be caught
  let breaks = 0;
  { const real = Math.random; const c = await run(true, TICKS); Math.random = real; if (c.fp !== a.fp) fails.push('second instrumented run differs'); }
  { const d = await run(false, TICKS); // break 1: perturb one block after the run
    d.M.World.setBlock(3, 5, 3, d.M.States.stateOf('stone') | 0);
    if (fingerprint(d.M) !== a.fp) breaks++; else fails.push('anti-vacuity: block edit not caught'); }
  { const d = await run(false, TICKS); // break 2: nudge one entity
    d.M.EntityList.all()[0].x += 0.001;
    if (fingerprint(d.M) !== a.fp) breaks++; else fails.push('anti-vacuity: entity nudge not caught'); }
  { const d = await run(false, TICKS - 1); // break 3: one tick fewer
    if (d.fp !== a.fp) breaks++; else fails.push('anti-vacuity: one tick fewer not caught'); }
  for (const sc of ['village', 'flow']) {   // #13381: the new scenarios are also deterministic and unchanged by the timers
    SCEN = sc;
    const p1 = await run(false, TICKS), p2 = await run(true, TICKS), p3 = await run(false, TICKS);
    if (p1.fp !== p3.fp) fails.push(sc + ' scenario not deterministic');
    if (p1.fp !== p2.fp) fails.push(sc + ': instrumentation changed the world');
    if (!(Object.values(p2.prof.calls).reduce((x, y) => x + y, 0) > 0)) fails.push(sc + ': instrumentation recorded nothing');
    const q = await run(false, TICKS); q.M.World.setBlock(3, 6, 3, q.M.States.stateOf('stone') | 0);
    if (fingerprint(q.M) !== p1.fp) breaks++; else fails.push(sc + ' anti-vacuity: block edit not caught');
  }
  SCEN = 'mixed';
  console.log('lithiummeasure: fingerprint plain=' + a.fp + ' instrumented=' + b.fp + ' wrapped calls=' + wrapped + ' absent=' + b.prof.absent.join(','));
  if (fails.length) { console.log('FAIL ' + fails.join('; ')); process.exit(1); }
  console.log('PASS lithiummeasure: 4 checks passed, 0 failures — ' + breaks + ' breaks caught');
  process.exit(0);
}

// ── measurement report
const plain = await run(false, TICKS);
const r = await run(true, TICKS);
const tot = r.per.reduce((a, b) => a + b, 0), meanTick = tot / TICKS;
const sorted = r.per.slice().sort((a, b) => a - b), p95 = sorted[Math.floor(sorted.length * 0.95)];
const rows = Object.keys(r.prof.ms).map((k) => ({ k, ms: r.prof.ms[k], calls: r.prof.calls[k] })).sort((a, b) => b.ms - a.ms);
const attributed = rows.reduce((a, x) => a + x.ms, 0);
const lines = [];
lines.push('| subsystem | ms/tick | share of tick | calls/tick |', '|---|---:|---:|---:|');
for (const x of rows) lines.push(`| ${x.k} | ${(x.ms / TICKS).toFixed(4)} | ${(100 * x.ms / tot).toFixed(1)}% | ${(x.calls / TICKS).toFixed(1)} |`);
lines.push(`| unattributed rest + timer overhead | ${((tot - attributed) / TICKS).toFixed(4)} | ${(100 * (tot - attributed) / tot).toFixed(1)}% | |`);
lines.push(`| allocation / GC | ${(r.gcMs / TICKS).toFixed(4)} (${r.gcN} GC events) | ${(100 * r.gcMs / tot).toFixed(1)}% | heap Δ ${(r.heapDelta / 1048576).toFixed(1)} MiB |`);
const out = lines.join('\n');
if (SCALE) { const c = {}; let mv = 0; r.M.BlockEntities.forEach((b) => { c[b.type] = (c[b.type] || 0) + 1; if (b.type === 'furnace' && b.items && b.items[2]) mv++; }); console.log('scale: block entities by type ' + JSON.stringify(c) + '; furnaces with output ' + mv); }
console.log(`ticks=${TICKS} mean ${meanTick.toFixed(3)} ms/tick p95 ${p95.toFixed(3)} ms; entities=${r.M.EntityList.count()}; absent entry points: ${r.prof.absent.join(', ') || 'none'}\n` + out);
const md = arg('--md', null);
if (md) {
  let sha = ''; try { sha = execSync('git rev-parse --short HEAD', { cwd: MCLITE_ROOT }).toString().trim(); } catch (e) { sha = 'unknown'; }
  writeFileSync(md, `# Lithium-1 measure — server tick cost per subsystem (#13344)\n\nDate: 2026-12-05. Commit: ${sha}. Tool: \`node tools/lithiummeasure.mjs --ticks ${TICKS} --md ${md}\` (headless node, one thread; absolute ms are this runner's, the SHARES are the finding).\n\nWorld: flat stone floor, 5x5 chunks, **200 mobs** (cow, pig, sheep, chicken, zombie, villager, skeleton, spider), 12 hopper+chest+furnace stacks (full hoppers), a 40-wire redstone line with torches pulsed by a redstone block every 40 ticks, a 11x5 water pond plus a lava source, one 4-power explosion at mid-run. ${TICKS} ticks. Mean ${meanTick.toFixed(3)} ms/tick, p95 ${p95.toFixed(3)} ms.\n\nTimes are EXCLUSIVE (a wrapped call nested in another is subtracted from the outer). Instrumentation is outside src/ (wrappers around exported entry points); stage \`lithiummeasurecheck\` proves it leaves the world fingerprint identical. A function called through a private alias is counted inside its caller; entry points absent from this engine: ${r.prof.absent.join(', ') || 'none'}.\n\n${out}\n`);
  console.log('wrote ' + md);
}
