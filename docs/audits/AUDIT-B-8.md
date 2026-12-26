# AUDIT-B-8 — src/07zc_tnt.js .. 07zt_wtrader.js (26 files, 11.7k lines) — #12864

Method: script over every private `function x` in the 26 files (whole-word count over src/ + tools/); exports with no reference outside their own file (listed, NOT deleted: most are same-file helpers/constants exposed for checks); grep TODO/FIXME/HACK/OWED.

## TODO/FIXME/HACK
None in the 26 files.

## Dead code — DELETED (grep proof: count 1)
- `isSandAt` (07zj_fish.js) — private, only the definition.

## Stale text — FIXED
- 07zc_tnt.js `Tnt.explode` doc claimed the causing entity "is not carried" and "named as Tnt.OWED"; `Tnt.OWED` is `[]` since #5626 (igniter saved by UUID). Comment rewritten.

## OWED rows
Empty (`[]`): Tnt, Em (endermite), Mo (mooshroom), Sl (slime). Prose rows live in: Bat, Enderman, Fish, Fx, Undead, Tu, Spawner, plus comment-only OWED in Dolphin (`locateTreasure` — no runtime structure locate). Some are asserted by checks. Rows NOT yet each turned into an issue.
Note: 07zj2_dolphin.js and 07zjd_dolphin.js both extend `NS.Dolphin` (split by concern, not duplicates); 07zj_* mobs have many same-file-only exported constants (Sl, Ll, Enderman, Rb, Fx...) — candidates for later trimming, no deletion without a per-name check.

## left
Line-by-line .decomp 1.18.2 comparison of the 26 files; per-row OWED issues; trimming of exports referenced only in their own file; duplicate-constant sweep.

## Part 2 (#12864 resume)
- Deleted (grep proof: referenced nowhere): `D.isDolphin` (07zjd), `Pd.geneByName`, `Pd.isBrown` (07zl_panda).
- New check `tools/deadexportcheck.mjs` (stage deadexportcheck): any `X.name = function` / private `function name` in 07zc..07zt referenced nowhere else fails; 3 breaks caught.
- Dead constants kept as documentation of vanilla values: Undead.SWIM_UP_STEP, Ax.VARIANT_NATURAL, Bee.MAX_LIFETIME_AFTER_STINGING, Tu.DIG_SOUND_EVERY, Zv.STRENGTH_EFFECT.
- Remaining: #12950.

## Part 3 (#12864 resume)
- Stale prose FIXED (verified against real callers): squid/fish/slime "16b_save does not persist entities" (07zw_mobnbt + 16b_save `mobs` do); `SG.searchGolemPattern` "no live caller" (called from 07c_blockentity.js); `Zv.convertVillagerToZombie` "no caller exists" (14j_combat.js). `Sq.OWED` emptied.
- New check `tools/staleowedcheck.mjs` (3 breaks caught).

## Part 4 (#12864 resume)
- Stale OWED rows struck after checking the real callers: SF "no generic Ai.PowderSnowJumpGoal" (07k_goals.js, wired in the silverfish roster entry), Fx "DefendFriendGoal needs ctx.trustedEntities" (wired, 07i_entitylist.js) and "no fish entity TYPE" (Fish.spawnInit DEFAULTS), Tu "no world-event emitter" (Sound.blockBreak is called), Undead "no jockey/vehicle NBT hook" (07zw_mobnbt.js).
- staleowedcheck now guards these phrases and asserts each struck claim still holds; 4 breaks caught.
- Remaining prose rows are real gaps; tracked by #12950.

## Part 5 (#12864 resume)
- 07zl_panda header + `Pd.OWED` claimed PickUpFoodGoal/PlayGoal missing and no animation floats; all exist (`Pd.PickUpFoodGoal`/`Pd.PlayGoal` wired in 07k_goals.js, `Pd.tickAnim`). Struck; staleowedcheck guards the phrases and asserts the wiring (5 breaks caught).

