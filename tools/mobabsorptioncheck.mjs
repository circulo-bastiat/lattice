#!/usr/bin/env node
// mobabsorptioncheck.mjs — #12824. Cb.hurt spends a mob's Absorption before health and credits a player attacker
// with damage_dealt_absorbed (round(absorbed*10)); player-victim path unchanged. Breaks its own call site.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine } from './loadsrc.mjs';
import { ROOT } from './paths.mjs';
const A = join(ROOT, 'assets');
const b64 = (f) => readFileSync(join(A, f)).toString('base64');
const rdj = (f) => JSON.parse(readFileSync(join(A, f), 'utf8'));
const EXTRA = ['02f_tags.js', '02g_items.js', '02l_advancements.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js',
  '07d_mining.js', '07e_loot.js', '07h_entities.js', '07y_equip.js', '14b_physics.js', '14c_raycast.js', '07i_entitylist.js',
  '07k_goals.js', '07l_spawn.js', '14d_survival.js', '14f_inventory.js', '14j_combat.js', '14l_use.js', '07za_explosion.js',
  '07m_breed.js', '07t_fly.js', '07q_effects.js', '07zx_particle.js', '07zu_poi.js', '07zzm_wither.js', '07zzc_lightning.js', '07zzo_stats.js'];
const fails = []; let asserted = 0;
const ok = (c, m) => { asserted++; if (!c) fails.push(m); };

function run(patch) {
  const f = [], no = (c, m) => { asserted++; if (!c) f.push(m); };
  const MCL = loadEngine({ extra: EXTRA, dom: false, patch });
  MCL.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  MCL.DATA = Object.assign({}, MCL.DATA, { entities: rdj('entities.json') });
  MCL.Entities.init(); MCL.Entities.attrs = MCL.DATA.entities.attrs;
  MCL.World.init(1); MCL.Behave.init(MCL.World);
  if (MCL.BlockEntities && MCL.BlockEntities.init) MCL.BlockEntities.init();
  MCL.EntityList.init(); MCL.Ai.init(); if (MCL.Spawn && MCL.Spawn.init) MCL.Spawn.init();
  MCL.Breed.init(); MCL.Combat.init && MCL.Combat.init();
  for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) {
    const c = MCL.World.makeChunk(cx, cz); c.state = MCL.CH.GENERATED; MCL.World.chunks.set(MCL.World.key(cx, cz), c);
  }
  const P = MCL.Player = { x: 0.5, y: 70, z: 0.5, type: 'player', health: 20, maxHealth: 20 };
  const St = MCL.Stats; if (St.init) St.init();
  const stat = () => (St.getCustom('damage_dealt_absorbed')) | 0;
  const z = MCL.EntityList.spawn('zombie', 3.5, 70, 3.5);
  z.health = 20; z.maxHealth = 20; MCL.Effects.setAbsorption(z, 4);
  const before = stat();
  MCL.Combat.hurt(z, 6, undefined, true, { bypassArmor: true });
  no(z.absorption === 0, 'absorption left ' + z.absorption);
  no(Math.abs(z.health - 18) < 1e-6, 'health ' + z.health);
  no(stat() - before === 40, 'stat delta ' + (stat() - before));
  // non-player attacker: absorbed but not credited
  const z2 = MCL.EntityList.spawn('zombie', 5.5, 70, 5.5);
  z2.health = 20; z2.maxHealth = 20; MCL.Effects.setAbsorption(z2, 4);
  const b2 = stat(); MCL.Combat.hurt(z2, 6, undefined, false, { bypassArmor: true });
  no(z2.absorption === 0 && stat() === b2, 'mob attacker credited stat');
  // player victim path unchanged
  P.absorption = 4; const bp = 0;
  MCL.Survival.hurt(P, 'generic', 6);
  no(P.absorption === 0, 'player absorption ' + P.absorption);
  no(Math.abs(P.health - 18) < 1e-6, 'player health ' + P.health);
  return f;
}
const base = run();
base.forEach((m) => fails.push(m));
const brk = (file, a, b) => (f, s) => { if (f !== file) return s; if (!s.includes(a)) throw new Error('anchor gone: ' + a); return s.replace(a, b); };
const mutants = [
  ['no absorption step', brk('14j_combat.js', 'if (e.absorption > 0 && dealt > 0) {', 'if (false) {')],
  ['no stat credit', brk('14j_combat.js', "onDamage('damage_dealt_absorbed', absorbedMob)", "onDamage('damage_dealt_absorbed_x', absorbedMob)")],
  ['credits any attacker', brk('14j_combat.js', "Cb.attackerOf(e, byPlayer, src) === NS.Player) NS.Stats.onDamage('damage_dealt_absorbed'", "true) NS.Stats.onDamage('damage_dealt_absorbed'")],
];
let caught = 0;
for (const [name, patch] of mutants) {
  let bad; try { bad = run(patch); } catch (e) { bad = [e.message]; }
  if (bad.length) { caught++; console.log('   ✓ broken (' + name + ') → ' + bad[0]); } else fails.push('mutant NOT caught: ' + name);
}
if (fails.length) { console.log('mobabsorptioncheck: FAIL'); fails.forEach((m) => console.log('   x ' + m)); process.exit(1); }
console.log(`assertions passed ..... ${asserted}`);
console.log(`mobabsorptioncheck: OK — ${caught} breaks caught`);
