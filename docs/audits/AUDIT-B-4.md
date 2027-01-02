# AUDIT-B-4 — src/07_worldborder_render.js .. 07i_entitylist.js (10 files, 12.0k lines) — #12860

Method: grep -w every `X.name = function` export in the 10 files across src/ and tools/; grep OWED/TODO/FIXME/HACK.

## OWED rows
- `BE.LID_OWED = []` (07c) — empty, zero readers: DELETED with its comment reference.
- `BE.HOPPER_OWED`, `BE.DISPENSER_OWED` — live, asserted by hoppercheck / dispensercheck. Kept.
- `BE.PERSIST_OWED` (07c) — one prose row, no reader anywhere (no check asserts it). Kept as documentation; not a defect of behaviour.
- `Rs.OWED_SOURCES`, `Rs.ANALOG_OWED` (07f), `EL.OWED_STAGE` (07i, now `{}`) — read by redcheck / detectorrailcheck / entlistcheck. Kept.
- No TODO/FIXME/HACK in the 10 files.

## Dead exports (only the definition, grep -w over src/ + tools/) — DELETED
`B.isFluidState`, `B.isPlantStemPart` (07b); `BE.hasLid`, `BE.gatewayEvent` (07c); `Rs.wireConnects`, `Rs.toggleCount`, `Rs.lastTouched`, `Rs.isRepeater`, `Rs.isComparator`, `Rs.__shouldSignal` (07f).
Checked after: build exit 0; redcheck, hoppercheck, dispensercheck, detectorrailcheck, entlistcheck green.

## Dead, NOT deleted (multi-line; tiny)
`BE.dropChunk`, `P.settleAll` (07g), `EL.anvilSound` (07i), `Rs.diodeDelay` (07f). `touched` array in 07f is now write-only.

## left
Line-by-line comparison against .decomp 1.18.2 for all 10 files; duplicate-constant sweep; private-function dead-code sweep; the 4 dead exports above.

