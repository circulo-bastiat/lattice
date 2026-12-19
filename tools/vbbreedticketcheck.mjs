

// vbbreedticketcheck -- #13625: VillagerBreedTask.getReachableHome reserves the HOME POI ticket (PointOfInterestStorage.getPosition, java:115-123); released when no child.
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

console.log('vbbreedcheck — loop/vbbreed: VillagerBreedTask (NS.VBBreed) + createPlayTasks’ own RandomTask (VB.playFallbackTick)');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seqRand(values) {
  let i = 0;
  return () => (i < values.length ? values[i++] : 0.999);
}

const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js',
  '07d_mining.js', '07e_loot.js', '07h_entities.js', '07y_equip.js', '14b_physics.js', '14c_raycast.js',
  '07i_entitylist.js', '07l_spawn.js', '14d_survival.js', '14f_inventory.js', '14j_combat.js',
  '14l_use.js', '07za_explosion.js', '07m_breed.js', '07q_effects.js', '07zu_poi.js', '07o_profession.js',
  '07k_goals.js', '07zv_villagerbrain.js', '07zv2_vbplay.js', '07zv4_vbidle.js', '07zv5_vbbreed.js',
  '07zx_particle.js', '07zt_wtrader.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
M.Entities.init();
M.Entities.attrs = M.DATA.entities.attrs;
M.Effects.ready = true;
M.Breed.init();

const W = M.World, CH = M.CH, R = M.Reg, SR = M.States;
const Poi = M.Poi, Ai = M.Ai, VB = M.VB, VBB = M.VBBreed, EL = M.EntityList, Prof = M.Profession;
const Px = M.Particle, Br = M.Breed;

ok(VB, 'NS.VB did not load');
ok(VBB && typeof VBB.tick === 'function', 'NS.VBBreed did not load (src/07zv5_vbbreed.js)');
ok(VB && typeof VB.playFallbackTick === 'function' && Array.isArray(VB.PLAY_FALLBACK), 'VB.PLAY_FALLBACK/VB.playFallbackTick did not load (src/07zv2_vbplay.js)');
if (!VB || !VBB || typeof VB.playFallbackTick !== 'function') { console.log('\nFAIL vbbreedcheck — module missing'); process.exit(1); }

W.init(1);
M.Behave.init(W);
if (M.BlockEntities && M.BlockEntities.init) M.BlockEntities.init();
EL.init();
Ai.init();
Prof.init();
Px.init();
ok(Ai.ready, 'Ai module reports ready');

for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) {
  const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c);
}
const STONE = SR.stateOf('stone');
const PLAT_Y = 63;
function plate(radius, y, cx, cz) {
  for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) W.setBlock(cx + x, y, cz + z, STONE);
}
plate(40, PLAT_Y, 0, 0);

function bedHeadState(name) {
  const bId = R.id[name], P_ = R.PROP, V = R.PVAL;
  for (let s = R.realFirst[bId]; s < R.realFirst[bId + 1]; s++) {
    if (SR.propValue(s, P_.part) === V.head && SR.propValue(s, P_.occupied) === V['false']) return s;
  }
  return null;
}
const BED_STATE = bedHeadState('red_bed');
function reconcile() { for (let i = 0; i < Poi.RESCAN_INTERVAL; i++) Poi.tick(); }

function spawnVillager(x, y, z) {
  const v = EL.spawn('villager', x, y, z);
  v.ai = new Ai.GoalSelector();
  return v;
}
function giveBread(e, count) {
  const inv = VB.ensureVillagerInventory(e);
  const idx = M.Items.of('bread');
  inv[0] = { i: idx, n: count };
}
function breadCount(e) {
  const inv = e.villagerInventory;
  const idx = M.Items.of('bread');
  let n = 0;
  for (const st of inv) if (st && st.i === idx) n += st.n;
  return n;
}

function scenario(label) {
  W.setBlock(4, PLAT_Y + 1, 4, BED_STATE);
  reconcile();
  const pos = { x: 4, y: PLAT_Y + 1, z: 4 };
  const before = Poi.get(pos).ticket;
  const a = spawnVillager(0, PLAT_Y + 1, 0), b = spawnVillager(1, PLAT_Y + 1, 0);
  giveBread(a, 3); giveBread(b, 3);
  a.vbBreedTarget = b; b.vbBreedTarget = a;
  VB.rand = seqRand([0, 0.999, 0.1]);
  VBB.tick(a, 0, 1); VBB.tick(a, 0, 276);
  const after = Poi.get(pos).ticket;
  EL.clear();
  W.setBlock(4, PLAT_Y + 1, 4, 0); reconcile();
  return { before, after };
}
const r = scenario('real');
ok(r.before === 0, 'bed starts with 0 tickets');
ok(r.after === 1, `successful breeding reserves the home ticket (got ${r.after})`);
const saved = Poi.reserveTicket;
Poi.reserveTicket = () => true;
const m = scenario('mutant');
okAv(m.after !== 1, 'mutant (reserveTicket no-op) is caught');
Poi.reserveTicket = saved;

console.log(`\n${pass} ok, ${breaks} breaks caught, ${fails.length} failed`);
if (fails.length) { fails.forEach((x) => console.log('  - ' + x)); console.log('FAIL vbbreedticketcheck'); process.exit(1); }
console.log(`PASS vbbreedticketcheck — ${breaks} breaks caught`);
