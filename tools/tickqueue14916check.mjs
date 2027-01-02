#!/usr/bin/env node
// #14916: ServerWorld has separate block and fluid tick schedulers: a waterlogged block gets both ticks
// (LightningRodBlock / BigDripleafBlock / SculkSensorBlock.scheduledTick), and the chunk saves fluid_ticks.
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const A = (f) => join(MCLITE_ROOT, 'assets', f);
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '07b_behaviour.js', '07c_blockentity.js',
  '14b_physics.js', '07f_redstone.js', '07h_entities.js', '07i_entitylist.js', '07zv_dripleaf.js', '07zzc_lightning.js', '07zzu_sculk.js', '02n_nbt.js', '16bt_ticks.js', '16b_save.js'];
const breakers = [
  ['one shared tick queue', '07b_behaviour.js', 'return scheduleIn(fluidQ, x, y, z, delay, 0);', 'return scheduleIn(blockQ, x, y, z, delay, 0);'],
  ['waterlogged block tick skipped', '07b_behaviour.js', 'if (st === 0 || isFluid[S.block[st]]) return;', 'if (st === 0 || isFluid[S.block[st]] || wlSource(st)) return;'],
  ['no fluid run', '07b_behaviour.js', ' + runQueue(fluidQ, B.fluidScheduledTick);', ';'],
  ['fluid ticks saved as block ticks', '16b_save.js', 'return !!e.fluid === !!fluid;', 'return !fluid;'],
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
  M.World = w;
  const home = M.Dim.cur;
  const S = M.States, B = M.Behave;
  // one engine per scene (loading it is the slow part): each world() empties the cells and picks the dimension
  return (dim) => { cells.clear(); B.clearSchedule(); M.Dim.cur = dim || home; return { M, S, B, w, st: (n) => S.stateOf(n), name: (x, y, z) => { const s = w.get(x, y, z); return s ? M.Reg.names[S.block[s]] : 'air'; } }; };
}
function scene(patch) {
  const fails = []; let pass = 0;
  const ok = (c, m) => { if (c) pass++; else fails.push(m); };
  const world = engine(patch);
  const wet = (t, name) => { for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) t.w.set(x, -1, z, t.st('stone')); const s = t.B.setProp(t.st(name), 'waterlogged', true); t.w.set(0, 0, 0, s); };
  const run = (t, n) => { for (let i = 0; i < n; i++) t.B.tick(); };
  const prop = (t, p) => t.B.propName(t.w.get(0, 0, 0), p);
  const spread = (t, tag) => ok(t.name(1, 0, 0) === 'water', tag + ': its water still spreads');

  let t = world(); wet(t, 'lightning_rod');
  ok(t.M.Lightning.setRodPowered(0, 0, 0) && prop(t, 'powered') === 'true', 'rod: struck');
  // the Anvil lists: the rod's block tick and its water's fluid tick are saved apart
  const ids = (f) => t.M.Save.chunkTicksNbt(0, 0, f).value.filter((c) => t.M.Nbt.intValue(t.M.Nbt.get(c, 'x')) === 0 && t.M.Nbt.intValue(t.M.Nbt.get(c, 'z')) === 0).map((c) => t.M.Nbt.get(c, 'i').value).join();
  ok(ids(false) === 'minecraft:lightning_rod', 'block_ticks: ' + ids(false));
  ok(ids(true) === 'minecraft:water', 'fluid_ticks: ' + ids(true));
  run(t, 7); ok(prop(t, 'powered') === 'true', 'rod: still powered at tick 7'); spread(t, 'rod');
  run(t, 1); ok(prop(t, 'powered') === 'false', 'rod: unpowered at tick 8');

  t = world(); wet(t, 'big_dripleaf');
  ok(t.M.Dripleaf.changeTilt(0, 0, 0, 'unstable', null) && prop(t, 'tilt') === 'unstable', 'dripleaf: tilted'); t.B.changed(0, 0, 0);
  run(t, 10); ok(prop(t, 'tilt') === 'partial', 'dripleaf: partial after 10 ticks, got ' + prop(t, 'tilt')); spread(t, 'dripleaf');

  t = world(); wet(t, 'sculk_sensor');
  t.M.Sculk.setActive(0, 0, 0, 5); t.B.changed(0, 0, 0);
  run(t, t.M.Sculk.ACTIVE_TICKS); ok(prop(t, 'sculk_sensor_phase') === 'cooldown', 'sensor: cooldown, got ' + prop(t, 'sculk_sensor_phase'));
  run(t, t.M.Sculk.COOLDOWN_TICKS); ok(prop(t, 'sculk_sensor_phase') === 'inactive', 'sensor: inactive, got ' + prop(t, 'sculk_sensor_phase')); spread(t, 'sensor');
  return { pass, fails };
}

const base = scene(undefined);
let breaks = 0; const bad = [];
for (const [name, file, from, to] of breakers) {
  let hit = false;
  const r = scene((f, src) => { if (f === file) { if (src.includes(from)) hit = true; return src.replace(from, to); } return src; });
  if (!hit) bad.push('anti-vacuity: pattern not found: ' + name);
  else if (r.fails.length) breaks++; else bad.push('anti-vacuity: not caught: ' + name);
}
for (const f of [...base.fails, ...bad]) console.log('  ✗ ' + f);
console.log(`tickqueue14916check: ${base.pass} assertions, ${base.fails.length} failures, ${breaks} breaks caught`);
process.exit(base.fails.length || bad.length ? 1 : 0);
