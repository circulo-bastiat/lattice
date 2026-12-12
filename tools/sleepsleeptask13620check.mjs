#!/usr/bin/env node
// #13620 (AUDIT-B9-R2): SleepTask.shouldRun vs .decomp SleepTask.java —
//  * LAST_WOKEN cooldown is `0 < now-lastWoken < 100` (a wake on THIS tick does not block)
//  * `BlockPos.isWithinDistance(Position, 2.0)` is centre-based (+0.5 on y, NOT the 0.6875 bed offset) and STRICT <
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

const ASSETS = join(MCLITE_ROOT, 'assets');
const VERBOSE = process.argv.includes('--verbose');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const b64 = (f) => readFileSync(join(ASSETS, f)).toString('base64');

let breaks = 0; let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };

const okAv = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); if (c && VERBOSE) console.log('   ✓ ' + m); };
const say = (s) => { if (VERBOSE) console.log(s); };

console.log('sleepcheck — loop/sleep-s104: villager SLEEP + MEETING-POINT behaviour (NS.VB)');

const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js',
  '07d_mining.js', '07e_loot.js', '07h_entities.js', '07y_equip.js', '14b_physics.js', '14c_raycast.js',
  '07i_entitylist.js', '07l_spawn.js', '14d_survival.js', '14f_inventory.js', '14j_combat.js',
  '14l_use.js', '07za_explosion.js', '07m_breed.js', '07q_effects.js', '07zu_poi.js', '07k_goals.js',
  '07zv_villagerbrain.js', '07zq_snowgolem.js', '14_player.js', '14m_sleep.js',
  // loop/vsleep -- section 8's own renderer/bed-occupied/death-release assertions need the
  // real posed-mob pipeline (`ER.emitMobLayer`/`ER.build`, 07j_entityrender.js), the SAME
  // module set `mobboxcheck.mjs` loads it with (`10_gfx.js`/`15h_bemodel.js`), not a stand-in.
  '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json'), monsterTypes: JSON.parse(/monsterTypes:\s*(\[[^\]]*\])/.exec(readFileSync(join(MCLITE_ROOT, 'src', '19_data.gen.js'), 'utf8'))[1]) });
M.Entities.init();
M.Entities.attrs = M.DATA.entities.attrs;
M.Effects.ready = true;
{
  const mm = rdj('models.meta.json');
  M.BEModel.init({ models: b64('models.bin'), modelsBytes: mm.rawBytes });
}
M.EntityRender.init();

const W = M.World, CH = M.CH, R = M.Reg, SR = M.States, Tags = M.Tags;
const Poi = M.Poi, Ai = M.Ai, VB = M.VB, Village = M.Village, EL = M.EntityList, ER = M.EntityRender;

ok(VB, 'NS.VB did not load');
if (!VB) { console.log('\nFAIL sleepcheck — module missing'); process.exit(1); }
ok(ER && ER.ready, 'NS.EntityRender did not load (section 8 needs it)');

W.init(1);
M.Behave.init(W);
if (M.BlockEntities && M.BlockEntities.init) M.BlockEntities.init();
EL.init();
Ai.init();
Village.init();
ok(Ai.ready, 'Ai module reports ready (needed for VB.tick\'s own findPath/stepToward)');

for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) {
  const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c);
}
const STONE = SR.stateOf('stone');
function plate(radius, y) {
  for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) W.setBlock(x, y, z, STONE);
}
function bedHeadState(name) {
  const b = R.id[name], P_ = R.PROP, V = R.PVAL;
  // loop/vbtasks-s106: a freshly placed bed is OCCUPIED=false (BedBlock's default state). The
  // first head state in registry order is occupied=TRUE, which ForgetCompletedPointOfInterestTask
  // now (correctly) reads as "someone else is in this bed" and forgets — so pick the real default.
  for (let s = R.realFirst[b]; s < R.realFirst[b + 1]; s++) if (SR.propValue(s, P_.part) === V.head && SR.propValue(s, P_.occupied) === V['false']) return s;
  return null;
}
const HOME_STATE = bedHeadState('red_bed');
const bellId = R.id['bell'];
const BELL_STATE = R.realFirst[bellId] + R.defaultState[bellId];
const PLAT_Y = 63;
plate(20, PLAT_Y);

