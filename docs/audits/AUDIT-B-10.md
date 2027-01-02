# AUDIT-B-10 — src/07zzg_hoglin.js .. 07zzu_sculk.js (33 files) — #12866

Method: script (every `X.name = function|(|=>` export and private `function x`, whole-word count over src/ + tools/; 1 = definition only); grep OWED/TODO/FIXME/HACK.

## TODO/FIXME/HACK
None in the 33 files.

## Dead code — DELETED (grep proof: count 1)
- `St.ambientSound` (07zzj_strider) — duplicate of the strider branch in 07zzp_mobvoice.js:82 (the live path).
- `Bt.isBoat` (07zzt_boat), `Gd.areSpikesRetracted` (07zzr_guardian) — one-line helpers, never called.

## Dead-looking, KEPT (need a wiring decision, not a delete)
- `Rail.forbidsCurves` (07zzq_rail) — rail shape code reads `straightOnly` privately; the export has no caller.
- `Mc.insertInto` (07zzr_minecart) — hopper-into-cart insertion API with no caller; check hopper wiring.

## OWED rows
- Stale, empty arrays (`Bl.OWED`, `Gh.OWED`, `Wi.OWED`, `Bt.OWED`, `Sh.OWED`) hold only a comment or nothing; already guarded by owedrowscheck.
- `Hg.OWED` (LOOK): FollowMobTask is wired in hoglin (line ~463); LookAroundTask timing remains.
- `St.OWED` rows 1-2: goal-selector wiring for strider; row 3 is a DONE note and is stale text.
- `ED.OWED`, `EC.OWED`: chunk-based first dragon spawn, death loot/XP, crystal melee routing remain real.
- `SD.OWED` (shulker teleport-lerp frustum): no per-entity frustum test exists, so not applicable until one does.
- `Sc.OWED` (DustColorTransition sensor glow): the particle class exists in 02p_particle.js; the sensor does not emit it.
- `MR.OWED` (chest-minecart lid), `Mc.OWED` (container GUIs/NBT: mostly DONE text).

left: the full file-by-file read against .decomp for the 33 files was not done; only the mechanical sweep (dead exports, TODO/OWED). OWED prose rows are not yet each a filed issue.

## Filed as issues (second pass)
- #12979 Mc.insertInto / Rail.forbidsCurves wiring-or-delete
- #12980 Sculk sensor DustColorTransition glow
- #12981 Hg.OWED LookAroundTask + St.OWED goal wiring (+ stale row 3)
- ED/EC/SD/MR OWED rows remain covered by their existing phase issues.
- Stale `St.OWED` row 3 (DONE note) deleted.

## Third pass
- `Rail.forbidsCurves` and `Mc.insertInto` DELETED (grep count 1; hopper path uses `Mc.getInventoryAt`/`cartPut`). #12979 resolved. Allowlist in deadexportcheck now empty.

