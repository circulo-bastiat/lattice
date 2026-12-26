#!/usr/bin/env node
//   node tools/vbjobloss.mjs [--verbose]
// vbjobloss.mjs -- #14729: ForgetCompletedPointOfInterestTask(JOB_SITE) + LoseJobOnSiteLossTask.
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

console.log("vbjobloss — #14729: job-site loss");

const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js',
  '07d_mining.js', '07e_loot.js', '07h_entities.js', '07y_equip.js', '14b_physics.js', '14c_raycast.js',
  '07i_entitylist.js', '07l_spawn.js', '14d_survival.js', '14f_inventory.js', '14j_combat.js',
  '14l_use.js', '07za_explosion.js', '07m_breed.js', '07q_effects.js', '07zu_poi.js', '07o_profession.js',
  '07k_goals.js', '07zv_villagerbrain.js', '07zv2_vbplay.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
M.Entities.init();
M.Entities.attrs = M.DATA.entities.attrs;
M.Effects.ready = true;

const W = M.World, CH = M.CH, R = M.Reg, SR = M.States;
const Poi = M.Poi, Ai = M.Ai, VB = M.VB, EL = M.EntityList, Prof = M.Profession;

ok(VB, 'NS.VB did not load');
ok(Prof, 'NS.Profession did not load');
if (!VB || !Prof) { console.log('\nFAIL vbactivitycheck — module missing'); process.exit(1); }

W.init(1);
M.Behave.init(W);
M.Explosion.init();
if (M.BlockEntities && M.BlockEntities.init) M.BlockEntities.init();
EL.init();
Ai.init();
Prof.init();
ok(Ai.ready, 'Ai module reports ready');
ok(Prof.ready, 'Profession module reports ready');

for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) {
  const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c);
}
const STONE = SR.stateOf('stone');
const PLAT_Y = 63;
function plate(radius, y) { for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) W.setBlock(x, y, z, STONE); }
plate(24, PLAT_Y);

const SMITHING = SR.stateOf('smithing_table');   // Prof.WORKSTATIONS.toolsmith
function placeWorkstation(x, z) { W.setBlock(x, PLAT_Y + 1, z, SMITHING); }

function spawnStillVillager(x, y, z) {
  const v = EL.spawn('villager', x, y, z);
  v.ai = new Ai.GoalSelector();   // deterministic tick budget, see sleepcheck's own precedent
  return v;
}
function tickN(v, n = 60) { for (let i = 0; i < n; i++) VB.tick(v); }

const LECTERN = SR.stateOf('lectern');

function hire(tradeXp) {
  EL.clear();
  for (let x = -24; x <= 24; x++) W.setBlock(x, PLAT_Y + 1, 0, 0);
  W.setBlock(1, PLAT_Y + 1, 0, LECTERN);
  Poi.rescanNow(); Prof.init();
  M.Sky = { dayTime: 6000 };
  const v = spawnStillVillager(0.5, PLAT_Y + 1, 0.5); v.profession = 'none';
  for (let t = 0; t < 400 && !v.workstation; t++) VB.tick(v);
  ok(v.profession === 'librarian', `setup: hired as librarian, got ${v.profession}`);
  v.tradeXp = tradeXp;
  return v;
}
const bySet = () => W.setBlock(1, PLAT_Y + 1, 0, 0);
const byBlast = () => {
  M.Explosion.explode(null, 1.5, PLAT_Y + 2.2, 0.5, 4, true);
  ok(W.getBlock(1, PLAT_Y + 1, 0) === 0, 'setup: the explosion removed the lectern');
  plate(24, PLAT_Y);
};
const lost = (v) => v.profession === 'none' && !v.workstation;
for (const [how, remove] of [['setBlock', bySet], ['explosion', byBlast]]) {
  const v = hire(0); v.tradeOffers = []; remove(); tickN(v, 5);
  ok(lost(v), `${how}: novice loses the job, got ${v.profession} ${JSON.stringify(v.workstation)}`);
  ok(v.tradeOffers === null, `${how}: offers reset`);
}
{
  const v = hire(10); bySet(); tickN(v, 5);
  ok(v.profession === 'librarian' && !v.workstation, `traded: keeps profession, forgets site, got ${v.profession} ${JSON.stringify(v.workstation)}`);
  W.setBlock(3, PLAT_Y + 1, 0, SMITHING); tickN(v, 400);
  ok(!v.workstation && !v.vbPotentialJob, 'traded: does not claim another profession\'s block');
  W.setBlock(-3, PLAT_Y + 1, 0, LECTERN); for (let t = 0; t < 1200; t++) { VB.tick(v); EL.tick(); }
  ok(v.profession === 'librarian' && v.workstation && v.workstation.x === -3, `traded: reclaims a lectern, got ${JSON.stringify(v.workstation)}`);
}
for (const task of ['forgetCompletedJobSiteTick', 'loseJobOnSiteLossTick']) {
  const orig = VB[task]; VB[task] = () => {};
  const v = hire(0); bySet(); tickN(v, 5);
  VB[task] = orig;
  okAv(!lost(v), `without ${task} the job survives the removal`);
}

if (fails.length) { console.log('\nFAIL vbjobloss'); for (const f of fails) console.log('  ✗ ' + f); process.exit(1); }
console.log(`\nvbjobloss: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