function placeBed(x, z) { W.setBlock(x, PLAT_Y + 1, z, HOME_STATE); }
function placeBell(x, z) { W.setBlock(x, PLAT_Y + 1, z, BELL_STATE); }
function reconcile() { for (let i = 0; i < Poi.RESCAN_INTERVAL; i++) Poi.tick(); }
// EL.tick() also runs the villager's own GoalSelector (WaterAvoidingRandomStrollGoal etc.,
// 07k_goals.js) alongside VB.tick's own steering (07zv_villagerbrain.js's own VB.OWED names
// this real interaction: a sleeping villager's movement OUTPUT is cancelled, but the
// selector itself keeps running) -- for a WALK test that needs a deterministic tick budget,
// not a random one, that stroll goal is swapped for an empty selector so VB is the only
// thing steering. This changes nothing about VB.tick itself, only removes a second,
// unrelated source of randomness from these particular assertions.
function spawnStillVillager(x, y, z) {
  const v = EL.spawn('villager', x, y, z);
  v.ai = new Ai.GoalSelector();
  return v;
}

// loop/vbtasks-s106 — FindPointOfInterestTask only runs after its own first nextInt(20) delay and
// then every 20..39 ticks (VB.findPoiTick), so a claim is no longer instant on the first VB.tick:
// tick enough times (at a fixed dayTime, no physics) for the task's own cadence to fire.
function tickN(v, n = 60) { for (let i = 0; i < n; i++) VB.tick(v); }

console.log('sleepsleeptask13620check — SleepTask.shouldRun distance + cooldown');
const REST = 12000;
function trial(dy, lastWokenDelta, dist) {
  EL.clear(); placeBed(2, 2); reconcile();
  const v = spawnStillVillager(2.5, PLAT_Y + 1.5 + dy, 2.5);
  if (dist !== undefined) VB.SLEEP_DISTANCE = dist;
  M.Sky = { dayTime: REST };
  v.vbHome = { x: 2, y: PLAT_Y + 1, z: 2 };
  if (lastWokenDelta !== undefined) v.vbLastWoken = REST - lastWokenDelta;
  VB.tick(v);
  VB.SLEEP_DISTANCE = 2.0;
  const s = v.vbSleeping === true;
  EL.clear(); W.setBlock(2, PLAT_Y + 1, 2, 0); reconcile();
  return s;
}
ok(trial(1.0) === true, 'baseline: 1.0 above the bed centre sleeps');
ok(trial(1.9) === true, 'dy 1.9 from the bed CENTRE (+0.5) is inside 2.0');
ok(trial(2.0) === false, 'dy exactly 2.0 is NOT within distance (strict <)');
ok(trial(2.1) === false, 'dy 2.1 does not sleep (old code measured from +0.6875 and let this in at 1.41)');
ok(trial(1.0, 0) === true, 'LAST_WOKEN == now (delta 0) does not block (vanilla requires delta > 0)');
ok(trial(1.0, 40) === false, 'delta 40 blocks');
ok(trial(1.0, 100) === true, 'delta 100 is past the cooldown');

// anti-vacuity: break the data and watch each assertion flip
if (trial(2.0, undefined, 2.5) === true) breaks++; else ok(false, 'break: wider SLEEP_DISTANCE must make dy 2.0 sleep');
if (trial(2.1, undefined, 2.5) === true) breaks++; else ok(false, 'break: wider SLEEP_DISTANCE must make dy 2.1 sleep');
if (trial(1.0, 40, 2.0) === false) breaks++; else ok(false, 'break: cooldown cannot be vacuous');
{ const wc = VB.WAKE_COOLDOWN; VB.WAKE_COOLDOWN = 0; const s = trial(1.0, 40); VB.WAKE_COOLDOWN = wc;
  if (s === true) breaks++; else ok(false, 'break: zero cooldown must allow sleep at delta 40'); }
console.log(`${pass} ok, ${breaks} breaks caught, ${fails.length} failed`);
if (fails.length) { fails.forEach((f) => console.log('  - ' + f)); process.exit(1); }
console.log(`PASS sleepsleeptask13620check — ${pass} checks, ${breaks} breaks caught`);
process.exit(0);
