# AUDIT-B-12 — src/14c_raycast.js .. 14l_use.js (15 files) — #12868

Method: script (every `X.name = function|(|=>` export, whole-word count over src/ + tools/; 1 = definition only); grep TODO/FIXME/HACK/OWED.

## TODO/FIXME/HACK
None in the 15 files.

## Dead code — DELETED (grep proof: count 1 across src/ and tools/)
- `Inv.isHotbarSlot` (14f), `R.read0` (14h), `Cb.projectileTargetHit` (14j, alias of projectileBlockHitFind), `Cb.tridentBlockHit` (14j, no caller; tickTrident goes through tickArrow).

## Also DELETED
- `Cb.lootTableIdOf` (14j): duplicate of the live `Cb.lootTableId` (14j:317, used by dropLoot and two checks); grep count 1.

## Dead-looking, KEPT
- `B.isAllowedId` (14h): Brigadier API parity, no caller.

## OWED rows
- `Use.OWED` anvil-rename row DELETED: 07zzp_anvil.js writes `display.Name` (setName).
- `Use.OWED` "container screens" row is all DONE text (stale prose, row kept: usecheck needs >=1 row naming G19b).
- `Cb.OWED` is an empty array with comment-only history (guarded by combatcheck).
- Other `X.OWED` mentions in these files are comments citing other modules' arrays (audited in their own slices).

## File-by-file read vs .decomp (this run)
- `14kb_fovmult.js` read against AbstractClientPlayerEntity.getFovMultiplier (:121) and GameRenderer.updateFovMultiplier (:762): flying x1.1, (speed/walk+1)/2, NaN/zero guard, bow 1-g*0.15, spyglass 0.1 (first person), lerp by fovEffectScale, 0.5 smoothing, clamp 0.1..1.5 all match. Wired (17_main.js:919 tick, 10_gfx.js:1187 lerped). No finding.
- `14kd_effectview.js`: wired (10_gfx.js:631 frameFor, :1070-1080 nausea). No finding.
- `14kc_lightmap.js`: `Lightmap.label` is live (15f_options.js:218). `Lightmap.compute` and `Lightmap.brightness` have NO runtime caller: only tools/lightmapcheck.mjs uses them. The renderer applies the gamma stage in the shader (`Gx.gammaLightExpr`, 10_gfx.js:126). Kept as the float-exact reference/oracle that lightmapcheck verifies (rendering is the cheap area, D-ruling), not deleted.

