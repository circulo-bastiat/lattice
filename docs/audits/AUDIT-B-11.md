# AUDIT-B-11 — src/07zzu_structurescreen.js .. 14b_physics.js (23 files) — #12867

Method: grep TODO/FIXME/HACK/OWED over the 23 files (partial review; no whole-file dead-code count run).

## TODO/FIXME/HACK
None.

## Fixed
- `Hanging.useOnBlock` (07zzv_hanging) carried "OWED: GameEvent ENTITY_PLACE"; vanilla DecorationItem emits it. Now emitted (same call as 07zzt_armorstand), OWED text removed.

## OWED rows
- `Wx.OWED` (09c_weather): one row, Fabulous depth writes; there is no Fabulous tier, so it is intentionally absent (stale-ish, kept).
- 07zzze_axolotlidle:59 "source of the 11 is OWED" — unexplained skipped FuzzyPositions sample; real; filed as #12986.
- Mentions of Mount.OWED / Use.OWED / Tame.OWED / Lgt.OWED in 14_player, 14b_physics, 10_gfx are cross-references to rows owned by other slices.
- Dead exports (grep proof: single mention in src/ and tools/) deleted: `Hanging.getAsItemStack`, `Brain.setSchedule/setDefaultActivity/getFirstPossibleNonCoreActivity/stopAllTasks`, `Clouds.setBits`, `Camera.sphereVisible`. New `tools/deadexport11check.mjs` (510 exports scanned, 2 breaks caught).

left: vanilla comparison of headline behaviour for all 23 files, duplicate-helper scan.

## Duplicates (second pass)
- `14_player.js` carried a verbatim copy of `Use.opposite`'s table (`OPP`, 14l_use.js:1034); replaced by `oppDir()` -> `NS.Use.opposite`. `tools/dupe11check.mjs` (3 breaks caught).
- `initArenas`/`createTintTexture` in 11_gfx_webgpu vs 12_gfx_webgl2: parallel backend implementations by design, not duplicates. `MINY` locals in 10_gfx are `NS.CFG.WORLD_MIN_Y` aliases.
- No commented-out code found (grep of comment lines starting with statements: prose only).

left: line-by-line vanilla comparison of the headline behaviour of the 23 files.