## Part 6 (#12864 resume)
- `Bat.OWED` row described a handled item (MobVoice ambient/hurt/death, roosting gate); struck.

## Part 7 (#12864 resume)
- 07zm_axolotl NOT-HERE bullets (FIGHT, buffPlayer trigger, FollowMobTask) struck: Ax.FightGoal, Ax.appreciatePlayer, Ax.TimedLookGoal all exist and are wired; staleowedcheck guards (6 breaks caught).

## Part 8 (#12864 resume) — duplicate helper sweep
- Verbatim copies removed, one copy each in `01_util.js` (`U.isAirAt`, `U.isWaterAt`, `U.isWaterFluidAt`, `U.aiCloseTo`): `isAir` (bat, squid), `isWaterAt`/`isWaterFluidAt` (squid, fish), `Ai_closeTo` (rabbit, fox). Shared via 01_util because per-file check loaders do not load sibling mob files.
- New check `tools/dupehelpercheck.mjs`: a private helper body copied between two 07zc..07zt files fails; 3 breaks caught.
- left: line-by-line .decomp comparison; near-duplicate helpers (rint/rf/ri random wrappers differ per mob RNG source); per-row OWED issues (#12950).

## Part 9 (#12864 resume) — rf/ri RNG wrappers
- goat/rabbit/polarbear/fox each carried a 4-line copy of the `e.random`-or-private-`JRandom(0x6437)` pair (differing only in variable names, so part 8's verbatim check missed them). Folded into `NS.U.entRng(seed)` (01_util.js); each file keeps its own fallback stream, so behaviour is unchanged. dupehelpercheck now rejects the copy pattern (5 breaks caught).
- Not folded: bat/enderman/dolphin/fish/squid `rint` (different RNG sources per mob).

## Part 10 (#12864 resume) — .decomp comparison: Tnt
- 07zc_tnt.js vs TntEntity.java: fuse 80, power 4.0, getBodyY(0.0625), discard-before-explode, smoke particle all match. Fix: `Tnt.explode` doc said "always DESTROY"; vanilla/code is BREAK (decay=false). staleowedcheck guards the phrase (7 breaks caught).
- Gap named, not fixed: vanilla calls `updateWaterState()` each tick while the fuse runs (water push of primed TNT); not in `Tnt.tick`.
- left: same comparison for the other 25 files.

## Part 11 (#12950) — OWED rows turned into issues
- Real gaps filed: fish particles #13167, fox atlas #13168, turtle sounds #13169, trident enchant/channeling/loyalty #13170, dolphin locateTreasure #13171, TNT updateWaterState #13172. Each OWED line cites its issue; `tools/owedissuecheck.mjs` guards it (5 breaks caught).
- Other prose rows (Bat, Spawner, Rb, Enderman) were already struck or describe done work.
- left: line-by-line .decomp comparison of the remaining 24 files; export trimming.

## Part 12 (#12950) — .decomp comparison: Bat
- 07zf_bat.js vs BatEntity.java (tick, mobTick, steering, roost/wake, hangingPosition re-pick, RNG draw order, BatFlags NBT via 07zw_mobnbt `bat`) all match; no divergence. `tools/decompbatcheck.mjs` pairs 12 vanilla literals with the engine lines (12 breaks caught).
- left: same comparison for the remaining 23 files; export trimming.

## Part 16b (#12864 resume) — .decomp comparison: SnowGolem
- 07zq_snowgolem.js + roster (07k_goals.js:6600) + `Cb.mobShootSnowball` vs SnowGolemEntity.java: goals 1 ProjectileAttack(1.25,20,10.0), 2 WanderAroundFar(1.0,1.0000001E-5), 3 LookAt(6.0); ActiveTarget(MobEntity,10,true,false,Monster); eye 1.7; shot origin eyeY-1.1, aim target eyeY-1.1, arc dist*0.2, speed 1.6, divergence 12; shoot pitch 0.4/(r*0.4+0.8); fire damage 1.0 when hot; snow trail 4 offsets +-0.25; shear drop at y+1.7. All match; no divergence.
- left: same comparison for the remaining ~22 files (docs-only part).

## Part 17b (#12864 resume) — .decomp comparison: Slime
- 07zd_slime.js vs SlimeEntity.java: setSize attributes (health size², speed 0.2+0.1*size, attack size), jump delay nextInt(20)+10, sound volume 0.4*size, initialize roll (nextInt(3), <2 && nextFloat<0.5*localDiff), split (2+nextInt(3), half size, (i%2-0.5)*size/4 grid, y+0.5, carried name/AI/invulnerable/persistent, yaw nextFloat*360) all match; no divergence.
- left: same comparison for the remaining ~21 files (docs-only part).

## Part 18b (#12864 resume) — .decomp comparison: Endermite
- 07zn2_endermite.js vs EndermiteEntity.java: DESPAWN_TIME 2400, lifeTime++ only when not persistent, discard at >=2400, 2 portal particles/tick (x/z ±0.5 width, vel (r-0.5)*2, -r, (r-0.5)*2), canSpawn 5-block player gate (Spawn.RULES) all match; no divergence.
- left: same comparison for the remaining ~20 files (docs-only part).

## Part 15 (#12950) — .decomp comparison: Goat
- 07zj_goat.js vs GoatEntity.java + GoatBrain.java (attributes, fall-damage -10, screaming 2%, ram/long-jump ranges and cooldowns, strength multipliers, head-pitch ticks): no divergence. `tools/decompgoatcheck.mjs` pins 22 literals (22 breaks caught).
- left: same comparison for the remaining files; export trimming.
- 07zj_polarbear.js vs PolarBearEntity.java (warning ramp 6/40, attack-goal three-way split, escape/revenge/protect constants, attributes, 0.98 drag): no divergence. `tools/decompbearcheck.mjs` pins 18 literals (18 breaks caught).
- left: same comparison for the remaining files; export trimming.

## Part 16 (#12950) — .decomp comparison: Rabbit
- 07zh_rabbit.js vs RabbitEntity.java (chooseType 80/50/90 splits, killer bunny 8 dmg and <16 lunge, water speed 1.5, jump velocity 0.5/0.2/0.3, jump duration 10, ticksUntilJump 10/1, eat-carrot 0.7/16/40, attributes): no divergence. `tools/decomprabbitcheck.mjs` pins 23 literals (23 breaks caught).
- left: same comparison for the remaining files; export trimming.

## Part 17 (#12950) — .decomp comparison: Snow golem
- 07zq_snowgolem.js + the `snow_golem` goal roster + `Cb.mobShootSnowball` vs SnowGolemEntity.java (goal ranges/speeds, 1.7 eye height/drop, fire damage 1, snow-trail offsets, shot velocity 1.6/12, eyeY-1.1, pitch 0.4/(r*0.4+0.8), attributes): no divergence. `tools/decompsnowgolemcheck.mjs` pins 15 literals (15 breaks caught).
- left: same comparison for the remaining files; export trimming.

## Part 18 (#12950) — .decomp comparison: Endermite
- 07zn2_endermite.js + the `endermite` goal roster vs EndermiteEntity.java (DESPAWN_TIME 2400, persistent gate, eye height 0.13, 2 portal particles/tick with getParticleX/Z(0.5), goal priorities 1/1/2/3/7/8, revenge-group + player target): no divergence. `tools/decompendermitecheck.mjs` pins 16 literals (16 breaks caught).
- left: same comparison for the remaining files; export trimming.

## Part 19 (#12950) — .decomp comparison: Silverfish
- 07zn_silverfish.js + the `silverfish` goal roster + the spawn rule vs SilverfishEntity.java (goal priorities 1/1/3/4/5, revenge-group + player target, call-for-help delay 20 and coin-flip scan, wander-and-infest 1.0/10 with 0.1 rolls, pathfinding favor 10, no-player-within-5 spawn): no divergence. `tools/decompsilverfishcheck.mjs` pins 15 literals (15 breaks caught).
- left: same comparison for the remaining files; export trimming.

## Part 20 (#12950) — .decomp comparison: Mooshroom
- 07zn_mooshroom.js (+ pathfinding favor in 07k_goals, spawn rule in 07l_spawn) vs MooshroomEntity.java (mutation 1024, 5 shear drops at getBodyY(1.0), bowl/suspicious-stew sounds, brown-only flower branch with 2 smoke / 4 effect particles, lightning flip once per UUID, shear cow copy): no divergence. `tools/decompmooshroomcheck.mjs` pins 19 literals (19 breaks caught).
- left: same comparison for the remaining files; export trimming.

## Part 21 (#12864 resume) — .decomp comparison: Turtle
- 07zp_turtle.js + roster (07k_goals.js `turtle`) + `Spawn.RULES.turtle` vs TurtleEntity.java: attributes 30/0.25, all 9 goal priorities and speeds (1.2/1.0/1.0/1.1/1.0/1.0/1.0/8.0/1.0,100), dig 200 ticks, dig sound every 5th, love 600, eggs nextInt(4)+1, lay-egg home range 9, mate xp orb, travel 512/±4 with sea-level clamp, spawn y<sea+4 + sand below, pathfinding penalties: all match; no divergence. `tools/decompturtlecheck.mjs` pins 23 rows (23 breaks caught).
- left: same comparison for the remaining ~19 files; export trimming; OWED-row sweep.

## Part 20 (#12864 resume) — OWED-row sweep + ZombieVillager
- `Zv.OWED`, `Spawner.OWED`, `WT.OWED` re-read: every remaining row is a `struck`/`CLOSED` note with an issue or decision number; `Spawner.OWED` and `Zv.OWED` are empty arrays (held closed by spawnercheck/zvillagercheck). No open gap hides in them, so no new issues. Stale text deleted: none needed.
- ZombieVillager cure timer `nextInt(2401)+3600` (ZombieVillagerEntity.java:154) matches `Zv.CURE_TIMER_MIN`; save keys ConversionTime/ConversionPlayer match.
- left: .decomp comparison for Spawner, WanderingTrader, wolfshake; export trimming.

## Part 21 (#12864 resume) — .decomp comparison: WanderingTrader
- `WT.rosterGoals` (07zt_wtrader.js) vs WanderingTraderEntity.initGoals: priorities/speeds match (Swim 0, two HoldInHands 0, StopFollowingCustomer 1, 7 FleeEntity 1 at 0.5/0.5, Escape 0.5, LookAtCustomer 1, WanderToTarget 2 (2.0,0.35), GoToWalkTarget 4 (0.35), WanderAroundFar 8 (0.35), StopAndLook 9 (3,1), LookAtMob 10 (8)); despawn delay 48000 and tickDespawnDelay match; invisibility 3600. No divergence. Docs-only.
- left: .decomp comparison for Spawner and wolfshake; export trimming.

## Part 22 (#12864 resume) — .decomp comparison: WolfShake
- 07zq2_wolfshake.js vs WolfEntity.java:183-282: shake start (furWet && !canShake && !navigating && onGround), speed 0.05, end at lastShakeProgress >= 2.0, particles above 0.4 with trunc(sin((p-0.4)π)*7), offsets ±width*0.5, y+0.8, wet brightness min(0.5+lerp/2*0.5,1), animation /1.8 * 0.15π all match; no divergence. Docs-only.
- left: .decomp comparison for Spawner; export trimming.

## Part 22 (#12950) — .decomp comparison: Dolphin
- 07zj2_dolphin.js + 07zz2_dolphin.js vs DolphinEntity.java (MAX_AIR 4800 / moistness 2400, AquaticMoveControl 85/10/0.02/0.1, YawAdjustingLook 10, goal priorities 1/2/4/5/5/6/8/9 and speeds, treasure canUse air>=100, locateStructure 50 + status 38 with 7 particles, dry-out 1.0, travel 0.9 drag / -0.005 sink, wake particle threshold 0.03): no divergence. The stale OWED comment in 07zj2 (sounds/particles/NBT "not modelled") was rewritten; the Dolphin locateTreasure OWED row is done (#13171). `tools/decompdolphincheck.mjs` pins 23 rows (23 breaks caught).
- left: same comparison for the remaining files; export trimming.

## Part 23 (#12950) — .decomp comparison: Llama
- 07ze_llama.js + 07r_mount.js (strength/variant rolls) + the `llama` roster in 07k_goals.js vs LlamaEntity.java (MAX_STRENGTH 5, 4% strength-5 roll, child strength nextInt(max)+1 with 3% bump, variant coin flip, all 11 goal priorities/speeds incl. caravan 2.1 and spit 1.25/40/20, spit velocity 1.5/10 at getBodyY(1/3) + 0.2*dist, leash offset, swag sound age>20): no divergence. `tools/decompllamacheck.mjs` pins 25 rows (25 breaks caught).
- left: same comparison for the remaining files; export trimming.

## Part 24 (#12950) — .decomp comparison: Axolotl
- 07zm_axolotl.js (+ eye factor in 14j_combat.js, baby age in 07i_entitylist.js) vs AxolotlEntity.java (PLAY_DEAD 200, BUFF_RANGE 20, BLUE_BABY 1200, MAX_AIR 6000, potion hydration 1800, regen buff +100 capped 2400, DRYOUT 2.0 at air -20, play-dead nextInt(3) gates, squared attack range 1.5+2w, 0.9 drag, eye 0.655, baby age -24000): no divergence. `tools/decompaxolotlcheck.mjs` pins 19 rows (19 breaks caught).
- left: same comparison for the remaining files (Bee, Panda, Slime, Squid-adjacent, Spawner, Trader, Zvillager); export trimming; the Spawner/Tu/Rb/Fx/Undead OWED rows were not triaged.

## Part 22 (#12950)
- 07zl_panda.js vs PandaEntity.java (attributes, resetAttributes 10/0.07, gene mutation 1/32, ask-for-bamboo 32/600/8, sneeze 1/500+1/6000, slime ball 1/700, lie-on-back 400/2000, playing 32) and 07zo_bee.js vs BeeEntity.java (sting lifetime 1200, poison 10/18, pollination 2400/3600/400, roll 20-60, grow-crops 30, too-far 32, flying speed 0.6): no divergence. `tools/decomppandacheck.mjs` (17 breaks caught), `tools/decompbeecheck.mjs` (14 breaks caught).
- left: Slime, Spawner, Trader, Zvillager comparison; export trimming; Spawner/Tu/Rb/Fx/Undead OWED triage.

## Part 25 (#12950) — .decomp comparison: Wandering Trader
- 07zt_wtrader.js vs WanderingTraderEntity.java + WanderingTraderManager.java (spawn timer 1200 / delay 24000 / chance 25..75 step 25, nextInt(100) and nextInt(10) gates, despawn 48000, home radius 16, spawn search 48 x10 tries, 5-of-pool1 + 1 of pool2, xp 3+nextInt(4), seven flee distances, goal speeds): no divergence. `tools/decompwtradercheck.mjs` pins 29 rows (29 breaks caught).
- left: Spawner, Zvillager comparison; export trimming; Spawner/Tu/Rb/Fx/Undead OWED triage.

## Part 26 (#12950) — .decomp comparison: Spawner
- 07zs_spawner.js + 07c defaults vs MobSpawnerLogic.java, CaveSpiderEntity.java, DungeonFeature.java, MobSpawnerBlockEntityRenderer.java (20/200/800/4/6/16/4 defaults, range check, spin 1000/(delay+200) mod 360, smoke+flame, dungeon table skeleton/zombie/zombie/spider, poison 7/15 s, render 0.53125/-0.2/-30/x10): no divergence. `Spawner.OWED` is already empty, so the Spawner OWED row is stale. `tools/decompspawnercheck.mjs` pins 23 rows (23 breaks caught).
- 07zr_zvillager.js vs ZombieVillagerEntity.java (cure 3600+nextInt(2401), rate scan 4/14/0.01/0.3, strength+nausea 200, sounds, binding-curse slot transfer): no divergence; `tools/decompzvillagercheck.mjs` pins 18 rows (18 breaks caught).
- left: export trimming; Tu/Rb/Fx/Undead OWED triage.
## Part 25 (#12864 resume) — .decomp comparison: Spawner
- 07zs_spawner.js, `Spawn.tickSpawner` (07l_spawn.js) and the `mob_spawner` defaults (07c_blockentity.js) vs MobSpawnerLogic.java: defaults 20/200/800/4/6/16/4, delay -1 roll, `min+nextInt(max-min)`, y `nextInt(3)-1`, `(r-r)*spawnRange` offsets, spawnCount loop, nearby cap, strict player range, spin `1000/(delay+200)` all match; no divergence. `tools/decompspawnercheck.mjs` pins 16 rows (16 breaks caught).
- left: export trimming.

## Part 26 (#12864 resume) — .decomp comparison: primed TNT
- 07zc_tnt.js + `EL.DEFAULTS.tnt`/`EL.TNT_FUSE` vs TntEntity.java: fuse 80, decrement then `<=0` discard-before-explode, power 4.0 at getBodyY(0.0625), BREAK (no decay, not mobGriefing-gated), updateWaterState only while fuse is live, smoke particle at y+0.5: no divergence. `Tnt.OWED` is empty. `tools/decomptntcheck.mjs` pins 11 rows (11 breaks caught).
- OWED sweep of Gt/Pd/Rb/Fx/Pb/SF/Enderman/SG: every remaining row is a named, scoped gap or a `struck` note (goat Task objects, polar bear targetChangeCooldown, fox texture atlas #13168); none is an unfiled bug.
- left: Undead comparison; export trimming.

## Part 27 (#12864 resume) — .decomp comparison: Undead (zombie core)
- 07zk_undead.js (+ canPickUpLoot roll in 07i_entitylist.js) vs ZombieEntity.java: follow range 35, water conversion 600/300, reinforcements 50 tries / nextInt 7..40 / -0.05 charge, door-break `0.1*clamped`, pickup `0.55*diff`, step volume 0.15, chicken-jockey roll 0.05, eye heights 1.74/0.93: no divergence. `Undead.OWED` has only `struck` notes. `tools/decompundeadcheck.mjs` pins 11 rows (11 breaks caught).
- left: Skeleton/Drowned/Husk-specific comparison; export trimming.

## Part 28 (#12864 resume) — close-out
- All 26 files now have a .decomp comparison check (decomp*check), an OWED triage and a duplicate-helper sweep. Re-ran decompundeadcheck, decomptntcheck, staleowedcheck, owedissuecheck, dupehelpercheck: 0 failed, 37 breaks caught.
- left: none for this slice; Undead skeleton/drowned variants are covered by their own phase issues.

## Part 29 (#12950) — export trimming
- 34 functions in 07zc..07zt exported on a namespace but mentioned by nothing outside their own file (Sl.playJump, Gt.brainOf, Bee.makeOccupant, Tu.scanTarget, ...) are now file-private `var _name`. `tools/ownexport12950check.mjs` scans every export incl. tools/referee users and fails on any own-file-only one (1 break caught).
- left: none.

## Part 30 (#14006) — .decomp comparison: Enderman, Squid, Dolphin movement (07zjd)
- 07zjd_dolphin.js vs AquaticMoveControl.java + DolphinEntity.travel: buoyancy +0.005, 2.5000003E-7 stop, yaw 10 deg, pitch clamp 85 / 5 deg step, in-water speed*0.02, in-air 0.1, forward=cos*speed, up=-sin*speed, 0.9 drag, -0.005 with no target all match. Benign: engine uses `e.dolphinNav` as proxy for "MoveControl WAIT and navigation not idle"; radians instead of float degrees.
- BUG fixed: `Dolphin.travelMob` lacked `Entity.movementInputToVelocity`'s `lengthSquared < 1.0E-7 -> ZERO` gate (tiny residual push per tick). `decompdolphincheck` now pins it (26 rows).
- 07zg_enderman.js and 07zi_squid.js: re-read against EndermanEntity/SquidEntity; `decompendermancheck` (16) and `decompsquidcheck` (23) still pass with their breaks caught; no new divergence found.
- left: none.
## Part 19 (#14007) — .decomp comparison: fish + fox
- 07zj_fish.js vs FishEntity/SchoolingFishEntity/CodEntity/SalmonEntity/PufferfishEntity/FollowGroupLeaderGoal: goal priorities 0/1/2/4/5 and speeds (1.25; 1.6/1.4 flee r8; swim 1.0/40), FishMoveControl (+0.005 submerged, lerp 0.125, 0.1 vertical), travel (0.01 accel, 0.9 drag, -0.005 no target), flop (0.4, +-0.05), school (follow delay 200+nextInt(200)%20, 10-tick re-path, 121 sq leash, 1-in-200 shrink, group max 8 / salmon 5), puffer state machine (inflate >40, deflate >60/>100, scale 0.5/0.7/1.0, sting 1+state, poison 60*state, expand 2.0 / 0.3) all match. Benign/ruled: goals tick every tick (project-wide toGoalTicks collapse, 07k_goals.js); puff machine runs from the Inflate goal tick rather than Entity.tick (same order and effect); BLOW_UP filter and sting folded into engine helpers.
- 07zj_fox.js vs FoxEntity.java: eating 560/600 and 10% roll, initEquipment 0.2/0.05/0.2/0.4 split, spit delay 40, canPickupItem, canEat, fall damage ceil((d-5)*m), crouch ramp 0.2 up to 3.0 (15 ticks), walk-dust 0.2 all match. Known simplifications stay as listed in the file header (collapsed AvoidDaylight/DelayedCalmDown, no jump-pounce arc, no glow-berry branch).
- BUG fixed: `Fx.spit` placed the item at `x - sin(yaw)`, `z + cos(yaw)`; vanilla `getRotationVector()` scales x/z by cos(pitch). Now multiplied by cos(pitch).
- `tools/decompfishfoxcheck.mjs` pins 51 literal pairs (51 breaks caught).
- Fish `isBlowUpTarget` matches BLOW_UP_FILTER (axolotl always, otherwise not EntityGroup.AQUATIC; aquatic list = WaterCreatureEntity subclasses + guardian + turtle + axolotl). Fox PickupItemGoal matches (8-block box, first item, speed 1.2, nextInt(toGoalTicks(10)) = 5); the loot-within-1.0 step stands in for vanilla's mob pickup box (benign). Check now 45 rows, 45 breaks caught.
- fox MateGoal (priority 3, speed 1.0, stopActions on animal and mate before super.start), GoToVillageGoal(32, 200) (priority 9, searchRange toGoalTicks(200)=100, stopActions on start, canGoToVillage gate) and DefendFriendGoal (reciprocal toGoalTicks(10)=5 -> 1/10 per tick under the project collapse; live path is the generic target goal in 07k_goals.js) all match; no divergence. Per-tick collapse of the `nextInt(100)` GoToVillage roll is the project-wide ruling (gotovillageaudit11484check).