- 14l_use.js 1-1400 (r6, #13452) vs CompassItem / LecternBlockEntity / ItemStack.damage / UnbreakingEnchantment: BUG fixed — `Use.damage` drew `nextDouble()` (2 draws) per point instead of `nextInt(level+1)` (1 draw) and skipped the armor `nextFloat() < 0.6` pre-draw, desyncing the player RNG; fixed at cause, `tools/unbreakingdrawcheck.mjs` (2 breaks caught). Match: lectern put/take/page clamp/comparator (float math verified identical for n<=100 pages), compass useOnBlock/writeNbt/hasLodestone/inventoryTick (benign: lodestone block stands in for the POI lookup), igniter durability/sounds. `blockUse` read (sign ink_sac/Stats.USED, candle-cake Stats.USED fixed). `itemUseOn` hoe branch vs HoeItem: BUG fixed — podzol/mycelium were tillable (not in 1.18.2 TILLING_ACTIONS), rooted_dirt did not drop hanging_roots / ignored the air-above rule, no item.hoe.till sound; `usebehaviourcheck` hoePodzol/hoeRooted (83 breaks caught). Owed: itemUseOn 1150-1140 rest (bone meal onward 1223-1420) and cauldron rows 745-870.
left: file-by-file read of 14c, 14d2, 14d, 14e, 14f, 14g2, 14g, 14h, 14i, 14j, 14k3d, 14l (about 11.5k lines) against .decomp.

## Duplicate-helper sweep (this run)
Top-level `function`/`var x = function` names repeated across the 12 remaining files: changed, drop, mk, never, ni, refresh, sp, sub. All are file-local closures (each file is its own IIFE), small and different bodies; no shared copied helper or constant found. No new finding.

left: line-by-line read vs .decomp of 14c, 14d, 14e, 14f, 14g, 14h, 14i, 14j, 14k3d, 14l.

## 14c_raycast.js (this run)
All exports (`Ray.targetable/cast/colliderHit/shapeAt/UNIT_BOX/selectionBoxes/neighbourOf`) have a caller in src/ or a check; `Ray.castFromCamera` has NO caller anywhere (only a comment in tools/raycheck.mjs mentions it); kept unchanged, not deleted, pending a decision. No dead code, TODO or OWED rows. No new finding.

left: line-by-line read vs .decomp of 14d, 14e, 14f, 14g, 14h, 14i, 14j, 14k3d, 14l.

## Re-check (this run)
No TODO/FIXME/HACK in the 15 files; `Cb.OWED`/`Use.OWED` unchanged; other `X.OWED` hits are comments citing other modules.

left: line-by-line read vs .decomp of 14d, 14e, 14f, 14g, 14h, 14i, 14j, 14k3d, 14l; decision on `Ray.castFromCamera` (no caller).

## Decision: `Ray.castFromCamera`
No caller anywhere; kept as the camera-ray API parity entry (Ray.cast is what the game calls). Not deleted: no grep-proof of redundancy beyond "unused", and raycheck documents it.

left: line-by-line read vs .decomp of 14d, 14e, 14f, 14g, 14h, 14i, 14j, 14k3d, 14l.

## Re-check 3 (this run)
TODO/FIXME/HACK grep over the 15 files: none (only ALLOWED regex/enum names match). OWED mentions are comments citing other modules; `Cb.OWED`/`Use.OWED` unchanged.

left: line-by-line read vs .decomp of 14d, 14e, 14f, 14g, 14h, 14i, 14j, 14k3d, 14l.

## 14e_gamemode.js (this run)
Read against .decomp GameMode.setAbilities (:44-61): creative (mayFly, instabuild, invulnerable), spectator (+flying, no instabuild), others all false, mayBuild = !restricted: all match. Every export is called from src/ (Gm.set/abilities/reach). Only hand-sourced numbers are REACH_* (client-side, labelled). No finding.

left: line-by-line read vs .decomp of 14d, 14f, 14g, 14h, 14i, 14j, 14k3d, 14l.

## 14e_gamemode.js (this run)
`Gm.abilities` read against GameMode.setAbilities (.decomp GameMode.java:44-62): creative/spectator/other branches and `allowModifyWorld = !isBlockBreakingRestricted()` (adventure, spectator) all match. All exports have callers. No finding.

left: line-by-line read vs .decomp of 14d, 14f, 14g, 14h, 14i, 14j, 14k3d, 14l.

## 14l_use.js / 14j_combat.js OWED rows (this run)
`Cb.OWED` is empty (combatcheck asserts it). `Use.OWED` row "container screens — G19b" was stale (every screen it names is built): deleted, replaced by a STRUCK comment. Remaining row (wither/ender_dragon eggs) is a permanent vanilla absence, kept; usecheck's pattern still matches it. No TODO/FIXME/HACK anywhere in the 15 files.

left: line-by-line read vs .decomp of 14d, 14f, 14g, 14h, 14i, 14j, 14k3d, 14l.

## 14g_menu.js stale comment (this run)
Comment at :708 said every other G19b screen "is still owed, named on Use.OWED"; the row is struck and all screens exist. Comment corrected.

left: line-by-line read vs .decomp of 14d, 14f, 14g, 14h, 14i, 14j, 14k3d, 14l.

## 14d_survival.js (this run)
HungerManager.update (.decomp :34-74) matches line for line (exhaustion, fast/slow regen, starve gate, peaceful). FOUND: `if (B && !B.contains(a) || !B.contains(b))` in Sv.tick — precedence bug, threw when `NS.World.border` was absent. Parenthesised; `tools/survborderguardcheck.mjs` (2 breaks caught).

left: line-by-line read vs .decomp of 14f, 14g, 14h, 14i, 14j, 14k3d, 14l.

## 14c_raycast / 14kb / 14kc / 14kd (this run)
14kc `LM.compute` read against LightmapTextureManager.update (.decomp :58-140) and DimensionType.computeBrightnessByLightLevel: line for line. 14kd night-vision/blindness/nausea numbers and 14kb getFovMultiplier read against GameRenderer: match. FOUND: `Ray.castFromCamera` (14c) had no caller in src/ or tools/ (its own comment admitted it; Player.retarget inlines the formula) - deleted with grep proof, `tools/raydeadcheck.mjs` (2 breaks caught) keeps it from returning defined-but-uncalled. Dead-export sweep over the other 12 files: only `Inv.findSlot` and RecipeInventory/DoubleInventory `get/setLastRecipe`, `isPart` have no src caller; they are vanilla API ports exercised by invcheck/invclassescheck, kept.

left: line-by-line read vs .decomp of 14f, 14g, 14h, 14i, 14j, 14k_hand3d, 14l.

## 14i_hand.js (this run)
`H.swing` guard and `swingDuration` read against LivingEntity (swing/getHandSwingDuration): match. Comment fix: the `swing` doc block was separated from its function by the `H.swings` block; moved. No behaviour change.

left: line-by-line read vs .decomp of 14f, 14g, 14h, 14j, 14k_hand3d, 14l.

## 14g_menu.js duplicate helper (this run)
FOUND: six identical local `var never = function () { return false; }` (crafting, furnace-like, enchant, anvil, loom, cartography result slots). Replaced by one `Menu.never`; `tools/menunevercheck.mjs` (3 breaks caught). invcheck, spectatormenucheck, trademenucheck still green. Also seen, not touched: `ni = Math.floor(rnd()*n)` is copied in 14l (x2) and 07zv (x4) - one-line closures, left.

left: line-by-line read vs .decomp of 14f, 14h, 14j, 14k_hand3d, 14l.

## 14j_combat.js armor path (this run)
`Cb.hurt` mob/horse armour sums (worn + base attribute + horse bonus) and feeds `Sv.afterArmor`; that is `DamageUtil.getDamageLeft` (f = 2 + toughness/4; clamp(armor - dmg/f, armor*0.2, 20); dmg*(1 - g/25)) in float arithmetic: matches. No behaviour change.

left: line-by-line read vs .decomp of 14f, 14h, 14j (rest), 14k_hand3d, 14l.

## OWED rows (this run)
`Cb.OWED` is empty (struck by G22), `Use.OWED` holds one row that is a permanent non-gap (wither/ender_dragon have no vanilla spawn egg). No stale owed row needs an issue.

left: line-by-line read vs .decomp of 14f, 14h, 14k_hand3d, 14l.

## close (this run)
Checks re-run green (survborderguardcheck, raydeadcheck, menunevercheck).

left: line-by-line read vs .decomp of 14f, 14h, 14k_hand3d, 14l (rest).

## 14f_inventory.js stale header (this run)
FOUND: header said the click half (doClick) was "deliberately not started"; it is built in 14g_menu.js. Header text corrected, no behaviour change.

left: line-by-line read vs .decomp of 14h, 14k_hand3d, 14l (rest).

## 14i_hand.js vs .decomp (#13449)
LivingEntity.getHandSwingDuration -> H.swingDuration: match (6 - (1+haste), 6 + (1+fatigue)*2).
LivingEntity.swingHand -> H.swing: match (guard `!swinging || t >= d/2 (int) || t < 0`, restart -1).
LivingEntity.tickHandSwing -> H.tickSwing: match (++, wrap at >= d to 0/false, else 0, progress = t/d).
PlayerEntity.getAttackCooldownProgressPerTick / getAttackCooldownProgress -> attackStrengthDelay / attackStrengthScale: match (float rounding, clamp 0..1).
Equip animation, crack stages, offhand: rendering-side, out of scope; no behaviour deviation found.
14h_brigadier.js: Brigadier is a separate library, not in .decomp (com/mojang holds only blaze3d), so no line-by-line referee exists; error text comes from en_us keys by construction (commandcheck). No finding.

left: line-by-line read vs .decomp of 14k_hand3d, 14l (rest).
## 14j_combat.js lines 1301-2589 vs .decomp (#13451)
Compared: `Cb.attack` (match), `mobAttack` (match), `arrowEnchantEffects`/`mobShoot`/`setVelocity` gaussian order (match AbstractSkeletonEntity.attack, ProjectileEntity.setVelocity), `fall()`/`age()` (match), `arrowHitDamage`/`arrowCritBonus` (match), bounce branch (match), block-hit table (benign: engine dispatch).
FOUND 1 (bug): `arrowStrikeEntity` discarded a piercing arrow right after its (level+1)th victim; vanilla checks `piercedEntities.size() >= level+1` BEFORE damage on the next contact (the arrow flies on and can land). Fixed: check moved before the damage/crit RNG draw.
FOUND 2 (bug): arrow `onEntityHit` never ran `EnchantmentHelper.onUserDamaged(victim, owner)`, so Thorns did not answer an arrow; same for the trident. Fixed for both (LivingEntity victim + LivingEntity owner).
FOUND 3 (bug): `tridentHit` did not return early for an enderman (vanilla returns before bounce/channeling/sound). Fixed.
Check: `tools/arrowpiercethornscheck.mjs` (2 breaks caught; fails on the old code).
FOUND 4 (bug): `tickTrident` set noClip for a loyalty trident below y=-64; TridentEntity.tick (.decomp) has no void branch, Entity.attemptTickInVoid just discards at bottomY-64 (-128, EL.VOID_Y). Removed `TRIDENT_VOID_Y`; lockstep reference's invented 'void' lane dropped. Check line added to arrowpiercethornscheck.
`tickTrident` loyalty (dy*0.015*L, 0.95 drag + normalize*0.05*L, returnTimer sound, owner-dead drop+discard, spectator) otherwise match. PROJ_BLOCK_HIT/snowball: benign engine dispatch.

left: line-by-line read vs .decomp of 14f, 14h, 14k_hand3d, 14l (rest); 14j `tickTrident` loyalty and `PROJ_BLOCK_HIT` handlers.
## 14j_combat.js lines 1-1300 vs .decomp (#13450)
- MATCH: `knockback` (LivingEntity.takeKnockback :1386; zero-direction early-out is benign, callers never pass 0,0), `baseKnockback`/`hurtZero` (damage() :1126-1136 jitter loop), `hurt` grace-window docking (:1062-1075), attacker/playerHitTimer/wolf-owner (:1087-1098), armour -> Resistance -> Protection -> absorption order, `notePlayerHit`, `tickStuckObjects`, `damageBonus` (DamageEnchantment 1+max(0,l-1)*.5, 2.5/level smite/bane/impaling), `sweepRatio` (1-1/(l+1)), level clamp 0..255, `mobTypeOf` lists vs EntityGroup users (UNDEAD/ARTHROPOD/AQUATIC), `shouldDropLoot`, `rayBox`/`pick`.
- DEVIATION benign: `Cb.lootingOf` is defined twice (:309, :1116); the later wins and gives the same answer.
- BUG FIXED: `Cb.dropLoot` ran the loot table only under shouldDropLoot and the equipment/skull/nether-star drops under neither it nor doMobLoot. LivingEntity.drop (:1337-1341) puts dropLoot AND dropEquipment inside `shouldDropLoot() && doMobLoot`; only dropInventory/dropXp are outside. Now one `lootOn` gate. Check: `dropgatecheck` (4 breaks caught; fails with the fix reverted).

left: line-by-line read vs .decomp of 14j lines 1300-end (attack, mobAttack), 14d, 14f, 14g, 14h, 14i, 14k3d, 14l.

## #13447 AUDIT-B12-R1 (14c, 14d2, 14d, 14e, 14f)
- 14c `Ray.castFromCamera`: RULED already — deleted by #12868, grep proof in tools/raydeadcheck.mjs (no definition, no caller).
- 14d2 vs DamageTracker.java: BUG fixed — `setFallDeathSuffix` gives "ladder" for `Blocks.LADDER || BlockTags.TRAPDOORS`; the port gave `other_climbable` for trapdoors. Fixed at cause; `tools/trapdoorsuffixcheck.mjs` (breaks caught). Rest matches (windows 100/300, biggestAttacker 1/3 rule, biggestFall >5, fell.* keys). Benign gaps: `.item` variants (named held item) not emitted.
- 14e vs GameMode.java `setAbilities`: match (creative mayFly/instabuild/invulnerable; spectator + flying; mayBuild = !restricted).
- 14c `Ray.cast` vs BlockView.raycast: match on cell order and tie-breaking (x<y, y<z, ties go to z in both). Benign: classic Amanatides-Woo without vanilla's 1e-7 endpoint shift (same cells except on exact-boundary rays), bound is maxDist not the segment end, and a start cell holding a targetable full cube reports distance 0 (vanilla's inside-box hit is the same cell).
- 14d vs HungerManager.update / PlayerEntity: match (exhaustion >4 step, saturation then food, peaceful keeps food, fast regen at 20 every 10 ticks min(sat,6)/6, slow regen >=18 every 80 ticks +6 exhaustion, starve 80 ticks with the difficulty gate, peaceful heal/20 and food/10 by age, add() math, 40 cap). Match: baseTick air (-20 then 0, 2.0 drown, Respiration nextInt draw, +4 refill), LivingEntity damage window (>10, only the excess lands), applyDamage order (armor, resistance, protection, absorption, exhaustion only if dealt>0), addExperienceLevels sound rule. Benign: XP is derived from an integer total (vanilla keeps float progress; `setLevelKeepBar` rewrites the total where vanilla leaves totalExperience alone); the creative/spectator early return skips hunger update (vanilla runs it but nothing can hurt them).
- 14f vs PlayerInventory.java: match (canStackAddMore, getOccupiedSlotWithRoomForStack order selected/40/0..35, getEmptySlot over main only, addStack(int,stack) incl. zero-count stack and NBT copy, both caps). Benign: no bobbing-animation time; creative full-inventory insertStack swallow is the caller's.

