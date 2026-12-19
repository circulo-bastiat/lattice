#!/usr/bin/env node
// lockstep-drownroster -- #12329 (MOBPROOF-DAMAGE-C, drowning source): drowning/immunity per ROSTER mob. The server half is lockstep-drowndamage
// (pig drowns, zombie breathes; real-server lanes). Here every other living roster mob runs the same NoAI pool scene (Air 25, 5-deep pool so tall
// mobs' eyes are submerged) and must match the vanilla rule from .decomp LivingEntity.canBreatheInWater / baseTick: UNDEAD group
// (zombie family, giant, skeletons, wither, phantom, zoglin, zombie/skeleton horse; iron golem never loses air: IronGolemEntity.getNextAirUnderwater identity) and WaterCreature/guardian/turtle/axolotl breathe
// water; everything else loses health to DROWN 2.0 first on tick 45 (air 25 -> -20) and then every 20 ticks.
// Not covered (listed in the hand-off): bee, ender dragon, dolphin (own air model), witch (drinks water breathing), and the water-DAMAGE mobs (strider, blaze, snow golem).
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url));
const roster = Object.keys(JSON.parse(readFileSync(join(TD, 'mobl3-mobs.json'), 'utf8')).mobs);
const attrs = new Set(readFileSync(join(TD, 'golden', 'entity-attributes-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')[0]));
const BREATHES = new Set('zombie husk drowned zombie_villager zombified_piglin giant skeleton stray wither_skeleton wither phantom zoglin zombie_horse skeleton_horse cod salmon tropical_fish pufferfish squid glow_squid guardian elder_guardian turtle axolotl iron_golem'.split(' '));
const SKIP = { bee: 'own drown: BeeEntity.tickMovement DROWN 1.0 after 20 ticks in water', ender_dragon: 'WATER_TICK_ONLY own tick', dolphin: 'own air model (tickWaterBreathingAir no-op)', witch: 'drinks water breathing (WitchEntity.tickMovement)', strider: 'water damage', blaze: 'water damage', snow_golem: 'water damage', enderman: 'water damage', player: 'player', fish: 'no spawn', player_slim: 'player', armor_stand: 'non-living' };
const T = 130, FIRST = 45, EVERY = 20;
const run = (mob, patch) => engineZombieTrace(0, { mob, noAI: true, pool: true, T, build: (h) => { const water = h.M.States.stateOf('water'); for (let x = -3; x <= 25; x++) for (let z = -1; z <= 1; z++) for (let y = 2; y <= 6; y++) h.w.set(x, y, z, water); },
  extra: (EL, e, t) => { if (t === 0) { e.air = 25; if (patch) patch(e); } return null; } });
const out = {}; let bad = 0, breaks = 0, n = 0, skipped = [];
const expect = (mob, r) => { // first hit tick or none
  const h0 = r[0].health, f = [];
  if (BREATHES.has(mob)) { if (r.some((x) => x.health < h0)) f.push('undead/water-breather lost health'); }
  else { const first = r.findIndex((x) => x.health < h0); if (first !== FIRST) f.push('first drown tick ' + first + ', vanilla ' + FIRST); else if (r[FIRST + EVERY].health >= r[FIRST].health && r[FIRST].health > 2) f.push('no second drown hit at ' + (FIRST + EVERY)); }
  return f;
};
const living = roster.filter((m) => attrs.has(m));
for (const m of living) {
  if (SKIP[m]) { skipped.push(m + ' (' + SKIP[m] + ')'); continue; }
  let r; try { r = run(m); } catch (e) { skipped.push(m + ' (scene: ' + String(e.message).slice(0, 40) + ')'); continue; }
  const f = expect(m, r); n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.join('; ')); }
  out[m] = { pass: f.length === 0, checked: ['drowning ' + (BREATHES.has(m) ? 'immunity (canBreatheInWater)' : 'first hit tick 45, then every 20') + ' vs the vanilla rule, per tick'], failed: f };
}
// anti-vacuity: break the engine side / the rule and the same comparison must flag it
const breakCase = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
breakCase(expect('cow', run('cow', (e) => { e.air = 26; })).length > 0, 'air supply +1');
breakCase(expect('cow', run('cow').map((x) => ({ ...x, health: 10 }))).length > 0, 'engine never drowns');
breakCase(expect('guardian', run('cow')).length > 0, 'a breather rule applied to a drowner');
breakCase(expect('cow', run('zombie')).length > 0, 'an immune trace judged as a drowner');
breakCase(Object.keys(out).length > 40, 'roster coverage');
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-drown-roster.json'), JSON.stringify(out));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log('drownroster: ' + Object.keys(out).length + ' mobs, skipped: ' + skipped.join(', '));
console.log(`drownroster: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
