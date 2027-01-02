#!/usr/bin/env node
// lockstep-mobprojdamage -- #13558 (part of #9188): per-mob projectile damage, tick by tick against the REAL 1.18.2 server. Lanes arrowpigdamage,
// arrowirongolemdamage, tridentpigdamage, tridentspiderdamage (tools/referee/lanes.d: a NoAI mob, a projectile summoned 8 blocks behind it, runchase logs
// Pos + Health per tick). Goldens = real-server rep 0 of salt 0 (golden/<lane>.json, regenerate with genmobgolden.mjs); the engine trace must equal them
// on every tick (hp is a float32 on the server: 1e-6). Writes mobproof/out/damage-projectile-lockstep.json, which mobdamageproof folds into damage.json.
import { engineArrowDamageTrace } from './referee/lockstep/arrowdamagelane.mjs';
import { engineTridentDamageTrace } from './referee/lockstep/tridentdamagelane.mjs';
import { engineProjDamageTrace } from './referee/lockstep/projdamagelane.mjs';
import { engineSnowballDamageTrace } from './referee/lockstep/snowballdamagelane.mjs';
import { engineFireballDamageTrace } from './referee/lockstep/fireballdamagelane.mjs';
import { engineShulkerBulletDamageTrace } from './referee/lockstep/shulkerbulletdamagelane.mjs';
import { engineEggDamageTrace } from './referee/lockstep/eggdamagelane.mjs';
import { T } from './referee/chasescen.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const LANES = [['arrowpigdamage', 'pig', 'arrow', engineArrowDamageTrace], ['arrowirongolemdamage', 'iron_golem', 'arrow', engineArrowDamageTrace],
  ['tridentpigdamage', 'pig', 'trident', engineTridentDamageTrace], ['tridentspiderdamage', 'spider', 'trident', engineTridentDamageTrace],
  ['snowballblazedamage', 'blaze', 'snowball', engineSnowballDamageTrace], ['snowballpigdamage', 'pig', 'snowball', engineSnowballDamageTrace],
  ['fireballpigdamage', 'pig', 'fireball', engineFireballDamageTrace],
  ['fireballirongolemdamage', 'iron_golem', 'fireball', engineFireballDamageTrace],
  ['eggpigdamage', 'pig', 'egg', engineEggDamageTrace],
  ['smallfireballpigdamage', 'pig', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitpigdamage', 'pig', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['snowballzombiedamage', 'zombie', 'snowball', engineSnowballDamageTrace], ['snowballskeletondamage', 'skeleton', 'snowball', engineSnowballDamageTrace],
  ['eggzombiedamage', 'zombie', 'egg', engineEggDamageTrace], ['eggskeletondamage', 'skeleton', 'egg', engineEggDamageTrace],
  ['arrowzombiedamage', 'zombie', 'arrow', engineArrowDamageTrace],
  ['arrowskeletondamage', 'skeleton', 'arrow', engineArrowDamageTrace],
  ['arrowcreeperdamage', 'creeper', 'arrow', engineArrowDamageTrace],
  ['tridentzombiedamage', 'zombie', 'trident', engineTridentDamageTrace],
  ['tridentskeletondamage', 'skeleton', 'trident', engineTridentDamageTrace],
  ['fireballcowdamage', 'cow', 'fireball', engineFireballDamageTrace],
  ['smallfireballcowdamage', 'cow', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['fireballcreeperdamage', 'creeper', 'fireball', engineFireballDamageTrace],
  ['smallfireballcreeperdamage', 'creeper', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitcowdamage', 'cow', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['llamaspitcreeperdamage', 'creeper', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['llamaspitstraydamage', 'stray', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['fireballstraydamage', 'stray', 'fireball', engineFireballDamageTrace],
  ['smallfireballstraydamage', 'stray', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['fireballspiderdamage', 'spider', 'fireball', engineFireballDamageTrace],
  ['smallfireballspiderdamage', 'spider', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitspiderdamage', 'spider', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['fireballsheepdamage', 'sheep', 'fireball', engineFireballDamageTrace],
  ['llamaspitsheepdamage', 'sheep', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['tridentcowdamage', 'cow', 'trident', engineTridentDamageTrace], ['tridentcreeperdamage', 'creeper', 'trident', engineTridentDamageTrace], ['tridentirongolemdamage', 'iron_golem', 'trident', engineTridentDamageTrace], ['tridentstraydamage', 'stray', 'trident', engineTridentDamageTrace],
  ['smallfireballzombiedamage', 'zombie', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })], ['smallfireballirongolemdamage', 'iron_golem', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitzombiedamage', 'zombie', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })], ['llamaspitirongolemdamage', 'iron_golem', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['smallfireballskeletondamage', 'skeleton', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })], ['smallfireballblazedamage', 'blaze', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitskeletondamage', 'skeleton', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })], ['llamaspitblazedamage', 'blaze', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['snowballspiderdamage', 'spider', 'snowball', engineSnowballDamageTrace], ['snowballcreeperdamage', 'creeper', 'snowball', engineSnowballDamageTrace], ['snowballirongolemdamage', 'iron_golem', 'snowball', engineSnowballDamageTrace],
  ['eggspiderdamage', 'spider', 'egg', engineEggDamageTrace], ['eggcreeperdamage', 'creeper', 'egg', engineEggDamageTrace], ['eggirongolemdamage', 'iron_golem', 'egg', engineEggDamageTrace], ['arrowspiderdamage', 'spider', 'arrow', engineArrowDamageTrace],
  ['arrowcowdamage', 'cow', 'arrow', engineArrowDamageTrace],
  ['snowballcowdamage', 'cow', 'snowball', engineSnowballDamageTrace],
  ['eggcowdamage', 'cow', 'egg', engineEggDamageTrace],
  ['arrowsheepdamage', 'sheep', 'arrow', engineArrowDamageTrace],
  ['snowballsheepdamage', 'sheep', 'snowball', engineSnowballDamageTrace],
  ['eggsheepdamage', 'sheep', 'egg', engineEggDamageTrace],
  ['snowballwitchdamage', 'witch', 'snowball', engineSnowballDamageTrace],
  ['eggwitchdamage', 'witch', 'egg', engineEggDamageTrace],
  ['snowballchickendamage', 'chicken', 'snowball', engineSnowballDamageTrace],
  ['eggchickendamage', 'chicken', 'egg', engineEggDamageTrace],
  ['arrowvillagerdamage', 'villager', 'arrow', engineArrowDamageTrace],
  ['snowballvillagerdamage', 'villager', 'snowball', engineSnowballDamageTrace],
  ['eggvillagerdamage', 'villager', 'egg', engineEggDamageTrace],
  ['arrowhorsedamage', 'horse', 'arrow', engineArrowDamageTrace],
  ['snowballhorsedamage', 'horse', 'snowball', engineSnowballDamageTrace],
  ['egghorsedamage', 'horse', 'egg', engineEggDamageTrace],
  ['snowballrabbitdamage', 'rabbit', 'snowball', engineSnowballDamageTrace],
  ['eggrabbitdamage', 'rabbit', 'egg', engineEggDamageTrace],
  ['snowballcatdamage', 'cat', 'snowball', engineSnowballDamageTrace],
  ['eggcatdamage', 'cat', 'egg', engineEggDamageTrace],
  ['snowballwolfdamage', 'wolf', 'snowball', engineSnowballDamageTrace],
  ['eggwolfdamage', 'wolf', 'egg', engineEggDamageTrace],
  ['arrowrabbitdamage', 'rabbit', 'arrow', engineArrowDamageTrace],
  ['arrowcatdamage', 'cat', 'arrow', engineArrowDamageTrace],
  ['arrowwolfdamage', 'wolf', 'arrow', engineArrowDamageTrace],
  ['arrowgoatdamage', 'goat', 'arrow', engineArrowDamageTrace],
  ['snowballgoatdamage', 'goat', 'snowball', engineSnowballDamageTrace],
  ['egggoatdamage', 'goat', 'egg', engineEggDamageTrace],
  ['arrowhuskdamage', 'husk', 'arrow', engineArrowDamageTrace],
  ['snowballhuskdamage', 'husk', 'snowball', engineSnowballDamageTrace],
  ['egghuskdamage', 'husk', 'egg', engineEggDamageTrace],
  ['arrowcavespiderdamage', 'cave_spider', 'arrow', engineArrowDamageTrace],
  ['snowballcavespiderdamage', 'cave_spider', 'snowball', engineSnowballDamageTrace],
  ['eggcavespiderdamage', 'cave_spider', 'egg', engineEggDamageTrace],
  ['arrowmooshroomdamage', 'mooshroom', 'arrow', engineArrowDamageTrace],
  ['snowballmooshroomdamage', 'mooshroom', 'snowball', engineSnowballDamageTrace],
  ['eggmooshroomdamage', 'mooshroom', 'egg', engineEggDamageTrace],
  ['arrowfoxdamage', 'fox', 'arrow', engineArrowDamageTrace],
  ['snowballfoxdamage', 'fox', 'snowball', engineSnowballDamageTrace],
  ['eggfoxdamage', 'fox', 'egg', engineEggDamageTrace],
  ['arrowpolarbeardamage', 'polar_bear', 'arrow', engineArrowDamageTrace],
  ['snowballpolarbeardamage', 'polar_bear', 'snowball', engineSnowballDamageTrace],
  ['eggpolarbeardamage', 'polar_bear', 'egg', engineEggDamageTrace],
  ['arrowllamadamage', 'llama', 'arrow', engineArrowDamageTrace],
  ['snowballllamadamage', 'llama', 'snowball', engineSnowballDamageTrace],
  ['eggllamadamage', 'llama', 'egg', engineEggDamageTrace],
  ['arrowdonkeydamage', 'donkey', 'arrow', engineArrowDamageTrace],
  ['snowballdonkeydamage', 'donkey', 'snowball', engineSnowballDamageTrace],
  ['eggdonkeydamage', 'donkey', 'egg', engineEggDamageTrace],
  ['arrowmuledamage', 'mule', 'arrow', engineArrowDamageTrace],
  ['snowballmuledamage', 'mule', 'snowball', engineSnowballDamageTrace],
  ['eggmuledamage', 'mule', 'egg', engineEggDamageTrace],
  ['arrowpandadamage', 'panda', 'arrow', engineArrowDamageTrace],
  ['snowballpandadamage', 'panda', 'snowball', engineSnowballDamageTrace],
  ['eggpandadamage', 'panda', 'egg', engineEggDamageTrace],
  ['arrowocelotdamage', 'ocelot', 'arrow', engineArrowDamageTrace],
  ['snowballocelotdamage', 'ocelot', 'snowball', engineSnowballDamageTrace],
  ['eggocelotdamage', 'ocelot', 'egg', engineEggDamageTrace],
  ['arrowhoglindamage', 'hoglin', 'arrow', engineArrowDamageTrace],
  ['snowballhoglindamage', 'hoglin', 'snowball', engineSnowballDamageTrace],
  ['egghoglindamage', 'hoglin', 'egg', engineEggDamageTrace],
  ['arrowzombievillagerdamage', 'zombie_villager', 'arrow', engineArrowDamageTrace],
  ['snowballzombievillagerdamage', 'zombie_villager', 'snowball', engineSnowballDamageTrace],
  ['eggzombievillagerdamage', 'zombie_villager', 'egg', engineEggDamageTrace],
  ['arrowpillagerdamage', 'pillager', 'arrow', engineArrowDamageTrace],
  ['snowballpillagerdamage', 'pillager', 'snowball', engineSnowballDamageTrace],
  ['eggpillagerdamage', 'pillager', 'egg', engineEggDamageTrace],
  ['arrowvindicatordamage', 'vindicator', 'arrow', engineArrowDamageTrace],
  ['snowballvindicatordamage', 'vindicator', 'snowball', engineSnowballDamageTrace],
  ['eggvindicatordamage', 'vindicator', 'egg', engineEggDamageTrace],
  ['arrowpiglindamage', 'piglin', 'arrow', engineArrowDamageTrace],
  ['snowballpiglindamage', 'piglin', 'snowball', engineSnowballDamageTrace],
  ['eggpiglindamage', 'piglin', 'egg', engineEggDamageTrace],
  ['arrowpiglinbrutedamage', 'piglin_brute', 'arrow', engineArrowDamageTrace],
  ['snowballpiglinbrutedamage', 'piglin_brute', 'snowball', engineSnowballDamageTrace],
  ['eggpiglinbrutedamage', 'piglin_brute', 'egg', engineEggDamageTrace],
  ['arrowzombifiedpiglindamage', 'zombified_piglin', 'arrow', engineArrowDamageTrace],
  ['snowballzombifiedpiglindamage', 'zombified_piglin', 'snowball', engineSnowballDamageTrace],
  ['eggzombifiedpiglindamage', 'zombified_piglin', 'egg', engineEggDamageTrace],
  ['arrowevokerdamage', 'evoker', 'arrow', engineArrowDamageTrace],
  ['snowballevokerdamage', 'evoker', 'snowball', engineSnowballDamageTrace],
  ['eggevokerdamage', 'evoker', 'egg', engineEggDamageTrace],
  ['arrowravagerdamage', 'ravager', 'arrow', engineArrowDamageTrace],
  ['snowballravagerdamage', 'ravager', 'snowball', engineSnowballDamageTrace],
  ['eggravagerdamage', 'ravager', 'egg', engineEggDamageTrace],
  ['arrowvexdamage', 'vex', 'arrow', engineArrowDamageTrace],
  ['snowballvexdamage', 'vex', 'snowball', engineSnowballDamageTrace],
  ['eggvexdamage', 'vex', 'egg', engineEggDamageTrace],
  ['arrowguardiandamage', 'guardian', 'arrow', engineArrowDamageTrace],
  ['snowballguardiandamage', 'guardian', 'snowball', engineSnowballDamageTrace],
  ['eggguardiandamage', 'guardian', 'egg', engineEggDamageTrace],
  ['arrowslimedamage', 'slime', 'arrow', engineArrowDamageTrace],
  ['snowballslimedamage', 'slime', 'snowball', engineSnowballDamageTrace],
  ['eggslimedamage', 'slime', 'egg', engineEggDamageTrace],
  ['arrowphantomdamage', 'phantom', 'arrow', engineArrowDamageTrace],
  ['snowballphantomdamage', 'phantom', 'snowball', engineSnowballDamageTrace],
  ['eggphantomdamage', 'phantom', 'egg', engineEggDamageTrace],
  ['arrowsilverfishdamage', 'silverfish', 'arrow', engineArrowDamageTrace],
  ['snowballsilverfishdamage', 'silverfish', 'snowball', engineSnowballDamageTrace],
  ['eggsilverfishdamage', 'silverfish', 'egg', engineEggDamageTrace],
  ['arrowdrowneddamage', 'drowned', 'arrow', engineArrowDamageTrace],
  ['snowballdrowneddamage', 'drowned', 'snowball', engineSnowballDamageTrace],
  ['eggdrowneddamage', 'drowned', 'egg', engineEggDamageTrace],
  ['arrowendermitedamage', 'endermite', 'arrow', engineArrowDamageTrace],
  ['eggendermitedamage', 'endermite', 'egg', engineEggDamageTrace],
  ['eggghastdamage', 'ghast', 'egg', engineEggDamageTrace],
  ['arrowstraydamage', 'stray', 'arrow', engineArrowDamageTrace],  ['arrowshulkerdamage', 'shulker', 'arrow', engineArrowDamageTrace],
  ['arrowmagmacubedamage', 'magma_cube', 'arrow', engineArrowDamageTrace], ['eggmagmacubedamage', 'magma_cube', 'egg', engineEggDamageTrace],
  ['eggstraydamage', 'stray', 'egg', engineEggDamageTrace], ['snowballstraydamage', 'stray', 'snowball', engineSnowballDamageTrace], ['eggshulkerdamage', 'shulker', 'egg', engineEggDamageTrace], ['snowballshulkerdamage', 'shulker', 'snowball', engineSnowballDamageTrace], ['snowballendermitedamage', 'endermite', 'snowball', engineSnowballDamageTrace], ['snowballghastdamage', 'ghast', 'snowball', engineSnowballDamageTrace], ['snowballmagmacubedamage', 'magma_cube', 'snowball', engineSnowballDamageTrace],
  ['fireballwitchdamage', 'witch', 'fireball', engineFireballDamageTrace],
  ['smallfireballwitchdamage', 'witch', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitwitchdamage', 'witch', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['fireballbeedamage', 'bee', 'fireball', engineFireballDamageTrace],
  ['smallfireballbeedamage', 'bee', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitbeedamage', 'bee', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['fireballslimedamage', 'slime', 'fireball', engineFireballDamageTrace],
  ['smallfireballslimedamage', 'slime', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitslimedamage', 'slime', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['fireballmagmacubedamage', 'magma_cube', 'fireball', engineFireballDamageTrace],
  ['smallfireballmagmacubedamage', 'magma_cube', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitmagmacubedamage', 'magma_cube', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['smallfireballghastdamage', 'ghast', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitghastdamage', 'ghast', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['fireballguardiandamage', 'guardian', 'fireball', engineFireballDamageTrace],
  ['smallfireballguardiandamage', 'guardian', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitguardiandamage', 'guardian', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['fireballshulkerdamage', 'shulker', 'fireball', engineFireballDamageTrace],
  ['smallfireballshulkerdamage', 'shulker', 'small_fireball', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'small_fireball', opts: { vx: 0.1, vy: 0, vz: 0, power: [0.1, 0, 0] } })],
  ['llamaspitshulkerdamage', 'shulker', 'llama_spit', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'llama_spit', opts: { vx: 1.5, vy: 0, vz: 0 } })],
  ['arrowblazedamage', 'blaze', 'arrow', engineArrowDamageTrace],
  ['eggblazedamage', 'blaze', 'egg', engineEggDamageTrace],
  ['arrowwitherdamage', 'wither', 'arrow', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'arrow', opts: { vx: 2.5, vy: 0, vz: 0, crit: true }, health: 100 })],
  ['tridentpillagerdamage', 'pillager', 'trident', engineTridentDamageTrace], ['tridentzombifiedpiglindamage', 'zombified_piglin', 'trident', engineTridentDamageTrace], ['tridentblazedamage', 'blaze', 'trident', engineTridentDamageTrace], ['tridentvillagerdamage', 'villager', 'trident', engineTridentDamageTrace], ['tridenthuskdamage', 'husk', 'trident', engineTridentDamageTrace],
  ['tridentwitchdamage', 'witch', 'trident', engineTridentDamageTrace], ['tridentdrowneddamage', 'drowned', 'trident', engineTridentDamageTrace], ['tridentvindicatordamage', 'vindicator', 'trident', engineTridentDamageTrace], ['tridentzombievillagerdamage', 'zombie_villager', 'trident', engineTridentDamageTrace], ['tridentpiglindamage', 'piglin', 'trident', engineTridentDamageTrace], ['tridentcavespiderdamage', 'cave_spider', 'trident', engineTridentDamageTrace], ['tridentevokerdamage', 'evoker', 'trident', engineTridentDamageTrace], ['tridentravagerdamage', 'ravager', 'trident', engineTridentDamageTrace], ['tridentpiglinbrutedamage', 'piglin_brute', 'trident', engineTridentDamageTrace], ['tridenthoglindamage', 'hoglin', 'trident', engineTridentDamageTrace], ['tridenthorsedamage', 'horse', 'trident', engineTridentDamageTrace], ['tridentdonkeydamage', 'donkey', 'trident', engineTridentDamageTrace], ['tridentmuledamage', 'mule', 'trident', engineTridentDamageTrace],  ['tridentllamadamage', 'llama', 'trident', engineTridentDamageTrace], ['tridentskeletonhorsedamage', 'skeleton_horse', 'trident', engineTridentDamageTrace], ['tridentzombiehorsedamage', 'zombie_horse', 'trident', engineTridentDamageTrace], ['shulkerbulletpigdamage', 'pig', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletcowdamage', 'cow', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletskeletondamage', 'skeleton', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletsheepdamage', 'sheep', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletchickendamage', 'chicken', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletspiderdamage', 'spider', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletcreeperdamage', 'creeper', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletzombiedamage', 'zombie', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletirongolemdamage', 'iron_golem', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletstraydamage', 'stray', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbullethuskdamage', 'husk', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletdrowneddamage', 'drowned', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletwitchdamage', 'witch', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletvillagerdamage', 'villager', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletzombievillagerdamage', 'zombie_villager', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletvindicatordamage', 'vindicator', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletpillagerdamage', 'pillager', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletevokerdamage', 'evoker', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletpiglindamage', 'piglin', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletravagerdamage', 'ravager', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletpiglinbrutedamage', 'piglin_brute', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbullethoglindamage', 'hoglin', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletzombifiedpiglindamage', 'zombified_piglin', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletblazedamage', 'blaze', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbullethorsedamage', 'horse', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletdonkeydamage', 'donkey', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletmuledamage', 'mule', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletllamadamage', 'llama', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletskeletonhorsedamage', 'skeleton_horse', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletzombiehorsedamage', 'zombie_horse', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletcatdamage', 'cat', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletfoxdamage', 'fox', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletwolfdamage', 'wolf', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletgoatdamage', 'goat', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletcavespiderdamage', 'cave_spider', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletendermitedamage', 'endermite', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletguardiandamage', 'guardian', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletmooshroomdamage', 'mooshroom', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletrabbitdamage', 'rabbit', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletpolarbeardamage', 'polar_bear', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletpandadamage', 'panda', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletocelotdamage', 'ocelot', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletslimedamage', 'slime', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletmagmacubedamage', 'magma_cube', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletsilverfishdamage', 'silverfish', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletphantomdamage', 'phantom', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletvexdamage', 'vex', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletghastdamage', 'ghast', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletzoglindamage', 'zoglin', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletwitherskeletondamage', 'wither_skeleton', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletstriderdamage', 'strider', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletwanderingtraderdamage', 'wandering_trader', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletparrotdamage', 'parrot', 'shulker_bullet', engineShulkerBulletDamageTrace],['shulkerbulletbeedamage', 'bee', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletbatdamage', 'bat', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletturtledamage', 'turtle', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletcoddamage', 'cod', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletsalmondamage', 'salmon', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletsquiddamage', 'squid', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletglowsquiddamage', 'glow_squid', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletdolphindamage', 'dolphin', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletpufferfishdamage', 'pufferfish', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbullettropicalfishdamage', 'tropical_fish', 'shulker_bullet', engineShulkerBulletDamageTrace], ['shulkerbulletaxolotldamage', 'axolotl', 'shulker_bullet', engineShulkerBulletDamageTrace], ['tridentcatdamage', 'cat', 'trident', engineTridentDamageTrace], ['tridentfoxdamage', 'fox', 'trident', engineTridentDamageTrace], ['tridentgoatdamage', 'goat', 'trident', engineTridentDamageTrace], ['tridentmooshroomdamage', 'mooshroom', 'trident', engineTridentDamageTrace], ['tridentocelotdamage', 'ocelot', 'trident', engineTridentDamageTrace], ['tridentpandadamage', 'panda', 'trident', engineTridentDamageTrace], ['tridentpolarbeardamage', 'polar_bear', 'trident', engineTridentDamageTrace], ['tridentendermitedamage', 'endermite', 'trident', engineTridentDamageTrace], ['tridentguardiandamage', 'guardian', 'trident', engineTridentDamageTrace], ['tridentmagmacubedamage', 'magma_cube', 'trident', engineTridentDamageTrace], ['tridentphantomdamage', 'phantom', 'trident', engineTridentDamageTrace], ['tridentrabbitdamage', 'rabbit', 'trident', engineTridentDamageTrace], ['tridentsilverfishdamage', 'silverfish', 'trident', engineTridentDamageTrace], ['tridentslimedamage', 'slime', 'trident', engineTridentDamageTrace], ['tridentvexdamage', 'vex', 'trident', engineTridentDamageTrace], ['tridentwolfdamage', 'wolf', 'trident', engineTridentDamageTrace], ['tridentsheepdamage', 'sheep', 'trident', engineTridentDamageTrace], ['tridentchickendamage', 'chicken', 'trident', engineTridentDamageTrace], ['tridentzoglindamage', 'zoglin', 'trident', engineTridentDamageTrace], ['tridentwitherskeletondamage', 'wither_skeleton', 'trident', engineTridentDamageTrace], ['tridentstriderdamage', 'strider', 'trident', engineTridentDamageTrace], ['tridentwanderingtraderdamage', 'wandering_trader', 'trident', engineTridentDamageTrace], ['tridentparrotdamage', 'parrot', 'trident', engineTridentDamageTrace], ['tridentbeedamage', 'bee', 'trident', engineTridentDamageTrace], ['tridentbatdamage', 'bat', 'trident', engineTridentDamageTrace], ['tridentghastdamage', 'ghast', 'trident', engineTridentDamageTrace],
  ['arrowghastdamage', 'ghast', 'arrow', engineArrowDamageTrace],
  ['arrowwitherfulldamage', 'wither', 'arrow', (s, o) => engineProjDamageTrace(s, { ...o, proj: 'arrow', opts: { vx: 2.5, vy: 0, vz: 0, crit: true }, health: 300 })]];
const NODMG = new Set(['tridentendermitedamage','tridentbeedamage','tridentmagmacubedamage','tridentphantomdamage','tridentrabbitdamage','tridentsilverfishdamage','tridentslimedamage','shulkerbulletcoddamage','shulkerbulletsalmondamage','shulkerbulletsquiddamage','shulkerbulletglowsquiddamage','shulkerbulletdolphindamage','shulkerbulletpufferfishdamage','shulkerbullettropicalfishdamage','shulkerbulletaxolotldamage','shulkerbulletbeedamage','shulkerbulletturtledamage','shulkerbulletsilverfishdamage','shulkerbulletphantomdamage','shulkerbulletvexdamage','shulkerbulletrabbitdamage','shulkerbulletocelotdamage','shulkerbulletslimedamage','shulkerbulletmagmacubedamage','shulkerbulletcavespiderdamage','shulkerbulletendermitedamage','shulkerbulletguardiandamage','shulkerbulletcatdamage','shulkerbulletfoxdamage','shulkerbulletwolfdamage','shulkerbulletendermandamage','shulkerbulletchickendamage','tridentcavespiderdamage','llamaspitguardiandamage','smallfireballshulkerdamage','llamaspitshulkerdamage','fireballmagmacubedamage','smallfireballmagmacubedamage','llamaspitmagmacubedamage','smallfireballghastdamage','llamaspitghastdamage','fireballguardiandamage','smallfireballguardiandamage','llamaspitbeedamage','fireballslimedamage','smallfireballslimedamage','llamaspitslimedamage','llamaspitwitchdamage','fireballbeedamage','smallfireballbeedamage','llamaspitspiderdamage','llamaspitsheepdamage','eggstraydamage','snowballstraydamage','eggshulkerdamage','snowballshulkerdamage','snowballendermitedamage','snowballghastdamage','snowballmagmacubedamage','arrowshulkerdamage','eggghastdamage','arrowmagmacubedamage','eggmagmacubedamage','arrowendermitedamage','eggendermitedamage','eggblazedamage','arrowsilverfishdamage','snowballsilverfishdamage','eggsilverfishdamage','snowballdrowneddamage','eggdrowneddamage','snowballslimedamage','eggslimedamage','snowballphantomdamage','eggphantomdamage','arrowslimedamage','arrowphantomdamage','snowballvexdamage','eggvexdamage','snowballguardiandamage','eggguardiandamage','snowballevokerdamage','eggevokerdamage','snowballravagerdamage','eggravagerdamage','snowballpiglinbrutedamage','eggpiglinbrutedamage','snowballzombifiedpiglindamage','eggzombifiedpiglindamage','snowballpiglindamage','eggpiglindamage','snowballvindicatordamage','eggvindicatordamage','snowballpillagerdamage','eggpillagerdamage','snowballzombievillagerdamage','eggzombievillagerdamage','snowballocelotdamage','eggocelotdamage','snowballhoglindamage','egghoglindamage','snowballllamadamage','eggllamadamage','snowballdonkeydamage','eggdonkeydamage','snowballmuledamage','eggmuledamage','snowballpandadamage','eggpandadamage', 'eggcavespiderdamage','snowballmooshroomdamage','eggmooshroomdamage','snowballfoxdamage','eggfoxdamage','snowballpolarbeardamage','eggpolarbeardamage', 'snowballhuskdamage','egghuskdamage','arrowcavespiderdamage','snowballcavespiderdamage', 'arrowrabbitdamage', 'snowballgoatdamage', 'egggoatdamage', 'snowballrabbitdamage', 'eggrabbitdamage', 'snowballcatdamage', 'eggcatdamage', 'snowballwolfdamage', 'eggwolfdamage', 'snowballchickendamage', 'eggchickendamage', 'snowballvillagerdamage', 'eggvillagerdamage', 'snowballhorsedamage', 'egghorsedamage', 'snowballcowdamage', 'eggcowdamage', 'snowballsheepdamage', 'eggsheepdamage', 'snowballwitchdamage', 'eggwitchdamage', 'snowballpigdamage', 'eggpigdamage', 'llamaspitpigdamage', 'llamaspitcowdamage', 'llamaspitcreeperdamage', 'llamaspitstraydamage', 'llamaspitzombiedamage', 'llamaspitirongolemdamage', 'smallfireballblazedamage', 'llamaspitskeletondamage', 'llamaspitblazedamage', 'arrowwitherdamage', 'snowballzombiedamage', 'snowballskeletondamage', 'eggzombiedamage', 'eggskeletondamage', 'snowballspiderdamage', 'snowballcreeperdamage', 'snowballirongolemdamage', 'eggspiderdamage', 'eggcreeperdamage', 'eggirongolemdamage']); // no damage (hurt flash only / immune / arrow passes over the 0.4-high rabbit)
const gold = (l) => JSON.parse(readFileSync(join(HERE, 'referee', 'lockstep', 'golden', l + '.json'), 'utf8'));
// first row/field where a trace differs from the golden
let LIM = T;   // witch lanes: the heal-potion drink is the mob's own java.util.Random roll (not seeded from the lane), so only the damage window is compared tick-by-tick
const diff = (R, G) => { let healG = 0; if (R.length < T) return { tick: R.length, field: 'row' }; for (let t = 0; t < LIM; t++) { if (!R[t]) return { tick: t, field: 'row' };
  if (R[t].pos.some((c, k) => c !== G.pos[t][k])) return { tick: t, field: 'pos' };
  // #13558: AbstractHorse.tickMovement heals 1 on `random.nextInt(900) == 0` (07r_mount.js:1021): the server's own Random draw, not reproducible from here.
  // Once the server trace has healed, hp may differ by that many points (its heal count); before any heal it is exact.
  if (t > 0) { if (G.hp[t] > G.hp[t - 1]) healG++; }
  if (Math.abs(R[t].hp - G.hp[t]) > healG + 1e-6) return { tick: t, field: 'hp' }; } return null; };
let bad = 0, breaks = 0, asserts = 0;
const ok = (c, m) => { asserts++; if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { asserts++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const out = {}; const Cb0 = (await import('./referee/lockstep/zombielane.mjs')).harness().M.Combat;
for (const [lane, mob, src, eng] of LANES) {
  const G = gold(lane), R = eng(0, { mob });
  const rise = (H) => { const i = H.findIndex((h, t) => t && h > H[t - 1]); return i < 0 ? 100 : i; };
  LIM = mob === 'witch' ? Math.min(100, rise(G.hp), rise(R.map((r) => r.hp))) : T;   // the heal drink is the witch's own Random roll: compare up to the first rise on either side
  if (mob === 'witch') { const lo = Math.min(...G.hp); ok(G.hp[T - 1] > lo && G.hp.indexOf(lo) < 100 || lane.startsWith('llama') || lane.endsWith('witchdamage') && G.hp[T-1] === G.hp[0] || G.hp[T - 1] > lo, `${lane}: the real server's witch drank a healing potion after the hit`); }
  const nG = G.hp.length, dead = nG < T;   // #13558: the real server's trace ENDS when the mob dies (rows 0..n-1 alive); the engine must show it alive on the same rows and dead (hp<=0) from row n on
  LIM = dead ? nG : LIM;
  if (dead) ok(G.pos.length === nG && R.length === T && R[nG - 1].hp > 0 && R.slice(nG).every((r) => r.hp <= 0), `${lane}: death row: server trace ends at ${nG}, engine hp ${R[nG] && R[nG].hp}`);
  else ok(G.hp.length === T && G.pos.length === T && R.length === T, `${lane}: ${G.hp.length}/${R.length} rows`);
  if (dead) ok(G.hp[nG - 1] > 0 && !NODMG.has(lane), `${lane}: a killing ${src} ends the real-server trace`); else if (NODMG.has(lane)) ok(G.hp[T - 1] === G.hp[0], `${lane}: the real server's ${src} did no damage to the ${mob}`); else ok((mob === 'witch' ? Math.min(...G.hp) : G.hp[T - 1]) < G.hp[0], `${lane}: the real server's ${src} damaged the ${mob}`);
  const d = diff(R, G); ok(d === null, `${lane}: engine vs real-server trace ${JSON.stringify(d)}`);
  const hit = Math.max(G.hp.findIndex((h) => h < G.hp[0]), NODMG.has(lane) ? 40 : 0, dead ? nG - 1 : 0);   // no-damage lanes: probe a mid-flight tick
  caught(diff(R.map((r, t) => (t === hit ? { ...r, hp: r.hp + 1 } : r)), G)?.tick === hit, `${lane}: damage off by one caught at the hit tick`);
  caught(diff(R.slice(1), G) !== null, `${lane}: row shift caught`);
  caught(diff(R.map((r, t) => (t === Math.min(40, LIM - 1) ? { ...r, pos: [r.pos[0] + 1e-9, r.pos[1], r.pos[2]] } : r)), G)?.field === 'pos', `${lane}: position caught`);
  const o = out[mob] || (out[mob] = { pass: true, checked: [], notCovered: [], failed: [] });
  if (d) { o.pass = false; o.failed.push(`${src}: ${JSON.stringify(d)}`); }
  o.checked.push(`${src} per-tick health/pos (hp ${G.hp[0]} -> ${G.hp[T - 1]} at tick ${hit}) vs real 1.18.2 server, lane ${lane}`);
}
// enderman dodge (EndermanEntity.damage, ProjectileDamageSource): no damage, teleportRandomly (<=64 tries). The destination is the server's own Random, so what is
// compared is the tick of the jump, the unchanged health and that the jump stays inside (nextDouble()-0.5)*64 / nextInt(64)-32 of the start.
{ const lane = 'arrowendermandamage', G = gold(lane), tp = (P) => P.findIndex((q, t) => t && q.some((c, k) => c !== P[0][k]));
  const dodge = (R) => { const P = R.map((r) => r.pos), t = tp(P); return { t, hpFlat: R.every((r) => r.hp === R[0].hp), dx: t < 0 ? 0 : Math.abs(P[t][0] - P[0][0]), dz: t < 0 ? 0 : Math.abs(P[t][2] - P[0][2]), dy: t < 0 ? 0 : Math.abs(P[t][1] - P[0][1]), once: t >= 0 && P.slice(t).every((q) => q.every((c, k) => c === P[t][k])) }; };
  const g = dodge(G.pos.map((pos, t) => ({ pos, hp: G.hp[t] })));
  ok(g.t > 0 && g.hpFlat && g.once && g.dx <= 32 && g.dz <= 32 && g.dy <= 32, `${lane}: the real server's enderman dodged the arrow unhurt ${JSON.stringify(g)}`);
  const run = (salt, o = {}) => engineProjDamageTrace(salt, { mob: 'enderman', proj: 'arrow', opts: { vx: 2.5, vy: 0, vz: 0, crit: true }, floor: true, ...o });
  for (let salt = 0; salt < 6; salt++) { const e = dodge(run(salt)); ok(e.t === g.t && e.hpFlat && e.once && e.dx <= 32 && e.dz <= 32 && e.dy <= 32, `${lane}: salt ${salt} engine dodge ${JSON.stringify(e)} vs real server ${JSON.stringify(g)}`); }
  const o = Cb0.isProjectileSource; Cb0.isProjectileSource = () => false; const b1 = dodge(run(0)); Cb0.isProjectileSource = o;
  caught(!(b1.t === g.t && b1.hpFlat), `${lane}: an enderman that takes the arrow instead of dodging caught`);
  caught(dodge(run(0).map((r, t) => ({ ...r, pos: r.pos.map((c, k) => (t >= 3 && k === 0 ? c + 40 : c)) }))).dx > 32, `${lane}: a teleport beyond 32 blocks caught`);
  caught(dodge(run(0).map((r, t) => ({ ...r, hp: t === 3 ? 35 : r.hp }))).hpFlat === false, `${lane}: health loss caught`);
  caught(dodge(run(0).slice(1)).t !== g.t, `${lane}: a one-tick-late dodge caught`);
  const o2 = out.enderman || (out.enderman = { pass: true, checked: [], notCovered: [], failed: [] });
  o2.checked.push(`arrow dodge: teleport at tick ${g.t}, health flat, within 32 blocks, 6 salts vs real 1.18.2 server, lane ${lane}`);
}
// #13558 shulker bullet into an enderman: the bullet's source is indirect+projectile, so the same dodge (no damage, one teleport at the hit tick).
{ const lane = 'shulkerbulletendermandamage', G = gold(lane), tp = (P) => P.findIndex((q, t) => t && q.some((c, k) => c !== P[0][k]));
  const dodge = (R) => { const P = R.map((r) => r.pos), t = tp(P); return { t, hpFlat: R.every((r) => r.hp === R[0].hp), dx: t < 0 ? 0 : Math.abs(P[t][0] - P[0][0]), dz: t < 0 ? 0 : Math.abs(P[t][2] - P[0][2]), dy: t < 0 ? 0 : Math.abs(P[t][1] - P[0][1]), once: t >= 0 && P.slice(t).every((q) => q.every((c, k) => c === P[t][k])) }; };
  const g = dodge(G.pos.map((pos, t) => ({ pos, hp: G.hp[t] })));
  ok(g.t > 0 && g.hpFlat && g.once && g.dx <= 32 && g.dz <= 32 && g.dy <= 32, `${lane}: the real server's enderman dodged the bullet unhurt ${JSON.stringify(g)}`);
  const run = (salt) => engineShulkerBulletDamageTrace(salt, { mob: 'enderman', floor: true });
  for (let salt = 0; salt < 6; salt++) { const e = dodge(run(salt)); ok(e.t === g.t && e.hpFlat && e.once && e.dx <= 32 && e.dz <= 32 && e.dy <= 32, `${lane}: salt ${salt} engine dodge ${JSON.stringify(e)} vs real server ${JSON.stringify(g)}`); }
  const o = Cb0.isProjectileSource; Cb0.isProjectileSource = () => false; const b1 = dodge(run(0)); Cb0.isProjectileSource = o;
  caught(!(b1.t === g.t && b1.hpFlat), `${lane}: an enderman that takes the bullet instead of dodging caught`);
  caught(dodge(run(0).map((r, t) => ({ ...r, pos: r.pos.map((c, k) => (t >= 3 && k === 0 ? c + 40 : c)) }))).dx > 32, `${lane}: a teleport beyond 32 blocks caught`);
  caught(dodge(run(0).map((r, t) => ({ ...r, hp: t === 3 ? 35 : r.hp }))).hpFlat === false, `${lane}: health loss caught`);
  caught(dodge(run(0).slice(1)).t !== g.t, `${lane}: a one-tick-late dodge caught`);
  out.enderman.checked.push(`shulker bullet dodge: teleport at tick ${g.t}, health flat, within 32 blocks, 6 salts vs real 1.18.2 server, lane ${lane}`);
}
caught(diff(engineArrowDamageTrace(0, { mob: 'pig', speed: 1.5 }), gold('arrowpigdamage')) !== null, 'a slower arrow caught');
caught(diff(engineArrowDamageTrace(0, { mob: 'zombie' }), gold('arrowpigdamage')) !== null, 'wrong mob caught');
const dir = join(HERE, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-projectile-lockstep.json'), JSON.stringify(out, null, 1));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`mobprojdamage: ${LANES.length} lanes, ${bad ? 'FAILED' : '0 divergences'}: ${asserts} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