## #13640 — 07zzi_ghast.js / 07zzj_strider.js vs .decomp (GhastEntity, FireballEntity, StriderEntity)
Read line by line; no bug found.
- Ghast: ctor xp 5, eye 2.6, ExplosionPower byte r/w (07zw_mobnbt, 15g_commands), FlyRandomlyGoal (16-block cube, <1 / >3600 repick), GhastMoveControl (cooldown += nextInt(5)+2, willCollide sweep, 0.1 impulse, WAIT), LookAtTargetGoal (yaw frame D-415), ShootFireballGoal (10 warn / 20 fire / -40, 4.0 muzzle, bodyY(0.5)+0.5, shooting = cooldown>10, no goal controls), ActiveTargetGoal(10,true,false,|dy|<=4), sounds/volume 5.0: MATCH.
- FireballEntity: 6 damage then explosion at explosionPower, mobGriefing for fire+destruction, discard: MATCH.
- Benign deviation: a player-owned fireball hitting a ghast applies 6*1000 instead of vanilla's replaced 1000 (both lethal to 10 hp; only differs through absurd Resistance).
- Strider: cold/warm (lava feet/landing/fluid height), getSpeed 0.66 / saddled 0.23|0.55, canBeControlledByRider (either hand), mountedHeightOffset, updatePassengerForDismount, leash offset, initialize rolls (1/30 zombie rider, 1/10 baby), saddle sound 0.5, tick happy 1/140 retreat 1/60, step/step_lava, dropInventory saddle, updateFloating (Ph.striderFloat, FluidBlock.COLLISION_SHAPE top 0.5), no fall damage in lava: MATCH.
- Benign RNG-order deviation: rollRider spawns the zombie before drawing shouldBeBaby (vanilla draws it first); streams are not lockstep-observable for spawn rolls.
## #13638 — 07zzh_blaze.js, 07zzi_dripstone.js vs .decomp
- BlazeEntity (ctor xp 10, attributes, tickMovement fall damp, mobTick eyeOffset 100/gaussian*3 + 0.3 float-up, hurtByWater, goal roster/priorities): match.
- ShootFireballGoal (cooldowns 20/60/6/100, burst count, 4.0 melee range, followRange², notVisible<5, spread sqrt(sqrt(d²))*0.5, gaussian order x then z, spawn y = bodyY(0.5)+0.5): match. Benign: sound 1018 stood in by entity.blaze.shoot.
- SmallFireball tick/hit (5 dmg, 5s fire restored when damage refused, mobGriefing gate): match.
- PointedDripstoneBlock randomTick/dripTick/getTipPos/tryGrow/tryGrowStalagmite/growMerged/cauldron scheduledTick/updateShape scheduling: match. Benign: `nextBoolean` is `rnd()<0.5` (random ticks are not lockstep-shared RNG); canDripThrough/sturdy use opaque/solid flags (already named OWED).
- BUG fixed: scheduledTick on an unsupported stalagmite was setBlock(0) (no drop, no break effect, water lost); vanilla breakBlock(pos,true). BUG fixed: falling stalactite cells became air even when waterlogged; vanilla spawnFromBlock leaves the fluid state. Check: tools/dripstonefallcheck.mjs.

## 07zzg_hoglin.js vs .decomp (#13637)
Compared HoglinEntity, HoglinBrain, Hoglin, HoglinSpecificSensor function by function: attributes/xp/onGrowUp, tryAttack/knockback (RNG order nextInt(21), nextFloat, nextFloat), avoid (UniformInt 100..400), onAttacking/onAttacked/targetEnemy, hasMoreHoglinsAround, sound selection, canConvert/zombify (300 ticks, nausea 200), pacify, sensor counts: match.
- BUG fixed: `Hg.setAttackTarget` did not forget BREED_TARGET and CANT_REACH_WALK_TARGET_SINCE (HoglinBrain.setAttackTarget forgets both). Check: tools/hoglin13637check.mjs (2 breaks caught).

## #13642 — 07zzl_enderdragon.js 1-1250 vs .decomp phase/*.java
Match: AbstractPhase, PhaseManager, Hover, HoldingPattern, StrafePlayer (0.4F float and !isSilent sound gate benign), Dying (heightmap type differs, identical on End), Landing, SittingFlaming, SittingAttacking, ChargingPlayer.
BUG fixed: SittingScanning's 100-tick far-player branch set StrafePlayer (no setPathTarget, silently skipped); .decomp field_7078 is ChargingPlayer. Check: dragonscanchargecheck. LandingApproach (serverTick 100/22500/collision gate, updatePath ORIGIN top + closest-player normalize with Vec3d 1e-4 ZERO rule, single next(), RNG do/while nextFloat*20), Takeoff (shouldFindNewPath, center-based isWithinDistance strict <100, crystals %12 vs -12&7+12, double next()), EnderDragonPart (damage routes to owner.damagePart; isInvulnerableTo gate benign, part never invulnerable): match.

