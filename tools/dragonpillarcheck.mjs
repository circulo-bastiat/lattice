#!/usr/bin/env node
// dragonpillarcheck.mjs -- #14888: EnderDragonSpawnState through the live fight (W.newEndFight, no hooks supplied).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
const ASSETS = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
let pass = 0, breaks = 0; const fails = [];
function run(mut) {
  const M = loadEngine({ extra: ['02g_items.js', '02f_tags.js', '07_world.js', '07b_behaviour.js', '07h_entities.js', '07y_equip.js',
    '07i_entitylist.js', '14b_physics.js', '14d_survival.js', '14f_inventory.js', '14i_hand.js', '07q_effects.js',
    '14j_combat.js', '07k_goals.js', '04za_end.js', '07zzl_enderdragon.js', '07zzn_endcrystal.js', '07za_explosion.js'] });
  M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8')) });
  M.Entities.init(); M.EntityList.init(); M.Combat.init(); M.EnderDragon.init(); M.Explosion.init();
  M.World.init(1); M.EntityList.list.length = 0;
  // a sparse live world and a terrain source E.init can take without the biome tables
  const blocks = new Map(), sounds = [];
  M.World.getBlock = (x, y, z) => blocks.get(x + ',' + y + ',' + z) || 0;
  M.World.setBlock = (x, y, z, id) => blocks.set(x + ',' + y + ',' + z, id);
  M.BiomeDims = M.BiomeDims || {}; M.BiomeDims.endSource = () => ({});
  M.Sound = { play: (n, o) => sounds.push({ n, o }) };
  M.World.dimension = 'the_end'; M.Dim.cur = 'the_end';
  const fight = M.World.newEndFight();
  M.EnderDragon.activeFight = fight;
  if (mut) mut(M, fight);
  const crystals = () => M.EntityList.list.filter(e => e.type === 'end_crystal' && !e.removed);
  const name = (x, y, z) => M.Reg.names[M.States.block[M.World.getBlock(x, y, z)]];
  const row = fight.crystals[0];
  // the player broke pillar 0's top and its crystal
  for (const c of crystals()) if (Math.abs(c.x - row.x - 0.5) < 1 && Math.abs(c.z - row.z - 0.5) < 1) M.EntityList.remove(c);
  const broken = { block: name(row.x, row.height - 1, row.z), crystals: crystals().length };
  fight.dragonKilled = true; fight.previouslyKilled = true;
  const o = fight.exitPortalLocation;
  const cer = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(d => M.EntityList.spawn('end_crystal', o.x + d[0] + 0.5, o.y + 1, o.z + d[1] + 0.5, {}));
  const started = fight.respawnDragon();
  let beamTop = null, invuln = null, events = 0;
  for (let i = 0; i < 700 && fight.dragonSpawnStateIndex >= 0; i++) {
    fight.tick();
    if (fight.dragonSpawnStateIndex === 2 && !beamTop && cer[0].beamTarget && cer[0].beamTarget.y === row.height + 1) beamTop = cer[0].beamTarget;
    if (invuln === null && fight.dragonSpawnStateIndex === 3) invuln = crystals().filter(c => c.invulnerable).length;
  }
  events = sounds.filter(s => s.n === 'entity.ender_dragon.growl' && s.o.volume === 64 && s.o.y === 128.5).length;
  const here = crystals().filter(c => Math.abs(c.x - row.x - 0.5) < 1 && Math.abs(c.z - row.z - 0.5) < 1);
  return {
    'ritual started': started,
    'pillar top was missing before': broken.block !== 'obsidian' && broken.crystals === 9,
    'obsidian back under the top': name(row.x, row.height - 1, row.z) === 'obsidian' && name(row.x + 1, row.height - 1, row.z) === 'obsidian',
    'bedrock back on top': name(row.x, row.height, row.z) === 'bedrock',
    'guard cages rebuilt': fight.crystals.filter(r => r.guarded).every(r => name(r.x + 2, r.height + 1, r.z) === 'iron_bars'),
    'crystal back on pillar 0': here.length === 1,
    'ten crystals, ceremony ones discarded': crystals().length === 10 && cer.every(c => c.removed),
    'invulnerable during the ritual': invuln === 10,
    'vulnerable and no beam after': crystals().every(c => !c.invulnerable && !c.beamTarget),
    'ceremony beams pointed at the spike': !!beamTop,
    'world event 3001 at (0,128,0): 9 summoning pillars + 24 summoning dragon': events === 9 + 24,
    'dragon alive again': fight.dragonKilled === false && !!fight.dragon,
  };
}
console.log('dragonpillarcheck -- #14888 respawn ritual rebuilds pillars and plays 3001');
for (const [k, v] of Object.entries(run())) v ? pass++ : fails.push(k);
function brk(what, mut, key) {
  if (run(mut)[key] === false) { breaks++; console.log('   ✓ caught: ' + what); } else fails.push('anti-vacuity: ' + what);
}
brk('spike collapse hook removed', (M, f) => { f.opts.onSpikeCollapse = () => {}; }, 'crystal back on pillar 0');
brk('spike rebuild removed', (M, f) => { f.rebuildSpike = () => {}; }, 'obsidian back under the top');
brk('world event removed', (M, f) => { f.opts.onWorldEvent = () => {}; }, 'world event 3001 at (0,128,0): 9 summoning pillars + 24 summoning dragon');
brk('reset removed', (M, f) => { f.resetEndCrystals = () => {}; }, 'vulnerable and no beam after');
brk('discard removed', (M, f) => { f.opts.discardCrystal = () => {}; }, 'ten crystals, ceremony ones discarded');
for (const f of fails) console.log('  FAIL ' + f);
console.log('assertions passed ......... ' + pass + '\nfailures ......... ' + fails.length);
console.log(breaks + ' breaks caught');
process.exit(fails.length ? 1 : 0);
