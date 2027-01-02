# AUDIT-B-9 — src/07zu_poi.js .. 07zzf_piglin.js (24 files) — #12865

Method: script (every `X.name = function|(|=>` export and private `function x`, whole-word count over src/ + tools/; 1 = definition only); grep OWED/TODO/FIXME/HACK.

## TODO/FIXME/HACK
None in the 24 files.

## Dead code — DELETED (grep proof: count 1)
- `sameKey` (07zv_villagerbrain) — private, only its definition. No other dead exports in the slice.

## OWED rows
Live OWED arrays: Poi, VBP, VB(idle/brain), Particle, Composter, Ph, XpOrb, Lgt, Throw, Ox, Piglin. Prose rows remain, not yet each a filed issue.

## Sweep — stale tombstones in OWED arrays (class fix)
8 `STRUCK`/`CLOSED` comment blocks inside OWED arrays (07zu_poi, 07zv_villagerbrain, 07zx_particle, 07zz1_phantom) deleted by `tools/owedcommentcheck.mjs --fix`. The check's slice now covers these 24 files too (46 files, "5 breaks caught").

## left
Line-by-line .decomp 1.18.2 comparison of the 24 files; per-row truth check of remaining OWED strings and conversion into issues; duplicate-constant sweep.

## Duplicate helpers (pass 2)
Private names defined in more than one of the 24 files (each file is its own IIFE, so none collide): `rnd` x14, `dist` x7, `RNDFB` x5, `nextInt` x5, `alive` x4, `stateAt` x4, `clamp` x3, `key` x3, `ruleDrops` x3, plus 2x: blockAt, blockName, blockPosOf, gaussian, nearest, shapeOf, solidAt, wrapDegrees, validFloorUnder, explodeAndDiscard, hasPenalty, heightInvalid, maxDamage, nearRail. Not merged in this pass: merging needs a shared helper module and a behaviour-equal check per site (RNG fallbacks differ in seeding). Candidate class fix: one `NS.Util` helper for rnd/nextInt/dist/clamp/wrapDegrees with a check that fails if a slice file redefines it.
Remaining work filed as #12958.

## #13622 — 07zv2_vbplay.js / 07zv7_vbbell.js / RingBellTask / HideInHome (.decomp compare)
- PlayWithVillagerBabiesTask: shouldRun `nextInt(10)==0 && babies` — match. **BUG fixed**: mutual-play branch (`findVisibleVillagerBaby`) calls `setGroundTarget` (10× FuzzyTargeting 20/8, near occupied POI, WalkTarget(pos,0.6,0), no INTERACTION_TARGET), engine chased the partner. Also WALK_TARGET must be ABSENT (constructor map) — now gated. Check: `vbplaymutualcheck` (3 breaks caught; fails when reverted).
- least-popular / any-visible / setPlayTarget range 1: match (ties = HashMap order, ruled benign). LOOK_TARGET(EntityLookTarget true) not written: benign (look only).
- RingBellTask (VB.ringBellTask): shouldRun nextFloat()>0.95, MEETING_POINT within 3.0 (squared<9), bell check, ring — match.
- ForgetBellRingTask: BUG fixed — `$6.isWithinDistance(entity.getBlockPos(), 3)` is the Vec3i overload (integer block coords, strict `<`); engine used the +0.5 centre vs raw entity position. HideWhenBellRingsTask (no raid at villager), expiry `heard+300 <= now`, `hidden <= 300`, BellBlockEntity 32 centre-based strict: match.
- HideInHomeTask/DuringRaid: BUG fixed — isWithinDistance(Position) is centre +0.5 on y as well and strict `<` (engine: y not offset, `<=`); shouldRun's preferred-home pre-search (POI within preferred+1, kept only if within preferred) added. Check `vbbellhidecheck` (5 breaks caught). Benign: random-POI pick order, forgotten memories (PATH/LOOK etc.) not modelled.