- 14l_use.js blockUse 302-935 (r6 part 2, #13452) vs AbstractSignBlock/CakeBlock/DoorBlock/TrapdoorBlock/JukeboxBlock/PumpkinBlock/FlowerPotBlock/LeverBlock/AbstractButtonBlock/RepeaterBlock: BUGS fixed — (1) sign: `ink_sac` (un-glow, only when glowing, `item.ink_sac.use`) was missing and a successful dye/sac use did not count Stats.USED (`tools/signinkcheck.mjs`, 1 break caught); (2) candle onto an uneaten cake did not count Stats.USED(candle) (`tools/candlecakestatcheck.mjs`, 1 break caught). Match: door/fence gate (facing flip)/iron metal PASS, lever pitch 0.6/0.5, button CONSUME when down, repeater cycle, flower pot swap, pumpkin carve face. Benign: trapdoor waterlogged fluid tick not scheduled (engine water re-reads on changed()); sweet-berry/jukebox draws use the player RNG stream, not world.random (separate streams in this engine).
left: none for 14l_use 1-1400. 14c, 14d2, 14d, 14e, 14f done.

## #13454 AUDIT-B12-R8 (14l_use.js 2801-4087: bow, crossbow, shield, drink)
- BowItem pull progress / getMaxUseTime / getUseAction table, CrossbowItem (use, loadProjectiles, loadProjectile, shootAll sound-pitch RNG order, createArrow, pickup rules, getPullTime), PlayerEntity.getArrowType (held predicate vs inventory predicate): match.
- BUG fixed: `LivingEntity.blockedByShield` ignores the shield for a PIercing arrow (pierceLevel>0); the port blocked it. `Sv.hurt` now takes the source entity; `Use.blockedByShield` checks it.
- BUG fixed: `PlayerEntity.damageShield` goes through `ItemStack.damage` (Unbreaking, durability advancement, broken stat) and plays `item.shield.break` (0.8, 0.8+rand*0.4) when spent; the port added raw durability and was silent. `Use.damage` gained a slot argument (offhand shields).
- Check: `tools/shieldpiercecheck.mjs` (3 breaks caught).
- Benign: crossbow sound pitch computed in double then fround (sound only). Not re-read this run: drink/trident/bowRelease/button/plate (3400-4087).

- (second pass) PotionItem/MilkBucketItem/HoneyBottleItem/Stew/SuspiciousStew finishUsing, ChorusFruit order, TridentItem.use/onStoppedUsing (riptide branch, throw velocity RNG order, pickup), BowItem.onStoppedUsing (RNG order, pickup rule, ammo decrement), weighted/plain plate sensing + updatePlateState + scheduledTick: match.
- BUG fixed: PotionItem.finishUsing hands the leftover glass bottle back with `insertStack` only (a full inventory loses it); the port dropped it. Honey (HoneyBottleItem) does drop: unchanged. Check: `tools/potionfullinvcheck.mjs` (1 break caught).
- Not read: tripwire/hook/honey/entityCollide tail (3840-4079) belongs to the next slice.

- (third pass, 3840-4079) TripwireHookBlock.update (scan, attached/powered, end-hook placement, sounds, string attach), scheduledTick, onStateReplaced; TripwireBlock.updatePowered / scheduledTick / onEntityCollision / update; HoneyBlock.isSliding + updateSlidingVelocity; BubbleColumnBlock surface/inside velocity clamps; entityCollide dispatch: match. No new bugs.

left: none.

## #13453 AUDIT-B12-R7 (14l lines 1401-2800)
- SpawnEggItem.useOnBlock / use / spawnBaby: BUG fixed — `spawnBaby` copies a named egg's custom name onto the baby; `Use.spawnEggBaby` did not. Fixed at cause; asserted in `tools/usecheck.mjs` §7c (with anti-vacuity).
- BoatItem.use: match (fluid-any ray, RIDERS eye-in-box pass, isSpaceEmpty fail, creative keeps). EnderEyeItem / EndCrystal / Minecart / ArmorStand useOnBlock: match; ender portal 1038 event position differs (benign, sound only).

left: line-by-line read vs .decomp of 14l lines 2800+ and the rest of the 14k_hand3d.
- 14l_use.js itemUseOn 1223-1400 (r6 part 3, #13452) vs AxeItem / HoneycombItem / BoneMealItem: MATCH. Axe order strip (axis kept, no world event) > scrape (3005) > wax off (3004), 1 damage; strip table derived from the registry equals vanilla's 16 STRIPPED_BLOCKS exactly (`tools/uses13452check.mjs`, breaks caught); honeycomb waxed twin with properties kept, event 3003, decrement 1. Bone meal branches (crop/sapling/mushroom/fungus/grass/plant) read against BoneMealItem/Fertilizable: match. Cauldron rows 745-870 (r6 part 4) vs CauldronBehavior: BUG fixed — a full bucket on a water/lava/powder-snow cauldron did nothing (registerBucketBehavior is on every map: swaps fluid, bucket spent) and fillCauldron emitted no FLUID_PLACE; `tools/cauldron13452check.mjs` (2 breaks caught). Match: empty-bucket level==3 rule, glass bottle, water potion cycle, clean leather/banner/shulker, stats, sounds. Benign: plain shulker_box not cleaned (no-op result). Unit complete.

## 14g2_invclasses.js + 14g_menu.js slot-click core vs .decomp (#13448, this run)
- `14g2_invclasses.js` read against ContainerLock, CraftingInventory, CraftingResultInventory, DoubleInventory (Inventories.splitStack/removeStack): match. No finding.
- `Menu.doClick` read against ScreenHandler.internalOnSlotClick (QUICK_CRAFT stages incl. the 1->2 guard and the one-slot re-click, PICKUP/QUICK_MOVE, SWAP, CLONE, THROW, PICKUP_ALL two passes): match. Benign: quick-move loop has a 256 guard; `onPickupSlotClick` (tutorial hook) is 14o's.
- DEVIATION (ruled benign, owed nowhere): `ItemStack.onStackClicked/onClicked` (bundle right-click in a slot) has no equivalent: the bundle is behind the 1.18.2 experimental feature flag and the engine has no bundle contents.
- BUG FIXED: `Menu.moveItemStackTo` (ScreenHandler.insertItem) capped the merge pass at the SLOT cap and the empty-slot pass at `min(slot, item)`; vanilla caps the merge at `ItemStack.getMaxCount()` and the empty fill at `Slot.getMaxItemCount()` (no stack argument).
- BUG FIXED: `Menu.beaconMenu` quick-move routed any payment item into the payment slot; vanilla (BeaconScreenHandler.transferSlot) also needs `count == 1`. A stack of 5 emeralds now shuffles hotbar/backpack. `tools/menuinsertcapcheck.mjs` (3 breaks caught).

left: per-handler transferSlot read (furnace, hopper, dispenser, enchant, brewing, grindstone, smithing, stonecutter, loom, cartography) and the anvil/NS.Anvil glue vs .decomp; line-by-line read vs .decomp of 14d, 14f, 14h, 14i, 14j, 14k3d, 14l.

## #14017 AUDIT-B12-R5b (14j shields, on-hit effects, death, loot, XP; shield core in 14l/14d)
- Shield path read vs .decomp (LivingEntity.damage shield branch, blockedByShield, takeShieldHit, PlayerEntity.takeShieldHit/damageShield/disableShield): block gate, projectile exemption, axe disable, 100-tick cooldown, status 30 sound: match.
- BUG fixed: `PlayerEntity.disableShield` chance uses `EnchantmentHelper.getEfficiency(this)` = Efficiency is a MAINHAND enchantment, so the MAIN-HAND stack's level counts; the port read the shield's own stack (always 0 in practice, wrong for an offhand shield with an Efficiency tool). Check: `tools/shielddisablecheck.mjs` (3 breaks caught).
- Death/loot/XP dispatch (Cb.drop/dropLoot/dropXp, 1097-1225) already compared in #13450; not repeated.

- On-hit effects of mob attacks read vs .decomp tryAttack: Husk (140*(int)localDifficulty, empty main hand), CaveSpider (normal 7s / hard 15s poison), WitherSkeleton (Wither 200 ticks, immune to Wither), Bee sting (normal 10s / hard 18s poison), wither skeleton arrow fire (100 s): all match; no divergence found.

left: nothing owed for #14017.
