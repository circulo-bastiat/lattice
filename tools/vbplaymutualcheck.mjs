// vbplaymutualcheck.mjs — #13622: PlayWithVillagerBabiesTask mutual case = setGroundTarget, WALK_TARGET gate.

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

console.log('vbplaycheck — loop/vbplay: baby villager PLAY activity (NS.VB.tickPlay, VB.SCHEDULE_BABY)');

const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js',
  '07d_mining.js', '07e_loot.js', '07h_entities.js', '07y_equip.js', '14b_physics.js', '14c_raycast.js',
  '07i_entitylist.js', '07l_spawn.js', '14d_survival.js', '14f_inventory.js', '14j_combat.js',
  '14l_use.js', '07za_explosion.js', '07m_breed.js', '07q_effects.js', '07zu_poi.js', '07o_profession.js',
  '07k_goals.js', '07zv_villagerbrain.js', '07zv2_vbplay.js', '14_player.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
M.Entities.init();
M.Entities.attrs = M.DATA.entities.attrs;
M.Effects.ready = true;

const W = M.World, CH = M.CH, R = M.Reg, SR = M.States;
const Poi = M.Poi, Ai = M.Ai, VB = M.VB, EL = M.EntityList, Prof = M.Profession;

ok(VB, 'NS.VB did not load');
ok(!!(VB && VB.tickPlay), '07zv2_vbplay.js did not attach VB.tickPlay onto the shared NS.VB namespace');
if (!VB || !VB.tickPlay) { console.log('\nFAIL vbplaycheck — module missing'); process.exit(1); }

W.init(1);
M.Behave.init(W);
if (M.BlockEntities && M.BlockEntities.init) M.BlockEntities.init();
EL.init();
Ai.init();
Prof.init();
ok(Ai.ready, 'Ai module reports ready');

for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) {
  const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c);
}
const STONE = SR.stateOf('stone');
const PLAT_Y = 63;
function plate(radius, y) { for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) W.setBlock(x, y, z, STONE); }
plate(28, PLAT_Y);
function baby(x, z) { const v = EL.spawn('villager', x, PLAT_Y + 1, z); v.ai = new Ai.GoalSelector(); v.isBaby = true; return v; }
function run(mutual, occDist) {
  EL.clear();
  const a = baby(0, 0), b = baby(5, 0);
  if (mutual) b.vbPlayTarget = a;
  const savedD = VB.occupiedSectionDistance, savedR = VB.rand;
  VB.occupiedSectionDistance = () => occDist; let n = 0; VB.rand = () => (n++ === 0 ? 0 : 0.5);   // shouldRun's nextInt(10)==0, then the box centred
  VB.tickPlay(a, 1);
  VB.occupiedSectionDistance = savedD; VB.rand = savedR;
  return a;
}
// PlayWithVillagerBabiesTask.method_19584: a baby whose interaction target is us -> setGroundTarget
// (FuzzyTargeting 20/8, isNearOccupiedPointOfInterest, WalkTarget(pos,0.6F,0)); NO play target, NO chase.
let a = run(true, 0);
ok(!a.vbPlayTarget, 'mutual: no play target is remembered (setGroundTarget does not set INTERACTION_TARGET)');
ok(a.vbWalkTarget && a.vbWalkTarget.range === 0, 'mutual: walk target is a ground point with completion range 0');
ok(a.vbWalkTarget && Math.abs(a.vbWalkTarget.x) <= 20 && Math.abs(a.vbWalkTarget.y - (PLAT_Y + 1)) <= 8 + 8, 'mutual: ground point within fuzzy 20/8 of the villager');
// break 1: no occupied POI nearby -> all 10 tries rejected, nothing remembered
a = run(true, 7); breaks++;
ok(!a.vbWalkTarget && !a.vbPlayTarget, 'anti-vacuity: with no occupied POI near, setGroundTarget remembers nothing');
// break 2: not mutual -> the chase branch (setPlayTarget, range 1)
a = run(false, 0); breaks++;
ok(!!a.vbPlayTarget && a.vbWalkTarget && a.vbWalkTarget.range === 1, 'anti-vacuity: non-mutual baby is chased (setPlayTarget, range 1)');
// WALK_TARGET must be absent for shouldRun
{ EL.clear(); const c = baby(0, 0); baby(5, 0); c.vbWalkTarget = { x: 3, y: PLAT_Y + 1, z: 3, range: 0 };
  const sr = VB.rand; VB.rand = () => 0; VB.tickPlay(c, 1); VB.rand = sr; breaks++;
  ok(!c.vbPlayTarget && c.vbWalkTarget.x === 3, 'anti-vacuity: an existing WALK_TARGET blocks PlayWithVillagerBabiesTask.shouldRun'); }

console.log(` assertions passed .. ${pass}`); console.log(` failures ........... ${fails.length}`);
console.log(`\n${pass} ok, ${breaks} anti-vacuity breaks caught, ${fails.length} failed`);
if (fails.length) { fails.forEach((m) => console.log('  - ' + m)); console.log('\nFAIL vbplaymutualcheck'); process.exit(1); }
console.log('\nPASS vbplaymutualcheck');