## #13621 — 07zv_villagerbrain.js 1031-2057 vs .decomp (meet / work / goTo gates)
- MeetVillagerTask, GoToIfNearbyTask, GoToNearbyPositionTask, GoToSecondaryPositionTask, VillagerWorkTask distance gates: BUG — BlockPos.isWithinDistance is strict `<` (Vec3i.java:192); engine used `<=`. Fixed (meet 4.0 / ifNearby 40, 4 / nearby 10 / secondary 6 / work 1.73); check `vbboundcheck`.
- WorkStationCompetitionTask reduce/keep-more-experienced: match.
- Benign deviation: MeetVillager shouldRun uses any villager in 32 sq rather than VISIBLE_MOBS.
- FarmerVillagerTask (shouldRun / keepRunning / run / finish, 200-tick cap, +20/+40 delays, mature-harvest vs replant from the OLD state): match.
- BoneMealTask: BUG fixed — keepRunning re-searched the target and set the +40 retry only when useOnFertilizable succeeded; engine re-searched on every in-range tick. Check `vbbonemealkeepcheck` (fails with the fix reverted; 2 breaks caught).
- Not yet compared: tickWorkRandom tail / villagerInterest / findWalkTarget / schedule transitions (lines ~1746-2057).

## B9-R2 (#13620) — 07zv_villagerbrain.js, SleepTask / WalkHomeTask / WanderIndoorsTask / ForgetCompleted(HOME) slice (lines ~730-1030)
- SleepTask.shouldRun: BUG fixed — `isWithinDistance(pos, 2.0)` is centre-based (+0.5 y) and strict `<` (code used the 0.6875 bed offset and `<=`); LAST_WOKEN window is `0 < delta < 100` (code had `>= 0`); bed-tag check (`isIn(BEDS)`) added as `isBedAt`. Check: `sleepsleeptask13620check` (3 assertions fail with the fix reverted; 4 breaks caught).
- WalkHomeTask (shouldRun/run, tries, expiry map): match. WanderIndoorsTask: match (Collections.shuffle uses java Random, benign). 
- VB.findPoiTick vs FindPointOfInterestTask (run-gate order, 0->nextInt(20) first-call timer, expiry 20+nextInt(20), RetryMarker draw order/min(delay,400)/isAttempting 400, nearest-first limit 5, clear on success): match. VB.activityForTime vs Schedule: match.
- Not yet compared: lines 1-730 remainder (sensors, memories, walkTowards, wander, jobAcquire).

## 07zu_poi.js vs .decomp world/poi (#13619) — all match, no bug
- PointOfInterestType: home (bed HEAD states, 1/1), meeting (bell, 32/6), beehive/bee_nest (0/1), lightning_rod (0/1) match the register(...) rows; job_site = union of the 13 workstation blocks (leatherworker = all 4 cauldrons, as CAULDRON_STATES). Deviation (benign, ruled): professions share one `job_site` type; nether_portal/lodestone rows are not tracked here (no reader in this file).
- PointOfInterest: vanilla counts FREE tickets, here USED tickets (inverse). reserve (free<=0 -> false), release (free>=count -> false), hasSpace (free>0), isOccupied (free!=count) are equivalent incl. ticketCount 0 (never space, never occupied). Fresh entry = full free tickets = ticket 0.
- PointOfInterestStorage: getInCircle = squared-distance <= r^2 (the getInSquare prefilter is subsumed); getPosition(random) = collect, shuffle (same i..1 swap shape), first passing predicate, no ticket reserve — matches; add/remove on block change keeps tickets when type unchanged, fresh on type change — matches. Deviations (benign): iteration order is insertion not section order; shuffle draws floor(rand*(i+1)) not Java nextInt(bound); full-store scan; tickets not persisted on unload (already in Poi.OWED).
- FindEntityTask villager-interest (idle RandomTask): BUG fixed — `shouldTarget` is `squaredDistanceTo <= 64` (inclusive), engine used strict `<`. Check `vbinterestboundcheck`. FindWalkTargetTask: match (WALK_TARGET absent gate, FuzzyTargeting 10/7, speed/completion 0; NoPenaltyTargeting bias approximated, ruled benign). GoToSecondary / tickWorkRandom dispatch: match. Schedule transitions: matched under B9-R2.

