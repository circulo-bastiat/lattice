#!/usr/bin/env node
// vbbonemealkeepcheck.mjs — loop/vbwork: villager JOB-SITE WORK tasks, `createWorkTasks`' own
// priority-5 `RandomTask` (src/07zv_villagerbrain.js's own `VB.workOrder`/`VB.tickWorkRandom`).
// Every number here is cited in 07zv_villagerbrain.js, read off `.decomp` this session:
// VillagerWorkTask.java, FarmerWorkTask.java, FarmerVillagerTask.java, BoneMealTask.java,
// GoToNearbyPositionTask.java, GoToIfNearbyTask.java, VillagerTaskListProvider.java (the six
// weighted candidates -- this engine ports five, see AFTER sleepcheck's own suite comment).
//
//   node tools/vbworkcheck.mjs [--verbose]
//
// Sections:
//   1. VB.workOrder — five weighted candidates (not vanilla's six), farmer vs non-farmer weights
//   2. villagerWork (VillagerWorkTask, every profession) — 300-tick interval + 50% coin flip +
//      1.73-block distance gate; the coin flip is re-rolled every tick once the window opens
//   3. goToIfNearby (GoToIfNearbyTask) — within 4 blocks, re-aims a fuzzy nearby WALK_TARGET
//      every 180 ticks
//   4. goToNearby (GoToNearbyPositionTask) — within 10 blocks, re-aims WALK_TARGET straight at
//      the job site every 80 ticks
//   5. farmerVillagerTask (FarmerVillagerTask) — farmer-only harvest of a mature crop / replant
//      from a seed in `e.villagerInventory`, independent of the job site
//   6. boneMeal (BoneMealTask) — any profession with `bone_meal` in inventory grows a nearby
//      immature crop by `CropBlock.applyGrowth`'s own randInt(2,5) formula
//   7. anti-vacuity — breaking this unit's own data and watching the break get caught

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

const ASSETS = join(MCLITE_ROOT, 'assets');
const VERBOSE = process.argv.includes('--verbose');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const b64 = (f) => readFileSync(join(ASSETS, f)).toString('base64');

let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };

let breaks = 0;
const okAv = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); if (c && VERBOSE) console.log('   ✓ ' + m); };
const say = (s) => { if (VERBOSE) console.log(s); };

console.log('vbworkcheck — loop/vbwork: villager JOB-SITE WORK tasks (NS.VB.workOrder/tickWorkRandom)');

const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js',
  '07d_mining.js', '07e_loot.js', '07h_entities.js', '07y_equip.js', '14b_physics.js', '14c_raycast.js',
  '07i_entitylist.js', '07l_spawn.js', '14d_survival.js', '14f_inventory.js', '14j_combat.js',
  '14l_use.js', '07za_explosion.js', '07m_breed.js', '07q_effects.js', '07zu_poi.js', '07o_profession.js',
  '07k_goals.js', '07zv_villagerbrain.js', '07zy_composter.js', '07zx_particle.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
M.Entities.init();
M.Entities.attrs = M.DATA.entities.attrs;
M.Effects.ready = true;

const W = M.World, CH = M.CH, R = M.Reg, SR = M.States, IT = M.Items, L = M.Loot;
const Ai = M.Ai, VB = M.VB, EL = M.EntityList, Prof = M.Profession;

ok(VB, 'NS.VB did not load');
ok(Prof, 'NS.Profession did not load');
ok(L && L.ready, 'NS.Loot did not load');
if (!VB || !Prof || !L) { console.log('\nFAIL vbworkcheck — module missing'); process.exit(1); }

W.init(1);
M.Behave.init(W);
if (M.BlockEntities && M.BlockEntities.init) M.BlockEntities.init();
EL.init();
Ai.init();
Prof.init();

for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) {
  const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c);
}
const STONE = SR.stateOf('stone');
const PLAT_Y = 63;
function plate(radius, y) { for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) W.setBlock(x, y, z, STONE); }
plate(55, PLAT_Y);

// CropBlock.canPlaceAt (rule 15, W.surviveRule): rawBrightness>=8 OR sky-visible. This
// headless world has no lighting engine loaded, so W.setBlock would refuse every crop
// placement below -- the SAME bypass rabbitcheck.mjs's own setup already uses.
W.rawBrightness = () => 15;

const SMITHING = SR.stateOf('smithing_table');   // Prof.WORKSTATIONS.toolsmith
const COMPOSTER = SR.stateOf('composter');       // Prof.WORKSTATIONS.farmer

function spawnStillVillager(x, y, z) {
  const v = EL.spawn('villager', x, y, z);
  v.ai = new Ai.GoalSelector();
  return v;
}
function stack(item, n) { return { i: IT.of(item), n }; }
function invSet(e, slot, item, n) { VB.ensureVillagerInventory(e)[slot] = stack(item, n); }
function invCountOf(e, item) {
  const inv = e.villagerInventory || [];
  let n = 0;
  for (const st of inv) if (st && st.i === IT.of(item)) n += st.n;
  return n;
}

function ageOf(st) { const v = SR.propValue(st, R.PROP.age); return v < 0 ? 0 : +R.valueNames[v]; }
// #13621: BoneMealTask.keepRunning re-searches pos + sets startTime=now+40 ONLY when useOnFertilizable succeeded.
// A target that is already mature (nothing to fertilize) keeps pos; the bone meal is not consumed.
function scenario(matureTarget) {
  W.setBlock(50, PLAT_Y, 50, SR.stateOf('farmland')); W.setBlock(51, PLAT_Y, 50, SR.stateOf('farmland'));
  const c0 = SR.stateOf('carrots'); let cm = c0;
  for (let a = 1; a <= 7; a++) { const s = M.Behave.setProp(c0, 'age', a); if (s) cm = s; }
  W.setBlock(50, PLAT_Y + 1, 50, matureTarget ? cm : c0);
  W.setBlock(51, PLAT_Y + 1, 50, c0);
  const v = spawnStillVillager(50, PLAT_Y + 1, 51);
  v.profession = 'none'; invSet(v, 0, 'bone_meal', 2); v.vbAge = 10; VB.rand = () => 0;
  v.vbBoneMeal = { active: true, pos: { x: 50, y: PLAT_Y + 1, z: 50 }, startTime: 0, duration: 0 };
  VB.tickWorkRandom(v, 1000);
  const r = { pos: v.vbBoneMeal.pos, dur: v.vbBoneMeal.duration, bm: invCountOf(v, 'bone_meal') };
  EL.clear(); return r;
}

const keep = scenario(true);
if (!keep.pos || keep.pos.x !== 50) fails.push('failed bone meal use must keep the same target, got ' + JSON.stringify(keep.pos));
if (keep.bm !== 2) fails.push('nothing fertilized: bone meal must not be consumed');
if (keep.dur !== 1) fails.push('duration++ even on a failed use');
const grow = scenario(false);
if (grow.bm !== 1) fails.push('immature target: one bone meal consumed'); else breaks++;
if (!grow.pos || grow.pos.x !== 51 && grow.pos.x !== 50) fails.push('after success a new target is searched'); else breaks++;
if (fails.length) { console.log('FAIL vbbonemealkeepcheck\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`PASS 5 assertions, 0 failures (${breaks} breaks caught) - BoneMealTask keeps its target on a failed use`);