## 07zzm_wither.js vs .decomp (#13644)
Compared WitherEntity (ctor/xp, initGoals priorities+flags, tickMovement damp/homing/yaw, mobTick invuln branch: percent from post-decrement timer, 7.0 explosion at eyeY gated by mobGriefing, heal 10 @age%10; normal branch: side-head loop incl. 10+nextInt(10)/40+nextInt(20) cooldowns, NORMAL||HARD charged build-up `++ > 15`, nextDouble blind shot, canTarget/900/canSee re-check, blockBreakingCooldown 3x3x4 + canDestroy, heal 1 @age%20, percent), getHeadX/Y/Z, getNextAngle, shootSkullAt (1024 event, charged 0.001 only head 0, RNG order), onSummoned (220, 0%, max/3), damage() gates (invul timer, drown, wither/undead attacker, overlay vs arrow, +20 cooldown, +3 charged; in 14j_combat.js), canDestroy, particles' RNG draws, and WitherSkullEntity (drag 0.73/0.95, resist cap 0.8, onEntityHit 8/5 damage, heal 5 on kill, Wither 10s/40s amplifier 1 on NORMAL/HARD, onCollision explosion 1.0 gated by mobGriefing): all match. No bug found; existing checks withercheck, witherinvulncheck, witherheadscheck, witherskullcollidecheck, witherhurtchargecheck, witherchargedresistcheck, witherspawncheck, withersummoncheck pass (118 assertions, 42 breaks caught), plus lockstep-wither*/skull lanes.

## 07zzk_shulker.js vs .decomp (#13641)
Compared ShulkerEntity (tryTeleport RNG order, canStay/isInvalidPosition, findAttachSide, PeekGoal, ShootBulletGoal, TargetPlayerGoal, setPeekAmount, spawnNewShulker, NBT, bounding box/moveEntities) and ShulkerBulletEntity (method_7486 draw order incl. unconditional Direction.random, tick blend/replan, onEntityHit, damage): match. Benign: border test excludes x=-29999984 (one block).
- BUG fixed: `SD.tickOpenProgress` ran in doubles; vanilla's float32 openProgress closes from peek 30 in 6 ticks (JS took 7). Now Math.fround.
- BUG fixed: `Cb.hurt` skipped the `nextInt(4)` teleport roll on a lethal shulker hit (vanilla `damage()` has no isAlive gate), shifting the shared RNG stream.
- Check: tools/shulker13641check.mjs.

## 07zzn_endcrystal.js, 07zzq_elderguardian.js, 07zzr_guardian.js vs .decomp (#13645)
EndCrystalEntity (damage gate, explosion 6.0 only when non-explosive, kill, tick fire, crystalDestroyed), EndCrystalItem.useOnBlock (obsidian/bedrock, 1x2 box, spawn y+1, showBottom false, respawnDragon), ElderGuardianEntity.mobTick (1200/2500/6000/amp 2/min 1200, survival-like, silent flag), GuardianEntity (FireBeamGoal -10/warmup/magic+mob damage, thorns, travel, tickMovement, particles, getPathfindingFavor, target predicate): match. Benign: endCrystalAge starts 0 (cosmetic, ruled); elder mobTick sets the position target before the curse loop (order unobservable).
- BUG fixed: GuardianMoveControl look target used eyeY + dirY; vanilla is eyeY + dirY/len (`$$3 / $$1`). BUG fixed: when the LookControl is not looking at a target the lerp seeds from the new point itself (vanilla), not from the mob position. Check: tools/guardian13645check.mjs (2 breaks caught).

## #13648 — 07zzp_mobvoice.js vs .decomp (getAmbientSound/getHurtSound/getDeathSound/getSoundPitch, ambient interval)
- MATCH: MobEntity.baseTick (nextInt(1000) < chance++, reset -delay), playHurtSound reset, LivingEntity/ZombieVillager/Bat getSoundPitch, Wolf, Cat, PolarBear, Turtle, Enderman, Guardian, Axolotl, Goat, Bat, Zoglin, ZombifiedPiglin, Dolphin, Drowned ambient/hurt/death conditions.
- BUG fixed: FoxEntity.playAmbientSound calls getAmbientSound, and when it is not the screech calls super.playAmbientSound which rolls getAmbientSound again (second 10% night roll). Check: tools/foxambientcheck.mjs.
## 07zzo_portal.js / 07zzs_portal.js / 07zzs2_portalwire.js (#13647)
Compared AreaHelper (ctor, getLowerCorner, getWidth, getHeight/method_30490/30491, validStateInsidePortal, isValid, wasAlreadyValid, createPortal, getOrEmpty/getNewPortal), AbstractFireBlock.onBlockAdded/shouldLightPortalAt, PortalForcer (getPortalRect order/filters, createPortal spiral/validPos/fallback, MOTION_BLOCKING top), BlockLocating, NetherPortalBlock.randomTick/onEntityCollision: match.
- BUG fixed: NetherPortalBlock.getStateForNeighborUpdate was not implemented (AreaHelper.wasAlreadyValid had no caller), so breaking an obsidian frame left the portal blocks standing. Now in B.updateShape (07b_behaviour.js); check portalneighbourcheck (16 scenes, 6 breaks caught).
- BUG fixed: AbstractFireBlock.onBlockAdded now lights portals for soul_fire too (07b changed); portalneighbourcheck scenes fireLights/soul_fireLights (7 breaks caught).
- BUG fixed: landing used the rect centre; now Entity.getTeleportTarget -> AreaHelper.entityPosInPortal + getNetherTeleportTarget (offset within frame, +90 yaw and rotated velocity on axis change) in 07zzs2_portalwire.js (PW.sourcePos/teleportTarget). Check: tools/portallandcheck.mjs (7 breaks caught).