## #13623 — 07zv3_vbpanic.js vs .decomp (PanicTask / StopPanickingTask / VillagerHostilesSensor / createPanicTasks / summonGolem)
- PanicTask start/keep gate (wasHurt || hostile), run-forget only when not already in PANIC, `time % 100` golem gate: match.
- StopPanickingTask (hurt || hostile || HURT_BY_ENTITY within sq 36, forget HURT_BY+HURT_BY_ENTITY): match. createPanicTasks (1.5x speed, flee range 6, FindWalkTask 2/2, busy-follow 2/2/8): match.
- VillagerHostilesSensor table (11 types, plain distance squared at compare): match.
- summonGolem: BUG fixed — the panic copy marked GOLEM_DETECTED_RECENTLY only on the canSummon-filtered villagers; vanilla runs `$$4.forEach(rememberIronGolem)` over EVERY villager in the 10-block box. Now delegates to `Village.summonGolem(..., 3)`. Check `vbpanic13623check` (fails with fix reverted; 1 break caught).

## B9-R2 (#13620) — 07zv_villagerbrain.js lines 399-730 (walk helpers) vs .decomp
- VB.walkTowardsTick vs VillagerWalkTowardsTask: match (shouldGiveUp checked before exceedsMaxRange, 1000 tries, findTo 15/7 π/2, giveUp = releaseTicket+forget+CANT_REACH=now, completion by Manhattan `<=`, WALK_TARGET absent gate).
- VB.wanderTick/planPath vs WanderAroundTask: match (countdown gate, hasReached forgets CANT_REACH, 10/7 fallback findTo, keepRunning, isNearPathStartPos -> nextInt(40), retarget when look moved squared > 4). Benign: `Ai.findPath` returns only complete paths, so vanilla's partial-path branch (path != null, !reachesTarget) is not reproduced.
- Slice 1-730 is now fully compared (SleepTask bug fixed earlier); no new bug.

## #13625 — 07zv5_vbbreed.js / 07zv6_vbgather.js vs .decomp
- VillagerBreedTask: timings (275+nextInt(50)), 5.0 literal, 1/35 hearts, eatForBreeding, ages 6000/-24000, child at self pos: match.
  **BUG fixed**: `getReachableHome` uses 4-arg `PointOfInterestStorage.getPosition`, which reserves the ticket (java:115-123); no-child branch releases it. Engine reserved nothing. Check: `vbbreedticketcheck`.