## Sweep 2
Deleted the 4 remaining dead exports (grep -w over src/ + tools/ found only the definition): `BE.dropChunk`, `P.settleAll`, `EL.anvilSound` (the anvil sound is played by 07c's world-event path, so it was a duplicate), `Rs.diodeDelay`.
Checked: build exit 0; redcheck, pistoncheck, entlistcheck, hoppercheck, dispensercheck green (57 breaks caught).
left: line-by-line .decomp comparison of the 10 files; duplicate-constant sweep; private-function dead-code sweep; write-only `touched` array in 07f.

## Sweep 3
Private-function sweep (every `function x` / `var x = function` in the 10 files, grep -w count in-file == 1): one hit, `fluidFalling` (07b), deleted (also zero uses in src/ + tools/). `touched` in 07f is NOT write-only (read at the nested-update `slice`); earlier note was wrong.
left: line-by-line .decomp comparison; duplicate-constant sweep.

## Sweep 4
Duplicate-constant sweep (identical top-level-style `var X = [|{|number` lines across the 10 files): only locals (`n = 0`, `out = []`) repeat; no copied constant tables. (`SPECIAL` at 07fn:117 is one definition counted twice.)
left: line-by-line .decomp 1.18.2 comparison of the 10 files (needs its own per-file issues).

## 07b_behaviour.js — .decomp 1.18.2 comparison (#12931, AUDIT-B4a)
Decomp classes compared: `FireBlock` (scheduledTick, trySpreadingFire, getBurnChance, getStateWithAge, canPlaceAt, isRainingAround, registerFlammableBlock arg order), `AbstractFireBlock.getState`, `FlowableFluid` (tryFlow, method_15744, getUpdatedState, getSpread, method_15742, method_15736, method_15740), `WaterFluid`/`LavaFluid` (flow speed 4 / 4-or-2, decrease 1 / 2-or-1, tick rate 5 / 30-or-10).
- **Fire: no divergence.** Rng call order, age step `nextInt(3)/2`, 300/250 odds, humidity -50, the 3x3x6 sweep bound `100+(dy-1)*100`, `(burn+40+3*diff)/(age+30)`, tnt priming, and the ignite/burn column mapping (decomp `burnChances` = first int = `S.ignite`, `spreadChances` = second = `S.burn`) all match. Covered by referee-fire / firerefcheck.
- **Fluid: 2 divergences, FIXED** (`spread`, `spreadDirections`, `slopeDistance`), measured through `B.tick` with the real engine:
  1. `tryFlow` branch structure: a SOURCE (isStill) standing on water/another fluid never spread sideways (port returned after the failed down-flow). Also the "3+ still same-fluid neighbours -> also spread sideways the same tick" rule (method_15740) was absent.
  2. `getSpread` hole search: found holes only up to flowSpeed away; vanilla finds them up to flowSpeed+1 (hole below the neighbour = 0, `method_15742` depth k sees k+1 cells away, recurses while k < speed). The port also let still sources of the same fluid be walked through below depth 1 (vanilla `canFlowThrough` refuses them at every depth).
  Check: `tools/fluidtryflowcheck.mjs` (23 assertions, 4 breaks caught); fluidrefcheck (real-server golden) still green.
- **Ultrawarm lava: FIXED** (LavaFluid.getFlowSpeed/getLevelDecreasePerBlock/getTickRate: 4/1/10 ultrawarm, 2/2/30 else). The port used overworld constants everywhere; now keyed on `NS.Dim.current().ultrawarm`. fluidtryflowcheck: 28 assertions, 7 breaks caught.
- left: `receivesFlow` (collision-shape adjacency; port uses `canFlowInto`), `canFill`'s door/sign/ladder/sugar-cane list vs `replaceable()`, `canBeReplacedWith` of lava for water (heights), `FlowableFluid.getVelocity`; the random-tick rules table (crops, leaves, grass spread, ice, etc.) and `scheduledTick`/`changedInner` of 07b (lines 600-960) were not compared line by line.

- Filed as own issue (parent #12931): `canFill` (FlowableFluid L377: `!material.blocksMovement` minus door/sign/ladder/cane/bubble column, FluidFillable) vs the port's `replaceable()` list, and `receivesFlow` shape adjacency. Compared at source level: the two rule sets differ in structure (torches/buttons/rails are non-blocking in vanilla); the fix needs a per-state sweep through `B.tick`.

## 07c_blockentity.js — .decomp 1.18.2 comparison (#12932, AUDIT-B4b)
Decomp classes compared: `ConduitBlockEntity` (serverTick cadence 40/80, updateActivatingBlocks 3x3x3 water + 42-cell ring ≥16, givePlayersEffects range `n/7*16`, attackHostileEntity 42 threshold / 8-block keep / MAGIC 4), `EndGatewayBlockEntity` (serverTick order, age%2400, tryTeleportingEntity cooldown 100/40, canTeleport, findExitPortalPos/findBestPortalExitPos), `BellBlockEntity` (writeNbt), `ChestLidAnimator`/`ShulkerBoxBlockEntity` lid step 0.1f (already float32, beworldcheck).
- **Conduit: no divergence** (conduitbecheck). Only unported part: the Target UUID re-find on load (client-visual / persistence).
- **Gateway: 3 divergences in the non-exact exit search, FIXED** (`BE.gatewayTeleport`): (1) the result kept the exit's own x/z instead of the x/z of the column that held the best block; (2) bedrock was not excluded (`!isOf(BEDROCK)` when the 4th arg is false) and "full cube" was "any non-air non-fluid" (slabs/fences counted); (3) nothing found returned exit.y+1, vanilla returns the search centre (exit.y+2) then `up()` = exit.y+3. Check: `tools/gatewayexitcheck12932.mjs` (3 breaks caught). endgatewaycheck, conduitbecheck still green.
- **BE.PERSIST_OWED: deleted.** No reader anywhere; its content was stale (mob_spawner is in `BE.FIELDS`; bell `ringing` is transient, BellBlockEntity writes no NBT).
- left: the exit-less gateway path (`setupExitPortalLocation`, owed in #5576), hopper/dispenser/beacon/brewing/furnace tick tables of 07c (lines 700-2200) not compared line by line.
- **Beacon (`BeaconBlockEntity.tick/updateLevel/applyPlayerEffects`, #12932 part 2):** pyramid scan, 80-tick cadence, beam colour mixing, effect range/duration/amplifier, construct_beacon box all match. **1 divergence FIXED:** `BE.beaconTopY` returned the first non-air cell, vanilla uses `getTopY(MOTION_BLOCKING)` (flowers/cobweb/torches do not count); it now uses `Weather.motionTop`. Check: `tools/beacontopcheck12932.mjs` (1 break caught). Unported: `markRemoved` deactivate sound.
- **Brewing stand (`BrewingStandBlockEntity.tick`, #12932 part 3):** blaze fuel 20, brewTime 400, decrement/finish/abort order, fuel use all match line by line; no divergence. Still not compared line by line: hopper, dispenser, furnace tables (filed as remaining in this section).
- **Furnace (`AbstractFurnaceBlockEntity.tick`, #12932 part 4; blast/smoker too):** burn/cook order, `==` completion, cool-by-2, fuel remainder and the blast/smoker `fuel/2` match. **1 divergence FIXED:** the new `cookTimeTotal` was read from the NEXT input after the craft, vanilla reads it before `craftRecipe` consumes slot 0, so a blast furnace/smoker that smelted its last item kept 200 instead of 100. Check: `tools/furnacetotalcheck12932.mjs` (1 break caught; fails on the old code). Hopper/dispenser still not compared line by line (hopper 8-tick cooldown matches `HopperBlockEntity`).

## 07f_redstone.js — .decomp 1.18.2 comparison (#12934, AUDIT-B4d)
Decomp classes compared: `RedstoneTorchBlock` (burnout 60 ticks / 8 toggles / 160 retick, delay 2), `AbstractRedstoneGateBlock.updatePowered` + `RepeaterBlock` (tick priorities field_9315/9313/9310 = -3/-2/-1, delay = 2*delay), `ComparatorBlock` (delay 2, priority HIGH when target not aligned else NORMAL, number-change reschedule), `ObserverBlock` (delay 2 on both edges), `TickPriority` values.
- **No divergence** in those constants, priorities or branch structure (Rs.TORCH_DELAY, BURNOUT_*, PRIO_*, COMPARATOR_DELAY, OBSERVER_DELAY, diodeCheck).
- **`touched` (07f ~929) is not write-only**: it is read by `touched.slice()` in the nested-update path (~1501). Kept.
- **`Rs.OWED_SOURCES`**: every row was already BUILT (only comments remain); the object is empty and stays as the closed-set anchor for redcheck/stagecheck. No issue needed.
- **`Rs.ANALOG_OWED`**: no `'owed'` rows existed in the analog table; constant and KIND entry deleted (id 7 left unused), redcheck's counter simplified.
- left: wire/dust power propagation (`RedstoneWireBlock`), piston push limit/moving-block, pressure plates, button/lever durations, daylight detector, tripwire not compared line by line.

## 07e_loot.js — .decomp 1.18.2 comparison (#12933, AUDIT-B4c)
Decomp classes compared: `UniformLootNumberProvider`, `BinomialLootNumberProvider` (nextInt/nextFloat), `ApplyBonusLootFunction` (ore_drops, uniform_bonus_count, binomial_with_bonus_count), `ExplosionDecayLootFunction`, `LootingEnchantLootFunction`, `SetDamageLootFunction`, `SetCountLootFunction`, `LimitCountLootFunction`/`BoundedIntUnaryOperator`, `EnchantRandomlyLootFunction`, `SetStewEffectLootFunction`.
- **No divergence:** number providers, apply_bonus formulas and rng order, explosion_decay, looting_enchant (round, limit), set_damage, limit_count.
- **2 divergences FIXED:** (1) `set_stew_effect` applied to any item and stored the raw duration; vanilla acts only on `suspicious_stew` and multiplies the drawn seconds by 20 unless the effect is instant. (2) `enchant_randomly` read the non-existent `NS.Ench.maxLevel`, so every level was 1; and an empty `enchantments` list did nothing, vanilla picks among all random-selectable enchantments acceptable for the item (a book accepts all). Now uses `EnchHelper.ENCH`. Check: `tools/lootaudit12933check.mjs` (4 breaks caught); lootfunctioncheck corrected (it asserted the old duration on a book).
- Dead code removed: the first of two `numberF` definitions (shadowed).
- left: loot conditions (07e lines 335-500), entry/pool expansion and quality/luck weighting not compared line by line.

## 07_worldborder_render.js, 07d_mining.js, 07fn_noteblock.js, 07h_entities.js — .decomp 1.18.2 comparison (#12937, AUDIT-B4g)
Decomp classes compared: `WorldRenderer.renderWorldBorder` (cull test, alpha `pow(1-d/D,4)`, wall loops, u/v signs, scroll `ms%3000/3000`), `WorldBorderStage` colours, `GameRenderer.method_32796`; `PlayerEntity.getBlockBreakingSpeed`/`canHarvest`, `AbstractBlock.calcBlockBreakingDelta`, `StatusEffectUtil.hasHaste/getHasteAmplifier`, `PlayerInventory.getBlockBreakingSpeed`; `NoteBlock` (playNote, onUse, onBlockBreakStart, onSyncedBlockEvent: pitch, volume 3.0, RECORDS, particle at y+1.2) and `Instrument.fromBlockState`; `DefaultAttributeRegistry`/`ZombieEntity.createZombieAttributes`/`EntityAttributes` for the armor column of 07h.
- **07_worldborder_render: 2 divergences FIXED.** (1) The far plane was a constant 256; vanilla `method_32796` = viewDistance(blocks)*4 (512 at 8 chunks), which sets both the wall half-height and the v tiling of the forcefield. Now `WorldBorderRender.farPlane(vd)`. (2) The WebGL2 draw blended SRC_ALPHA/ONE_MINUS_SRC_ALPHA; vanilla is `blendFuncSeparate(SRC_ALPHA, ONE, ONE, ZERO)` (additive). Check: `tools/borderrendercheck.mjs` (40 assertions, 9 breaks caught, 2 new). Not ported: polygon offset -3, depthMask(fabulous only).
- **07d_mining: no divergence.** Efficiency adds `e*e+1` only when speed>1 and a held item, haste `1+(amp+1)*0.2`, fatigue 0.3/0.09/0.0027/8.1E-4, /5 in water without aqua affinity, /5 airborne, 30 vs 100, hardness -1 -> 0; `P.syncMiningEffects` takes the larger of haste/conduit power like `getHasteAmplifier`. Float32 chain matches.
- **07fn_noteblock: no divergence** in the playNote air-above rule, cycle 0..24, punch without change, pitch `2^((n-12)/12)`, volume, particle position/velocity, stat ids, instrument precedence (special blocks are disjoint, material lists pinned to the tsv by noteblockcheck).
- **07h_entities: no divergence found in logic** (table is bytecode-extracted). Note: `Ent.attrsOf(zombie|husk|drowned|zombie_villager|zombified_piglin).armor` is 0 while vanilla `createZombieAttributes` has armor 2; the 2 lives in `Eq.MOB_BASE_ARMOR` (07y) and 14j adds the Ent column on top, so filling Ent.ARMOR would double count. Left as is deliberately.
## 07i_entitylist.js — .decomp 1.18.2 comparison (#12936, AUDIT-B4f)
Decomp classes compared: `ItemEntity` (tick order: pickupDelay countdown skipping 32767, merge cadence 2 if the block cell changed else 40 by `age`, `canMerge` = alive/not never-pickup/itemAge≠-32768/<6000/not full, `tryMerge` owner + NBT + sum ≤ max, smaller-absorbed-into-larger with tie going to the other entity, `pickupDelay=max`, `itemAge=min`, `expand(0.5,0,0.5)` box, discard at itemAge ≥ 6000).
- **No divergence** in `EL.tickItem` / `isMergable` / `canMerge` / `mergeNear` constants and branches (ITEM_LIFETIME 6000, PICKUP_NEVER 32767, MERGE_BOX 0.5, MOVED 2 / RESTING 40).
- **`EL.OWED_STAGE`: struck.** It was `{}` with no reader but four checks that asserted its absence; removed, `entlistcheck` now asserts `EL.owed()` is empty and the property is gone.
- **Also compared:** `ItemEntity.tick` motion step: gravity -0.04, 0.98 drag, slipperiness*0.98 on ground, -0.5 bounce, rest-skip `(age+id)%4`, water 0.99F / lava 0.95F buoyancy with the `+5e-4F while vy<0.06F` term. No divergence in the numbers.
- **1 divergence FIXED:** the buoyancy trigger. Vanilla is `isTouchingWater && fluidHeight(water) > eyeHeight - 0.11111111F` (= 0.1014 for an item); the port tested whether the block at the item's EYE (y+0.2125) was water, so a stack dipping 0.10-0.21 into a surface (a lone source's top is 8/9) fell instead of floating. Now uses `Ph.fluidHeightOf` against the float threshold, for water and lava. Check: `tools/itembuoyancycheck.mjs` (surface-dip section; 12 checks, anti-vacuity lines).
- **Also compared (no divergence):** `ItemEntity.damage` (explosive nether star, `Item.damage` fire-proof set = ancient debris, netherite block/ingot/scrap/tools/armour, `(int)(health - amount)`, discard at <= 0).
- **Also compared (no divergence in behaviour): `FallingBlockEntity.tick` / `handleFallDamage`** vs `EL.tickFallingBlock`: gravity ordering, 0.98 drag, `(0.7,-0.5,0.7)` bounce only on landing, concrete-powder raycast when v^2 > 1, `canReplace && canPlaceAt && !fall` landing test, despawn at `timeFalling > 100` out of world or `> 600`, doEntityDrops gating, `ceil(d-1)`/`min(floor(n*amount),max)` damage, anvil damage chance `0.05+n*0.05` and anvil->chipped->damaged->destroyed. 1 divergence FIXED: the waterlogged flag on landing was set for any `water` block; vanilla needs the still-water fluid (source, level 0), so flowing water no longer waterlogs. Check: `fallingblockcheck` section 8 (fails with the fix reverted).
- left: mob tick order (`EL.tickMob`), void/air/hazard tables (07i lines 1775-2440 and 2571-2988) not compared line by line.

## 07g_piston.js — .decomp 1.18.2 comparison (#12935, AUDIT-B4e)
Decomp classes compared: `PistonHandler` (calculatePush, tryMove incl. 12 limit and sticky backward walk, setMovedBlocks reorder, tryMoveAdjacentBlock, isAdjacentBlockStuck slime/honey rule), `PistonBlock` (isMovable incl. obsidian/crying obsidian/respawn anchor, hardness -1, PUSH_ONLY, block entity; tryMove/shouldExtend quasi-connectivity; onSyncedBlockEvent types 0/1/2 incl. sticky pull conditions; move write order), `PistonBlockEntity` (tick 0.5 step, lastProgress landing, finish()), `PistonBehavior` table (R.push: glazed terracotta is the only PUSH_ONLY, no IGNORE block).
- **No divergence:** resolver (limit 12, branch order, DESTROY only when extending), isMovable, shouldExtend, event types and the type-2 quick-pulse rule, moveBlocks write order, 0.5 progress step.
- **1 divergence FIXED:** `PistonBlockEntity.finish()` (early finish called from `onSyncedBlockEvent`) does nothing when `lastProgress >= 1` and, for a SOURCE entity (a piston head/retracted base), sets AIR instead of the carried block. The port's `finishMoving` always placed the carried block, so a sticky piston retracting beside another piston's still-extending head left a stray `piston_head`. `finishMoving(x,y,z,early)` now follows vanilla; the natural tick landing is unchanged. Check: `tools/pistonfinish12935check.mjs` (3 breaks caught).
- left: `Block.postProcessState`/waterlogged strip on landing; the head-cell `removeBlock` is guarded by `piston_head` in the port (vanilla removes whatever is there); entity pushing maths (#6735).

## #13432 piston landing (07g_piston.js vs PistonBlockEntity.tick/finish, PistonBlock.onSyncedBlockEvent)
- bug (fixed): landing placed the carried state raw; vanilla runs `Block.postProcessState` (6 neighbour updateShape calls, order W,E,N,S,D,U), tick() strips `waterlogged` (flags 67), early `finish()` keeps it. Check `pistonland13432check` (3 breaks caught).
- bug (fixed): retract's head-cell `removeBlock(pos,false)` was guarded by piston_head; now removes whatever is there (leaves water if the cell held it). The guard in `moveBlocks` (`isOf(PISTON_HEAD)`) matches vanilla.
- pushEntities vs PistonBlockEntity.pushEntities/moveEntity/push/moveEntitiesInHoneyBlock/getIntersectionSize/offsetHeadBox: match (area = stretch∪box, slime velocity axis + ServerPlayer skip, per-box intersection, +0.01, push-back, honey box 1.5000000999999998).
- bug (fixed): `getHeadBlockState` sets `SHORT = progress > 0.25F` on the retracting head used for the collision shape; port left the default. Check `pistonland13432check` (now 4 breaks caught).
- benign: `field_12205` (piston-direction collision filter in getCollisionShape) is not modelled in Physics.move; the 0.51 clamp is.

## 07c_blockentity.js — hopper, dropper, dispenser ticks vs .decomp 1.18.2 (#14747, AUDIT-B4h)
Classes: `HopperBlockEntity` (serverTick, insertAndExtract, insert, extract x3, transfer x2, getInventoryAt, onEntityCollided, canMergeItems), `HopperBlock.updateEnabled`, `DispenserBlockEntity.chooseNonEmptySlot`, `DispenserBlock.dispense`, `DropperBlock.dispense`, `ComposterBlock` inventories, `ChestBlock` INVENTORY_RETRIEVER, furnace / shulker `canInsert` and `canExtract`.
- **Match:** decrement-then-test cooldown, 8 ticks, 7 for a later-ticking hopper pair, insert before extract, isEmpty/isFull gates, ENABLED from power, per-face slots of furnace and brewing stand, furnace DOWN extraction, composter level 8 bone meal, slot choice (same uniform reservoir), dropper keeps the item on a full target.
- **Bugs FIXED** (`tools/hopperxfercheck14747.mjs`, 16 assertions fail on the old code): (1) every move (push, pull, item pickup, minecart, dropper insert, dropper/dispenser throw) lost damage and tag; (2) shulker box accepted shulker boxes; (3) ender chest was a hopper target; (4) a sideways hopper/dropper fed a composter; a composter above did not block item pickup; (5) item pickup ignored the inside-then-above box order; (6) fuel slot merged a second empty bucket; (7) a double chest was only its one half; (8) an unopened loot container was not rolled by hopper/dropper/dispenser; (9) an empty dropper emitted `dispense_fail`.
- Not ported: minecart cargo cells keep `d` only until the cart is saved (cart NBT format, 07zzr); item entities carry no bucket-mob data; comparator updates are redstone scope.
- Beacon was compared in #12932.

## 07f_redstone.js wire — .decomp 1.18.2 comparison (#14748, AUDIT-B4i)
`RedstoneWireBlock` against the port:
- `getPlacementState` (both), `getDefaultWireState` -> `wirePlace`/`wireShape`: match.
- `getRenderConnectionType`, `connectsTo` -> `wireRender`/`connectsToRedstone`: match.
- `getStateForNeighborUpdate` -> `wireNeighbourShape`: match. `prepare` -> `wirePrepare`: match (only wire is asked; no other answer can change there).
- `getWeakRedstonePower`/`getStrongRedstonePower`, `wiresGivePower` -> `signal`/`directSignal` wire branches, `shouldSignal`: match.
- `getReceivedRedstonePower`/`increasePower` -> `wireTarget`: match (strong-through-conductor, climb, step-down, -1 decay).
- `onUse`/`updateForNewState` -> `wireUse` + 14l `mayBuild`: match.
- `update`/`onBlockAdded`/`onStateReplaced`/`updateOffsetNeighbors` -> `updateWires`: **bug, FIXED.** The queue was seeded only with the changed cell, the cells above/below and the horizontal ring, so dust on the far side or beside a block a lever/torch strongly powers never changed. It now seeds every cell within Manhattan 2. Check: `tools/wirereachcheck.mjs` (4 breaks caught; fails on the old code).
- Deviation kept (declared in `updateWires`): an iterative fixpoint queue instead of vanilla's recursive `updateNeighborsAlways` order. Settled power is the same; update order (observer/piston timing quirks) can differ.
- left: piston push limit/moving-block, pressure plates, button/lever durations, daylight detector, tripwire not compared line by line.
## #14749 power sources vs .decomp 1.18.2 (07f_redstone.js, 14l_use.js; AUDIT-B4j)
| Function | Port | Result |
|---|---|---|
| AbstractPressurePlateBlock scheduledTick / onEntityCollision / updatePlateState, rates 20/10, click and game events | `Use.plateTick`, `entityCollide`, `updatePlate`, `Use.CLICK` | match |
| PressurePlateBlock / WeightedPressurePlateBlock getRedstoneOutput (rules, canAvoidTraps = bat, weights, ceil) | `Use.plateSense` | match |
| plate / button / lever weak and strong power, attached direction | `Rs.signal`, `Rs.directSignal`, `Rs.attachedDir` | match |
| AbstractButtonBlock onUse / powerOn / scheduledTick / tryPowerWithProjectiles, 30/20 ticks, sounds | `Use.blockUse`, `buttonTick`, `tryPowerWithProjectiles` | match |
| LeverBlock onUse / togglePower | `Use.blockUse` | match (particles are render-only) |
| DaylightDetectorBlock updateState, 20-tick ticker | `Rs.updateDaylightDetector`, `daylightSignal`, 07c | match |
| DaylightDetectorBlock onUse | `Use.blockUse` | bug fixed: power was not recomputed until the next 20-tick pass |
| DaylightDetector / Target / SculkSensor strong power (no override) | `Rs.directSignal` | bug fixed: all three strongly powered the block below |
| TripwireBlock shouldConnectTo / getPlacementState / getStateForNeighborUpdate | `B.updateShape` | bug fixed: string never set north/east/south/west |
| TripwireBlock onBreak (shears set DISARMED) | `P.breakBlock` | bug fixed: missing, shears fired the hooks |
| TripwireBlock update / updatePowered / scheduledTick / onStateReplaced | `stringUpdate`, `stringPowered`, `tripwireTick`, `tripwireChanged` | match |
| TripwireHookBlock update / playSound / scheduledTick / onStateReplaced / power | `Use.hookUpdate`, `hookSound`, `tripwireChanged` | match |
| support rules (canPlaceAt) for plate, button, lever, hook | `W.canSurvive` rules 2 / 5 / 10 | present (table from the jar, not re-compared here) |
| Block.postProcessState / waterlogged strip on piston landing | 07g | done in #13432 |

Check: `tools/powersrc14749check.mjs` (4 breaks caught).
## 07e_loot.js — conditions, entry expansion, luck weighting vs .decomp 1.18.2 (#14750, AUDIT-B4k)
Per class (`L.*` through `Loot.rollTable`):
- `LootPool.supplyOnce` / `LeafEntry.Choice.getWeight` — **bug, fixed**: composite entries were one choice with their own weight; vanilla adds each passing leaf as its own choice (leaf weight and quality). `group` emitted every child (vanilla picks one), `alternatives` ignored leaf weights. A single live choice now draws nothing (was `nextInt` when the pool had 2+ entries).
- `TagEntry.grow` (`item_choice`) — **bug, fixed**: one choice per item, not one choice then a second draw.
- `CombinedEntry`/`AlternativeEntry`/`GroupEntry`/`SequenceEntry` success rules — match (yarn's `SequenceEntry` class is the `group` id).
- `LootTableEntry`, `ItemEntry`, `DynamicEntry` (now through entry functions, was skipped), `EmptyEntry`, `TagEntry` expand:false — match.
- `LootPool.addGeneratedLoot` / `LootTable.generateUnprocessedLoot` — **bug, fixed**: pool and table functions ran after all rolls; vanilla runs them per stack before the next roll (rng order). `bonus_rolls` now drawn with `nextFloat`.
- Number providers — **bug, fixed**: uniform with min>=max drew a number; non-integer constants were not rounded (`nextInt` = `Math.round`) in rolls, set_count, value_check, BoundedIntUnaryOperator.
- Conditions: survives_explosion, table_bonus, random_chance(_with_looting), inverted, killed_by_player, reference, entity_scores, time_check, weather_check, entity_properties (flags.is_on_fire, type, fishing_hook) — match. **Bugs fixed**: `alternative` with no terms was true; `match_tool` enchantment with only `levels.max` passed without the enchantment; `block_state_property` passed with no blockName and ignored {min,max} ranges; `damage_source_properties` passed with no source.
- Check: `tools/lootpoolcheck14750.mjs` (13 assertions, all 13 fail on the old code). lootentrycheck's `group` assertion was wrong and is corrected.
- No shipped 1.18.2 table has a composite entry beside another in one pool, so block/mob drops change only where rng order is involved.
- Not ported / benign: `ItemPredicate` count/durability/nbt/potion and the other `EntityPredicate`/`LocationPredicate` fields (no shipped table uses them; datapack predicates only); entity death loot gets no player luck (no shipped entity table has quality or bonus_rolls); drops are merged by item where vanilla emits separate stacks.
left (07e): nothing in conditions / expansion / weighting.
## 07i_entitylist.js — mob tick order and void / air / hazard tables vs .decomp 1.18.2 (#14751, AUDIT-B4l)
Compared: `EL.tickMob`, `tickInVoid`/`voidY`, `tickMobAir`/`BREATHES_WATER`, `tickHazards`, `tickSteppedOn`, `tickCactus`, `pushAround`, `suffocate`, `Cb.tickEntity` against `Entity.baseTick`, `LivingEntity.baseTick`/`tickMovement`/`tickCramming`/`isInsideWall`, `MobEntity.baseTick`/`tickMovement`.
- **Match:** void depth 64 and 4.0 OUT_OF_WORLD (non-living discard); air -1 / +4 / -20 -> DROWN 2; canBreatheInWater set (undead, water creatures, guardian, turtle, dolphin, axolotl; iron golem identity); fire / campfire / wither rose / magma / cactus / sweet berry (14l) / freeze (140, every 40, x5 extra types); cramming count, roll and 6 damage; travel before push before hurtByWater; loot pickup after tickMovement.
- **Bugs FIXED** (`tools/mobtickorder14751check.mjs`): (1) in-wall damage ran after travel, vanilla runs it in baseTick (HurtTime 9 on the hit tick); (2) it sampled height*0.85, not the mob's eye height; soul sand / farmland / dirt path never suffocated; dragon (noClip) and sleepers were not excluded; (3) hurtTime/invulnerableTime counted down before ON_FIRE (HurtTime 10 vs 9); effects now tick after the countdown; (4) sun ignition damaged on the same tick; (5) the 0.003 velocity snap applied only to no-AI living entities (avoid/panic referees stay green).
- `suffocatelockstepcheck`'s reference used height*0.85 and an unscaled "baby"; it now uses the .decomp eye heights (baby head cell y 0).
- Deviations left: lava / in-wall / drown hits landing after the countdown (fixed in #14920); freezing counter updates before travel, not after; a mob passenger is not dismounted underwater.

## 07b random / scheduled ticks and `changed` vs .decomp 1.18.2 (#14908, AUDIT-B4m)
Compared: `LeavesBlock`, `SpreadableBlock`, `NyliumBlock`, `FarmlandBlock`, `IceBlock`, `FrostedIceBlock`, `SnowBlock`, `CropBlock`, `StemBlock`, `AttachedStemBlock`, `SaplingBlock`, `NetherWartBlock`, `SugarCaneBlock`, `CactusBlock`, `ScaffoldingBlock`, `MagmaBlock`, `LavaFluid.onRandomTick`.
- **Match:** leaves (random and scheduled), crops / stems / beetroot gates and odds, nether wart, cane and cactus growth, snow melt, frosted ice, farmland moisture, sapling, scaffolding distance. MagmaBlock's randomTick is sound and particles under water only.
- **Fixed** (`tools/rtick14908check.mjs`, 10 breaks caught): (1) lava had no random tick, so it never lit fires; (2) crimson / warped nylium never decayed; (3) podzol spread and died like grass; (4) grass survived under lava and waterlogged blocks; (5) grass spread onto dirt under flowing water; a spread block under `snow_block` / powder snow was marked snowy; (6) ice and frosted ice left water in ultrawarm dimensions; (7) attached pumpkin / melon stems never reverted to age 7 when the gourd went, so they never fruited again; (8) waterlogged scaffolding never ran its scheduled tick.
- left: the single scheduled-tick queue was split into block and fluid queues in #14916; farmland drying to dirt does not push entities up (`setToDirt`); `VineBlock`, `ChorusFlowerBlock`, bamboo, cocoa, berry, mushroom, budding amethyst and plant-stem rules were ported from .decomp earlier and were not re-read here.