## 07zzo2_scoreboard.js, 07zzo_stats.js vs .decomp (#13646)
- Match: Team defaults/addPlayerToTeam/clearPlayerTeam (Scoreboard.java), ScoreboardPlayerScore.COMPARATOR (score then name compareToIgnoreCase reversed), resetPlayerScore, forEachScore (criterion list; dummy/trigger never driven), EntityPredicates.canBePushedBy team half, PlayerEntity.shouldDamagePlayer, Team.getFormattedName brackets.
- Match: StatHandler.increaseStat saturation at 2^31-1, StatFormatter DEFAULT/DIVIDE_BY_TEN/DISTANCE/TIME thresholds and units, travel/riding stat cm rounding.
- No bug found; nothing to fix. Only benign deviation: DecimalFormat HALF_EVEN is approximated on doubles (differs only on binary-representation ties, not reachable from integer stats).

## #13649 — 07zzq_fishing.js / 07zzq_loom.js vs .decomp (FishingBobberEntity, LoomScreenHandler)
- Loom: 41 BannerPattern ids/order, LOOM_APPLICABLE_COUNT, onButtonClick, onContentChanged selection, updateOutputSlot NBT: match.
- Fishing ctor/velocity, use/reel (damage 5/3/1/2, loot ctx, xp orb draw), tickFishingLogic, isOpenOrWaterAround, removeIfInvalid, onBlockHit: match.
- BUG fixed: hooked entity released when dead/health<=0; vanilla releases only on isRemoved.
- BUG fixed: bobbing `vy -= d*nextFloat()*0.2` drew env.rnd (Math.random live) instead of the bobber's own `this.random`.
- BUG fixed: `velocityRandom` never existed, so the caught-fish dip (onTrackedDataSet vy=-0.4*nextFloat(0.6,1)) and the per-tick `-0.1*f*f` were dead code; now seeded per tick.
- Checks: fishbobber13649check, fishhookcheck (updated).
## #13650 (R13) — 07zzq_rail.js + 07zzr_minecart.js 1-560 vs .decomp
- RailPlacementHelper (computeNeighbors, computeRailShape, updateBlockState, isNeighbor, canConnect), RailShape rotate/mirror, shouldDropRail, onBlockAdded/onStateReplaced: match.
- AbstractMinecartEntity ADJACENT_RAIL table, moveOnRail, moveOffRail, tick (gravity, rail-below lookup, yaw flip, lava): match; the tickNetherPortal omission and the rider-input velocity rebuild are benign/ruled.
- BUG fixed: `Rail.neighborUpdate` dropped a rail with `setBlock(0)`; vanilla `world.removeBlock` leaves the fluid state's block, so a waterlogged rail leaves water. Check: tools/railwaterdropcheck.mjs.
## 07zzr_minecart.js 561-1120 (#13651, R14)
Compared with .decomp TntMinecartEntity, HopperMinecartEntity, FurnaceMinecartEntity (tail), StorageMinecartEntity, HopperBlockEntity.
- TNT tick/explode/dropItems/prime/resistance/NBT: match. Hopper tick cooldown (ORIGIN quirk), canOperate item fallback box: match.
- **BUG fixed**: getInventoryAt entity branch took the first inventory cart; vanilla picks `random.nextInt(size)` (one draw). Fixed in `Mc.canOperate` and `Mc.getInventoryAt`; check `cartpickcheck`.
## R15 (#13652): 07zzt_armorstand.js vs ArmorStandEntity / ArmorStandItem
- slotFromPosition, isSlotDisabled, equip, readNbt/writeNbt field set: match.
- interactAt: BUG fixed. The client's `interactAt` returns CONSUME for every non-marker, non-name_tag, non-spectator click (MinecraftClient.doItemUse stops on isAccepted), so the off hand is only tried when the main hand is a marker stand or holds a name_tag. The engine tried the off hand on every server PASS. Check: armorstandusecheck (10 breaks caught).
- 07zzt_boat.js (BoatEntity) compared with .decomp BoatEntity: Location enum order, checkLocation/getUnderWaterLocation/checkBoatInWater/method_7548/method_7544, fall, damage, bubble column, paddle sounds, interact, NBT Type, dismount: match.
- BUGS fixed (check boataudit13652check, 5 breaks caught): (1) updateVelocity's water-entry branch returns before `yawVelocity *= velocityDecay`; the engine damped it by 0.05 there. (2) removeAllPassengers (ticksUnderwater >= 60) runs before the paddles/move in the same tick; the engine ran it after. (3) velocityDecay / gravity / slipperiness are floats (0.9F, -0.04F widened); updatePaddles uses the MathHelper sine table, not Math.sin; ON_LAND halves field_7714 for a PlayerEntity primary passenger (the engine read a flag nothing set).
- Owed (not fixed here): canAddPassenger uses `isSubmergedIn(water)` (eye-height fluid test), the engine uses location != UNDER_WATER; the tick's entity loop (mobs < 2 passengers auto-ride a boat, pushAwayFrom) is absent; animal passengers' bodyYaw/headYaw +90/270 with two riders.
## 07zzu_sculk.js (#13653) — read against SculkSensorBlock / SculkSensorListener / SculkSensorBlockEntity
- FREQUENCIES: all 45 entries match SculkSensorBlock (scripted compare by event name): match.
- getPower, delay=floor(dist), range 8, 40/1-tick phases, power 0 in cooldown, accepts() (own block_destroy/block_place excluded... see code), one pending event per sensor, comparator, randomDisplayTick draw order: match.
- BUG fixed: setActive/setCooldown play the clicking sounds only `if (!waterlogged)`; MC-Lite played them always. Check: sculksensorcheck §waterlogged (+ break).
- Not verified here: the listener's `shouldActivate` entity-side filters (sneaking tag, ItemEntity occludeVibrationSignals) live in 07zzw_gameevent.js (G.emit), outside this unit.
## R17 line read (#13654): 07zzp_anvil.js, 07zzq_grindstone.js, 07zzq_brewing.js (+ BrewingStandBlockEntity tick/slots in 07c_blockentity.js)
Compared against .decomp AnvilScreenHandler, GrindstoneScreenHandler, BrewingStandBlockEntity, BrewingRecipeRegistry, EnchantmentTarget, EnchantmentHelper.set, PotionUtil.setPotion. Result: no bug.
- Anvil `compute`/`take`: repair loop, combine-damage (12%), per-enchant level/accept/canCombine/rarity cost (book halves, count>1 -> 40), rename, 39 cap, too-expensive, RepairCost next-cost, 12% damage roll order (creative short-circuits before the RNG draw), 1029/1030 events: match. EnchantmentTarget set (wearable = Armor/Elytra/skull/carved pumpkin, vanishable = breakable|wearable|compass): match.
- Grindstone `result`/`transfer`/`grind`/`experience`/slot canInsert: match (book+book keeps only the first book's curses, as vanilla's Stored/Enchantments split does; 5% repair bonus; plain book keeps the custom name; XP = ceil(sum/2)+nextInt(half)).
- Brewing registry rows/craft/hasRecipe (brewregcheck) and the stand tick (fuel 20, 400 ticks, cancel on !canCraft/ingredient change, itemBrewing not persisted so a reload cancels as vanilla, bottle-state sync, getAvailableSlots/isValid/canExtract): match.
Deviations: none found. `left:` for these three files is closed.