- GatherItemsVillagerTask: wantsToStartBreeding (>=24), canBreed (<12), farmer gatherables, wheat >32, giveHalfOfStack arithmetic: match. canSee/INTERACTION_TARGET simplification pre-existing (ruled in file header).
## B9-R8 (#13626) — vbgifts / vbhidehome / vbhold / vbdoors
- GiveGiftsToHeroTask: BUG fixed — Task(map,100) run-time limit (stops when now > start+100, re-rolls delay) was missing. Rest (hero gate, 20-tick wait, isCloseEnough, gifts, delay 600+nextInt(6001)) match.
- HoldTradeOffersTask: BUG fixed — offerIndex/offerShownTicks not reset on held-stack change, wrap `>size-1`; time limit is `now > endTime` (was `>=`). Benign: LOOK_TARGET cleared on stop.
- OpenDoorsTask: match (shouldRun, run, pathToDoor, ticks=20); ruled deviations: last-node open door only remembered if we opened it; hasOtherMobReachedDoor scans EntityList not LIVING_ENTITIES.
- HideWhenBellRingsTask: no port file in these four; HideInHome matches earlier #13622 audit.
- check: vbb9r8check (breaks caught 4).
## #13629 — 07zx_particle.js 1131-2253 (BlockDustParticle spawn, Particle.tick branches) vs .decomp
- BlockDustParticle ctor/factory (maxAge, jitter, 0.4 scaling, +0.1 vy, scale/2, sampleU/V, grass tint): match. Particle.tick generic/collide branch (gravity 0.04*g, drag, 0.7 ground): match. Fishing/campfire maxAge/alpha fade/random walk, falling-dust angle/gravity/-0.14 clamp, rain, bubble: match.
- **BUG fixed**: BlockFallingDustParticle, CampfireSmokeParticle, FishingParticle call `Particle.move` with collidesWithWorld left true (only Damage/Enchant/WaterSuspend/BlockMarker/Cloud/DragonBreath/CurrentDown/Emotion/Glow/Spell/SquidInk clear it; Ascending by flag); engine translated them through blocks. Now `Px.collideMove`; falling dust also zeroes angle on ground (java:53-55). Check `particlecollide13629check` (3 breaks caught).
- **BUG fixed (slice 2)**: generic `Particle.tick` branch translated every type without collision. `Px.COLLIDES` now lists the classes that keep collidesWithWorld=true (LavaEmber, Flame/SmallFlame/SoulFire, Soul, EndRod, Totem, Snowflake, Note, ExplosionSmoke/Spit=poof/spit, FireSmoke/LargeFireSmoke=smoke/large_smoke) and they use `Px.collideMove` + the 0.7 ground friction (Particle.java:122-125). Ash/WhiteAsh (Ascending ctor false) and Spell/Cloud/Glow/Damage(crit)/Emotion/SquidInk/DragonBreath/Enchant stay non-colliding. Check `particlecollide13629check` (4 breaks caught).
- WorldRenderer.processWorldEvent 1505/2000/2004/2006 vs .decomp: match (RNG order, dz/dx cross terms, move(speed)). 1500/3002-3005 matched earlier.
- **BUG fixed (slice 3)**: event 2005 (BoneMealItem.createParticles for bee crop growth / turtle egg) hardcoded the turtle-egg shape, used `(r+r+r-1.5)*0.04` instead of `nextGaussian*0.02`, drew in a different order and skipped the air / y-1 non-air gates. Now shares the 1505 path (height = outline max Y; no sound for 2005). Check `particlecollide13629check` (5 breaks caught).
- **BUG fixed (slice 4)**: RedDust/DustColorTransition (AbstractDustParticle never clears collidesWithWorld) now in `Px.COLLIDES` (check: 6 breaks caught). SuspendParticle family overrides move() to a plain bounding-box offset: no collision, matches the engine.
- **BUG fixed (slice 5)**: item_crack (CrackParticle, collidesWithWorld stays true) now in `Px.COLLIDES` (check: 7 breaks caught). Block-leak drips already use `Px.collideMove` in tickLeak: match.
## #13631 — 07zz1_phantom.js (PhantomEntity, PhantomSpawner) vs .decomp
- PhantomSpawner.spawn: cooldown/doInsomnia/darkness/sea+sky/isHarderThan/rest roll/up-east-south draws/group size: match (RNG stream benign: engine stream). **BUG fixed**: the clear test used `Spawn.clearForSpawn` (canSpawn's two-cell + isSpaceEmpty box); vanilla calls `SpawnHelper.isClearForSpawn` on the single target cell. New `Spawn.clearForSpawnCell`; check `phantomclearcheck` (3 breaks caught).
- MoveControl, CircleMovementGoal, StartAttackGoal, SwoopMovementGoal, FindTargetGoal, size/NBT (AX/AY/AZ/Size), daylight burn (Cb.tickDaylightBurn), initialize circlingCenter up(5): match (toGoalTicks halving = per-tick probability preserved).
## #13632 (R14) — 07zz2_dolphin.js + 07zz_xporb.js vs .decomp
- DolphinEntity.tick / air / moistness / dryout / hop / trail / interact: MATCH (no change).
- ExperienceOrbEntity roundToOrbSize/getOrbSize/NBT/damage-free paths/onPlayerCollision/repairPlayerGears/getMendingRepair*: MATCH.
- BUG fixed: wasMergedIntoExistingOrb tested a point-in-box (|d|<=0.5) instead of Box.of(pos,1,1,1).intersects(orb box).
- BUG fixed: `age % 20 == 1` used orbAge (reset by merges) instead of entity age.
- BUG fixed: getClosestPlayer is strict `<` 8 (a held target keeps at `<= 64`); follow used pose eye height instead of standingEyeHeight.
- Check: xporb13632check (5 breaks caught; fails with src reverted).
## #13636 — 07zzf_piglin.js 601-1168 (PiglinBrain rest, PiglinBruteBrain, zombification) vs .decomp PiglinBrain/PiglinBruteBrain/PiglinEntity/AbstractPiglinEntity/MobEntity.convertTo
- BUG fixed: `becomeAngryWith` omitted `rememberHunting` for a hoglin target when `canHunt` (HUNTED_RECENTLY + its RNG draw), and the `testAttackableTargetPredicateIgnoreVisibility` gate. Check `piglin13636check` (2 breaks caught); `piglin11663check` huntgroup row re-aimed at a `!canHunt` mate (only the sibling `rememberGroupHunting` reaches it).
- BUG fixed: `zombify` did not carry invulnerable / canPickUpLoot / customNameVisible (`convertTo`), and dropped the inventory before `pickupItemWithOffHand` (vanilla: offhand first; drop order = RNG order).
- MATCH: HUNT_MEMORY_DURATION 600..2400 inclusive, hunt order (angry, remember, angerAtCloserTargets, group), tryRevenge (AVOID gate, too-far 4, universalAnger path), getSound order, brute getTarget (angry > player 12 > nemesis), brute tryRevenge, PiglinBruteBrain idle weights, fight tasks, brute tick/playSoundRandomly 0.0125, zombify 300-tick timer + nausea 200.
- Benign deviations (goal-selector model, not a brain): activity set approximated from angry/avoid/admire state; brute canUse waits 10 ticks.

## #13633 — 07zzc_lightning.js vs LightningEntity/Entity/Pig/Villager (.decomp)
- BUG fixed: strikeEntities skipped entities already struck by this bolt; vanilla has no such guard (struckEntities only feeds the lightning_strike bystander list) so every alive entity in the box is struck on every tick with ambientTick>=0. Also Entity.onStruckByLightning is fireTicks+1 then ignite 8s only if 0: a burning entity got a reset-to-max, now +1. Check: lightningcheck section 5 (fails with fix reverted).
- Match: ambientTick/remainingActions loop, spawnFire count/RNG order, bystander box (y-15..y+21, <256), rod power/cleanOxidation order, pig/villager/turtle/armor_stand/mooshroom overrides.
- Not changed (benign/owed): AbstractFireBlock.getState soul-fire variant; game-event emit order (no RNG).
## #13635 — 07zzf_piglin.js 1-600 (PiglinBrain loot / admire / barter) vs .decomp
- canGather, isGoldenItem, loot (nugget whole stack, golden → offhand+admire, food, tryEquip/barterItem), swapItemWithOffHand, playerInteract/isWillingToTrade, prefersNewEquipment, doBarter/give target: match. loot's `forget(ADMIRING_ITEM)` before swap is subsumed by setAdmiring (benign).
- consumeOffHandItem: BUG fixed — the baby branch was missing (a baby that admired a gold ingot ROLLED THE BARTER TABLE; vanilla: tryEquip, else barter/drop the main-hand item and move the offhand item to the main hand). `Pg.tryEquipName` extracted; check `piglinbabyadmirecheck` (fails with the fix reverted; 2 breaks caught).
- BUG fixed (round 2): `lootTick`/`canGatherItem` had no `PiglinEntity.canGather` (DO_MOB_GRIEFING && canPickUpLoot()) or `MobEntity.tickMovement` (isAlive, !dead) gate, and inflated the pickup box +-0.5 vertically (vanilla `expand(1,0,1)`). A `CanPickUpLoot:0` piglin, or any piglin under mobGriefing=false, looted anyway. Check `piglinlootgatecheck` (5 failures with the fix reverted; 3 breaks caught).
- Barter table vs the real jar (`data/minecraft/loot_tables/gameplay/piglin_bartering.json`, in `jars/1.18.2/1.18.2.jar`, NOT server.jar/.mcdata): all 18 entries' item, weight and set_count range (ender_pearl 2-4 included) match; `piglinlootgatecheck` reads the jar and compares every entry. enchant_randomly(soul_speed)/set_potion tags are applied by `rollBarter` (level 1..3).
- BUG fixed (round 3): lootTick returned after the first item; vanilla MobEntity.tickMovement loops every item in the box (canGather re-read each time). Now loops over a snapshot; piglinlootgatecheck asserts it (fails reverted).

## #13633 — 07zzc_lightning.js vs LightningEntity/Entity/Pig/Villager/Creeper/Mooshroom/Turtle/ArmorStand/AbstractDecorationEntity/LightningRodBlock/ServerWorld (.decomp), whole file
Real-path evidence: `lockstep-lightningconvert` (8 assertions, 4 breaks: pig/creeper/mooshroom/armoured zombie x 4 difficulties x 20 salts), `lockstep-villagerlightning` (8 assertions, 5 breaks: villager->witch x 4 difficulties, adult/baby/bed+job), `lockstep_lightning_bolt` (20 seeds, 6 faults), `lightningcheck` (81 assertions, 9 breaks), new `lightningparitycheck` (24 assertions, 9 breaks; 14 of them FAIL against the pre-fix source).
- BUG fixed (earlier slice): strikeEntities had a once-per-bolt guard; vanilla has none (struckEntities only feeds the lightning_strike bystander list). Entity.onStruckByLightning is fireTicks+1, ignite 8 s only when that reaches 0.
- BUG fixed: **the player was never struck** (and never attracted a bolt): the struck-entity and getLightningPos scans only read EntityList.list and the player is its own object. Both scans now include NS.Player.
- BUG fixed: the struck-entity box (x/z +-3, y -3..+9), the 30-wide bystander box and the getLightningPos box tested the entity's FEET POSITION; vanilla `getOtherEntities`/`getEntitiesByClass` are `Box.intersects` on the entity's bounding box (width x height), so a body reaching into the box counts. `Lgt.overlaps`.
- BUG fixed: `AbstractDecorationEntity.onStruckByLightning` is an empty override (painting, item_frame, glow_item_frame, leash_knot); the engine hit them for 5.0 (Hanging.damage broke frames/paintings) and set them on fire.
- BUG fixed: Entity.onStruckByLightning passed no damage source; vanilla `DamageSource.LIGHTNING_BOLT` (death message, `is_lightning`), like the turtle path already did.
- BUG fixed: spawnFire placed only into state 0; vanilla `isAir()` also covers cave_air/void_air. It placed the default fire state; vanilla `AbstractFireBlock.getState` = soul fire over a soul base, else `getStateForPosition` side flags (`Behave.fireStateAt`, the soul-fire variant that was owed). It also queued a fixed 30-tick tick AFTER `Behave.changed` had queued `FireBlock.onBlockAdded`'s 30 + nextInt(10), replacing the random delay with an earlier one; removed.
- BUG fixed: `emitGameEvent(LIGHTNING_STRIKE)` is the LAST call of the ambientTick == 2 server block (after fire, rod, oxidation); it was first.
- BUG fixed (ServerWorld.tickChunk thunder block): `doMobSpawning && random.nextDouble() < diff*0.01 && !isOf(LIGHTNING_ROD)` draws before the rod test; the engine tested the rod first and skipped the draw under a rod. The trap horse is `setPosition(getX(), getY(), getZ())` (block corner), the engine centred it (+0.5).
- Match: constructor (seed = nextLong, remainingActions = nextInt(3)+1), ambientTick/remainingActions loop incl. `ambientTick < -nextInt(10)`, spawnFire count 4 only on NORMAL/HARD and the three nextInt(3)-1 draws in x,y,z order, doFireTick/cosmetic gates, bystander list (alive, not struck), 256-block player gate, channeled_lightning trigger; powerLightningRod/setPowered (flag 3, updateNeighbors at FACING.opposite, 8-tick tick, event 3002 axis ordinal), scheduledTick, cleanOxidation order; Pig->zombified_piglin (golden sword, name, aiDisabled, baby, persistent, no initialize), Villager->witch (position/rotation, persistent, name, aiDisabled; the witch's own `initialize` rolls are whatever EL.spawn's generic mob init does, not measured separately), Creeper charged after super, Mooshroom flip once per bolt UUID and no super, Turtle MAX_VALUE damage no fire, ArmorStand empty; Peaceful falls to the generic hit for pig/villager; getLightningRodPos (WORLD_SURFACE top - 1 filter, nearest, +1); getLightningPos (MOTION_BLOCKING top, random pick among sky-visible living entities).
- Deviation (benign, ruled): RNG source is the engine's `EL.random`, not the bolt's own `Random` (no way to match a Java LCG stream here; draw ORDER and count match); struckEntities keyed by numeric id (no UUID); Mooshroom id compare the same; tie-break order of equal-distance rods; the empty-column `getBottomY()-1 -> up(2)` case of getLightningPos is not modelled.
- BUG fixed: Villager->witch conversion never called `releaseAllTickets()` (07i_entitylist only releases on `e.dead`; convertVillager sets `removed`); `lightningparitycheck` section 7.

## B9-R16 (#13634) — 07zzd_throw.js vs .decomp
- EyeOfEnderEntity.tick / initTargetPos / drop-or-break (event 2003): match. Egg (1/8, 1/32 of that, chick age/yaw), ExperienceBottle (3+nextInt(5)+nextInt(5), event 2002), EnderPearl onCollision (5% endermite, teleport, fall 5): match; sleeping/connection gates and vehicle dismount not modelled (benign, ruled).
- EnderEyeItem.use: BUG fixed — eye spawned at `y + eyeHeight`; vanilla `getBodyY(0.5)` = `y + height*0.5`. Check `eyeofendercheck` (spawn-height assertion fails when reverted).

## #13630 (R12) — 07zy_composter.js, 07zv_coralblock.js, 07zv_dripleaf.js
- ComposterBlock addToComposter / scheduledTick (7->8, 20-tick schedule, level-0 always accepts): match.
- BigDripleafBlock NEXT_TILT_DELAYS 10/10/100, onProjectileHit, onEntityCollision (0.6875f), scheduledTick, neighborUpdate, resetTilt sound only if tilt != none: match.
- CoralBlock (plant) / CoralParentBlock.isInWater, 60+nextInt(40), dead state waterlogged=false: match.
- BUG fixed: CoralBlockBlock (solid coral blocks) had no implementation — never died out of water. Added to 07zv_coralblock.js; coralblockcheck covers it (fails when reverted).

## #13628 — 07zx_particle.js 1-1130 vs Particle.java (move / constructors / leak tick)
- Particle(7-arg) jitter+renormalise, `move(float)`, tick order (gravity, move, field_28787 slide, multiplier, onGround 0.7): match (tick body is past line 1130, compared in its own slice).
- Particle.move: BUG fixed — collision probe is only run when |v|^2 < 100^2 (MAX_SQUARED_COLLISION_CHECK_DISTANCE); `Px.collideMove` always clipped. Check `particlemovecapcheck`.
- collideMove axis order (Y, then Z-first when |x|<|z|), stopped flag (1e-5), onGround, x/z zeroing: match. BlockLeakParticle.tick: match.
- Per-type constants (lines 86-700) already cite .decomp lines and are covered by particle*check stages; not re-derived here.

## #13627 — 07zw_mobnbt.js vs .decomp writeCustomDataToNbt/readCustomDataFromNbt — all match, no bug
- Compared the SPECIES field rows with the 1.18.2 key sets: Zombie (IsBaby/CanBreakDoors/InWaterTime/DrownedConversionTime), ZombieVillager (VillagerData/Offers/Gossips/ConversionTime/ConversionPlayer/Xp), Skeleton (StrayConversionTime), Turtle (HomePos/HasEgg/TravelPos; no LayingEgg in 1.18.2), Goat (IsScreamingGoat), IronGolem (PlayerCreated), Fox (Trusted/Sleeping/Type/Sitting/Crouching), Panda (MainGene/HiddenGene), Bee (HivePos/FlowerPos/HasNectar/HasStung/TicksSincePollination/CannotEnterHiveTicks/CropsGrownSincePollination), AbstractPiglin (IsImmuneToZombification/TimeInOverworld), Phantom (AX/AY/AZ/Size). Every vanilla key has a persisted field.
- Benign extras: engine-only fields persisted for lossless reload (bat roosting, ravager ticks, bee ticksUntilCanPollinate, piglin_brute home). The file stores JS-cased fields, not literal NBT key names, so types/defaults come from the owning module.

## B9-R2 (#13620) — per-function record, lines 399-1030 remainder (reviewer mismatch follow-up)
- VB.jobAcquireTick vs GoToWorkTask/WalkTowardJobSiteTask: match (isWithinDistance(pos,2.0) centre-based strict <; walk 1/48/1200; POTENTIAL_JOB_SITE -> JOB_SITE).
- goToPoiStart vs GoToPointOfInterestTask: match (HOME-style walk-target gate, !isNearOccupiedPOI radius 1, 5 tries FuzzyTargeting 15/7, < breaks / == keeps, completion 4).
- restFallbackTick vs createRestTasks RandomTask: match (walkHome 1, wanderIndoors 4, goToPoi 2, wait 2; HOME-absent gate; WaitTask 20..40 keeps running).
- tickRest / trySleep / sleepIn / wakeUp: priorities 2,3,3,5 match createRestTasks; trySleep = fixed SleepTask (above); wakeUp = LivingEntity.wakeUp state reset, match.
- Remaining unrecorded: lines 1-398 (provider tables, profession-specific tasks) and fuzz helpers 399-560 are covered by other audits (#13621 FindWalkTarget/FuzzyTargeting); no divergence found in this run.

## #13624 — 07zv4_vbidle.js vs .decomp (FindEntityTask / GoTowardsLookTarget / JumpInBedTask / WaitTask / NearestBedSensor)
- FindEntityTask breed/cat interest: BUG fixed — `shouldTarget` is `squaredDistanceTo <= 64` (inclusive); engine used strict `<`.
- JumpInBedTask: BUG fixed — WALK_TARGET must be absent (ctor map; engine did not gate) and `run` uses NEAREST_BED only (engine substituted the bed underfoot when above a bed, and started with no nearest bed). Tick/keepRunning (100 out-of-bed ticks, 3+nextInt(4) jumps, 5-tick cadence, isOnBed jump) match. Check `vbidlejumpcheck` (5 breaks caught).
- GoTowardsLookTarget, WaitTask (min+nextInt(max+1-min)), NearestBedSensor (20-tick cadence, 5-try cap, 40-tick expiry, `<expiry` purge): match. Benign: visible-mobs sight not modelled; POI candidate order nearest-first.

## B9-R2 (#13620) — 07zv_villagerbrain.js lines 1-398 (provider tables) vs VillagerTaskListProvider/Schedule/FindPointOfInterestTask
- VB.SCHEDULE / SCHEDULE_BABY vs Schedule.VILLAGER_DEFAULT / VILLAGER_BABY: match (10 idle,2000 work,9000 meet,11000 idle,12000 rest; baby 10/3000 play/6000/10000 play/12000 rest).
- VillagerWalkTowardsTask args: HOME (1,150,1200), MEETING (6,100,200), JOB_SITE (9,100,1200): match VillagerTaskListProvider lines 75/106/134.
- REST_FALLBACK weights walkHome 1 / wanderIndoors 4 / goToPoi(4) 2 / wait(20,40) 2: match lines 114-117.
- FindPointOfInterestTask 5 / 20 / 48, RetryMarker 40+nextInt(40) cap 400, attempt 400; ForgetCompleted 16; WalkHomeTask 40/5/20/4: match.
- No deviations; Fertilizable helpers in the header are out of the provider's scope (compared in other audits). Slice 1-1030 complete.

## #14185 — 07zv_villagerbrain.js 1746-2057 vs .decomp (tickWorkRandom tail, idle/play fallbacks, tickIdle, leaveMeet, meet)
- VB.workOrder vs createWorkTasks RandomTask: match (7/2/5/5 farmer 2 else 5/ farmer 4 else 7; weighted shuffle key -rnd^(1/w)).
- IDLE_FALLBACK (07zv4_vbidle) 2/1/1/1/1/1/1 WaitTask(30,60); PLAY_FALLBACK 2/1/1/1/2/2 WaitTask(20,40): match createIdleTasks/createPlayTasks. FindWalkTargetTask(10,7), FindEntityTask range 8 inclusive: match.
- tickIdle / leaveMeet / schedule order (VILLAGER_DEFAULT/BABY): match; leaveMeet releases the MEETING ticket outside meet.
- MeetVillagerTask: BUG fixed — shouldRun is anyMatch over visible villagers with no distance bound; run() only acts within sqdist 32. Engine required the <=32 target in shouldRun, so a villager 6-16 away fell through to the next candidate instead of consuming the pick. Check `vbmeetfarcheck`.