## Third pass
- `Use.opposite` crashed when `NS.Player` was absent (usecheck red); now falls back to a local table. chestpaircheck/usecheck/dupe11check pass.
- OWED rows re-checked: only 07zzze_axolotlidle:59 is real (#12986); the rest are cross-references.

left: line-by-line vanilla comparison of headline behaviour of the 23 files.

## 14_player.js vs .decomp (#13457)
- Travel exhaustion (14_player tick -> Sv.movement) vs `PlayerEntity.increaseTravelMotionStats`: branch order (swim 3D / submerged 3D / touching-water horizontal / climbing none / ground sprint 0.1, sneak 0, walk 0) MATCH. DEVIATION fixed: vanilla rounds distance to whole cm (`Math.round(sqrt*100)`), charges nothing at 0 cm, charge `rate*cm*0.01`; `Sv.movement` charged the unrounded distance. Now exact. `tools/travelcm13457check.mjs` (3 breaks caught).
- Jump exhaustion 0.05 / sprint-jump 0.2 vs `jump()` (1404/1406): MATCH.
- HungerManager (lives in 14d_survival, not 14_player): add/update/regen thresholds (10/80 ticks, 4.0 step, 6.0 cap, 40 clamp) MATCH on read-through.
- XP (14d_survival, `PlayerEntity.addExperience/addExperienceLevels/getNextLevelExperience/getXpToDrop`): needed-per-level table, drop = min(level*7,100) (0 for keepInventory/spectator), levelup sound rule (multiple of 5, age-100, vol*0.75) MATCH. BENIGN deviation: engine keeps an integer xpTotal authoritative and derives level/bar (bar is exact, not float); `addLevels` re-derives xpTotal whereas vanilla leaves totalExperience untouched (only visible through the `xp` scoreboard criterion after /xp add N levels).
- Respawn vs `ServerPlayerEntity.copyFrom`: DEVIATION fixed: vanilla keeps level/total/progress when keepInventory OR the old player was a spectator; `Sv.respawn` only checked keepInventory. `tools/respawnxp13457check.mjs` (3 breaks caught).
- Air/drowning constants (300, +4 refill, -20 -> 2 dmg) read from bytecode per D-292: MATCH.
- Sprint state: sprint start/stop lives in 14b_physics (ClientPlayerEntity.tickMovement port, double-tap/hunger/busy gates, spotted on read-through); sprint-jump yaw bonus MATCH.
- Sleeping (14m_sleep) vs `PlayerEntity.tick` 227-241, `trySleep`/`wakeUp(bool,bool)` 1316-1335, `canResetTimeBySleeping` 1359 and `ServerWorld.tick` 266-284: timer ++ capped at 100, day auto-wake with timer 100, post-wake decay to 110 -> 0, sleep() resets timer to 0, night skip (`time+24000 - time%24000` only under doDaylightCycle, always wakes, weather reset only under doWeatherCycle && raining) MATCH. SleepManager head-count collapses to one player (header-ruled, benign). No bugs.
left: none for 14_player.js.

## 08_lighting.js vs .decomp world/chunk/light (#13456) — all match / benign
- Block cost: vanilla `ChunkBlockLightProvider.getPropagatedLevel` = `from + max(1, opacity)`, opacity>=15 blocks; engine `give = lv - max(att,1)`, `lightSolid` (atten>=15) skipped. match.
- Sky: `ChunkSkyLightProvider.getPropagatedLevel` straight down through opacity 0 from level 15 keeps 15 (`$$19 && $$2==0 && opacity==0 ? 0`); engine `lv2===15 && my===y2-1 && att===0 -> 15`, sideways/up lose max(1,opacity). match.
- Shape test: vanilla `unionCoversFullCube(opaqueShape(from,dir), opaqueShape(to,opp))` only for opaque+hasSidedTransparency states; engine `faceBlocked` tests either side's full-face mask (#357). Benign: a union of two partial faces covering the square cannot arise from the 1.18.2 roster (culling faces are full or empty on the boundary plane).
- Emitters: `addLightSource`/`recalculateLevel` start each cell at its own luminance; engine `queueEdit` fresh=emit, removal keeps emitter level (#358). match.
- Dimensions without skylight: engine `hasSky` gate (#254). match.
- Schedule: vanilla is a LevelPropagator bucket queue; engine is removal+propagation BFS under a time budget (D-27/D-142). Fixed point is the same rule set (lightcheck/fuzzcheck assert it); the order of intermediate writes is not observable. Benign, ruled.
- Section boundaries/loadedness: vanilla `hasSection` gate on propagation; engine `loaded()` per cell. match.
No bug found.

left: none for 08_lighting.js (line-by-line done).
## #13455 .decomp comparison (firework + game event)
- `07zzy_firework` vs FireworkRocketEntity: ctor draws (gauss x, gauss z, nextInt(6), nextInt(7)), lifeTime 10*(1+Flight), explode damage 5+2n, 25 sq-dist, two rays, sqrt((5-d)/5): match.
- BUG fixed: crossbow (`shotAtAngle`) rockets got the 1.15x/+0.04 thrust and were attached to their owner (vanilla: no thrust, owner only, `shooter` field null so no full-damage shooter hit). BUG fixed: `onEntityHit` explosion missing (rocket flew through mobs). BUG fixed: GameEvent FIREWORK_BLAST not emitted. Check `tools/firework13455check.mjs` (4 breaks caught).
- Deviation (benign): damage source is explosion not `firework`; entity-hit uses a box-vs-box approximation of ProjectileUtil.getCollision.
- `07zzw_gameevent` SimpleGameEventDispatcher/dispatchTo: match (squared block distance <= range^2).

left: line-by-line comparison of 07zzv_hanging (07zzzb/c/d/e done in #13656, below).

## #13656 .decomp comparison (07zzzb_brain, 07zzzc_braintasks, 07zzzd_amphibious, 07zzze_axolotlidle)
- Brain: setMemory (unregistered ignored, empty collection = forget), Memory tick/expiry (<=0), isMemoryInState, canDoActivity, resetPossibleActivities/forgetIrrelevantMemories, refreshActivities (>20, %24000), startTasks (priority order, STOPPED only), updateTasks, tick order (memories, sensors, start, update): match. Benign: vanilla inner activity map is a HashMap (identity-hash order), JS uses insertion order; stopAllTasks/copy/codec not ported (unused/NBT elsewhere).
- Task.tryStarting (one nextInt(max+1-min) even when min==max), tick/stop, WaitTask, CompositeTask (shuffle then RUN_ONE findFirst / RUN_ALL), RandomTask, ConditionalTask (merged requirements, no time limit), WeightedList.shuffle (-pow(float r, float 1/w), stable sort), StrollTask, AquaticStrollTask (multipliers, relativize/normalize/multiply(m0,m1,m0)): match.
- AmphibiousPathNodeMaker init/clear/getStart/getNode/getSuccessors/getFeetY/method_37004/getDefaultNodeType: match; named simplifications kept (isBlocked box refinement, partial-height feetY).
- AxolotlBrain idle priority 4 (tasks, weights, speeds, canGoToLookTarget) and GoTowardsLookTarget: match.
- No bugs found; no code change.

## #13458 .decomp comparison (14b_physics 1-1585: moveInner vs Entity.move / adjustMovementForCollisions / PlayerEntity.adjustMovementForSneaking)
- movementMultiplier head, Y-first resolution, fall/landing, step-up retry (up, horizontal, down), 1e-7 minimum-move: match (step-up is a retry-based equivalent of vanilla's two candidate paths; benign).
- BUG fixed: horizontal axes were always X then Z; vanilla resolves Z before X when |dx| < |dz| (Entity.java:837-858), differs at inside corners. Now Z-first in the main move and the step retry.
- BUG fixed: the sneak edge guard was a post-collision revert using `grounded(0.6)`; vanilla `adjustMovementForSneaking` shaves the requested dx/dz in 0.05 steps BEFORE collision (x, z, then diagonal loops) while the box dropped by stepHeight is empty, gated by onGround || (fallDistance < stepHeight && something below). Now `Ph.sneakAdjust`.
- Check `tools/collide13458check.mjs` (3 breaks caught).
- flowVec vs FlowableFluid.getVelocity: match (neighbour heights, 0.8888889 step-down, isEmptyOrThis). BUG fixed: falling-column wall test only looked at the neighbour cell's fluid kind (vanilla `isFlowBlocked` checks the fluid at the neighbour and at the cell above it separately), and Vec3d.normalize's <1e-4 -> ZERO rule was missing.
- BUG fixed: fluidPush (Entity.updateMovementInFluid) dropped the vertical component, so a falling water column against a wall (normalize(h)+(0,-6,0)) never pushed down, and the non-player normalise / 0.0045 floor used the horizontal length only. Now the full 3D vector; lava factor is 0.007 in ultrawarm dimensions (updateWaterState).
- Check `tools/fluidpush13458check.mjs` (2 breaks caught). Benign: `Material.ICE` exemption in isFlowBlocked not modelled (solidAt stands in).

- LivingEntity.travel compared (landTick/waterTick/lavaTick/glideTick, .decomp LivingEntity.java:2011-2210): friction f3/f1, 0.21600002/f3^3 ground accel, depth strider, dolphin 0.96, deep-lava branch, applyClimbingSpeed clamp, gravity-after-move order: match.
- BUG fixed: land climbing: `(horizontalCollision || jumping) && climbing -> vy = 0.2` (applyMovementInput) was missing for players. BUG fixed: shallow lava skipped method_26317 (-g/16 and the -0.003 settle) before the -g/4. BUG fixed: water `vy<=0` for the -0.003 settle must be read at the start of travel, and noGravity skips it. BUG fixed: elytra glide used 0.08 whatever slow falling (0.01 when vy<=0).
- Check `tools/travel13458check.mjs` (2 breaks caught; glide fix is read-verified only).

left: Ph.frictionOf/speedFactorOf/jumpFactorOf (read as matching getVelocityAffectingPos 0.5000001 / block-below fallback: benign), mob travel path 1400-1585 (not compared line by line).

## #13455 part 2 (hanging, brain, braintasks, axolotlidle)
- BUG fixed: fixed item frames broke on tick (`canStayAttached` has `fixed -> true`) and on any push (`move`/`addVelocity` ignored when fixed); a pushed frame skipped `onBreak` (no sound/drops). BUG fixed: `Brain.remember` stored unregistered types and null/empty-collection values (vanilla `setMemory`: unregistered ignored, null/empty -> forget). Check `tools/hangingbrain13455check.mjs` (6 breaks caught).
- Match: Task.tryStarting/tick/stop, startTasks/updateTasks order, tickMemories, refreshActivities, doExclusively/resetPossibleActivities/forget-irrelevant, CompositeTask/RandomTask/ConditionalTask, Stroll/AquaticStroll, axolotl idle list. Benign: activity iteration within one priority is insertion order (vanilla HashMap order is unspecified). Painting motive list/sizes and placePainting match by prior checks; Item-frame NBT helpers (`writeFrameNbt`) are unused by the save path (not audited further).
left: none in this unit beyond item-frame NBT save path.

## #13655 (07zzv_hanging vs AbstractDecorationEntity/ItemFrameEntity/PaintingEntity)
- match: setFacing/updateAttachmentPosition (incl. vertical slab), method_6893, tick counter (`++ == 100`), move/addVelocity, damage routing (fixed/explosive/held item), dropHeldStack, onBreak, interact, comparator power, painting motive selection + RNG draw.
- BUG fixed: vertical (up/down) item frames accepted a repeater/comparator as support; vanilla's gate exception needs a horizontal facing. Check `tools/hangingvertgate13655check.mjs` (2 breaks caught).
- not in this file: LeashKnot (07u_leash), map-in-frame (`method_37343` limit) – no maps frame state here.

## #13657 (R7) — 07zzv_siege / 07zzv_soulspeed / 07zzy_firework / 07zzz_cmdblock vs .decomp
- ZombieSiegeManager: state machine, countdown 2, 20 zombies, 10x start search, getSpawnVector draw order MATCH. Deviation (benign, ruled): vanilla skips MUSHROOM biomes (Category field_9365, not desert as the comment says); the engine has no mushroom biome, so `isDesert:false` is exact.
- Soul speed (add/remove/fall/applyMovementEffects/effects/getVelocityMultiplier): MATCH.
- FireworkRocketEntity: BUG fixed — `move(v); setVelocity(v)`: Entity.move zeroed the blocked axis and the rocket kept it; also horizontalCollision was recomputed wrongly instead of using Ph.move's. Check firework13657check. Also fixed (same check): attached rockets now run the getCollision test (entity on path / block ahead with stars), fall-flying player hand offset (yaw±80°*0.5), spectators excluded from the blast.
- CommandBlock: BUG fixed — empty command returned false (stopped chain; vanilla returns true, successCount 0); scheduledTick re-evaluated the condition for any `auto` block (vanilla: only AUTO type = repeating). Check cmdblock13657check. Also fixed: repeating reads the OLD conditionMet before updating (1-tick lag), `lastExecution == world time` guard, Searge easter egg, and setAuto (GUI) now updates the condition + schedules the tick (CommandBlockBlockEntity.setAuto); existing cmdblock checks adjusted for the guard.
