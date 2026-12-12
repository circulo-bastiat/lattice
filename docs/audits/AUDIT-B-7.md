# AUDIT-B-7 — src/07n_tame.js .. 07zb_creeper.js (22 files, 11.1k lines) — #12863

Method: script (every `X.name = function|(|=>` export and every private `function x` in the 22 files, whole-word count over src/ + tools/; 1 = only the definition); grep OWED/TODO/FIXME/HACK.

## TODO/FIXME/HACK
None in the 22 files.

## Dead code — DELETED (grep proof: count 1)
- `BI.isCommandBlockItem` (07pp) — only the definition; `CMD` is still used by `mayPlace`.
- `possibleEntries`, `removeConflicts`, `weightedPick` (07y_equip) — private, never called; `Eq.rollEnchants` delegates to `NS.EnchHelper.generateEnchantments` (D-670), so these were the pre-D-670 duplicate of 07ox_enchhelper.

## OWED rows (X.OWED arrays, all prose, live in the files)
Tm.OWED (07n), Prof.OWED (07o), ES.OWED (07q, already `[]`), Mnt.OWED (07r), Rd.OWED (07s), Fl.OWED (07t), SP.OWED (07v), Passive.OWED (07w), Cs.OWED (07x2), Ps.OWED (07x), Eq.OWED (07y), Po.OWED (07z), Ex.OWED (07za), Cr.OWED (07zb), Trade.OWED (07p).
Some are asserted non-empty by creepercheck (Cr.OWED, Ex.OWED), so they cannot simply be deleted. Rows are NOT yet each turned into an issue.

## left
Line-by-line .decomp 1.18.2 comparison of the 22 files; converting each OWED row to a filed issue (or deleting stale text) and a check that pins it; duplicate-constant sweep.

## Sweep 2 — stale tombstones in OWED arrays (class fix)
53 `// struck …` / `// CLOSED …` comment blocks sat inside `X.OWED = [ … ]` arrays in 12 of the 22 files (an OWED array lists what is STILL owed; tombstones are stale text). Deleted by `tools/owedcommentcheck.mjs --fix`; the check (stage `owedcommentcheck`, "5 breaks caught") now fails if one returns in the slice. Ran tame/trade/mount/fly/spell/equip/passive/raid/creeper/tnt checks: green.
Still left: per-row truth check of the remaining OWED strings vs .decomp (#12942).

## Sweep 3 — all remaining narrative comments in OWED arrays
`owedcommentcheck` widened from tombstone markers to ANY `//` comment inside an `X.OWED = [...]` array (a row is a string). 6 stale blocks deleted (07n, 07r x2, 07s x2, 07x) plus two non-rows ("nothing further on the advancement/stat hooks" in Rd.OWED; "ocelot taming does not exist in vanilla" in Tm.OWED). Check: 7 breaks caught; tame/mount/raid checks green, build exit 0.
Still left (#12942): per-row truth check of remaining OWED strings vs .decomp; line-by-line .decomp comparison; duplicate-constant sweep.

## Sweep 4 — duplicate constant: MathHelper.SINE_TABLE
`07t_fly.js` (`SINE_T`) and `07pm_mapcontent.js` (`SINE`) each built their own 65536-entry float sine table (identical formula to the one 09b_sky/axolotl compute per call). Both now use one lazy table, `NS.sineIdx` in `01_util.js` (base set, so every harness has it). New stage `sinetablecheck` (3 breaks caught) fails if a second `new Float32Array(65536)` appears in src/. fly/fly11672/flyspeed/bee/itemmap/coveragemap checks green.
Also seen, NOT fixed: `RNDFB` is copied ~20x across src/07* (different fallback seeds per file) and `findOwner`/`distSq` are copied in 07k/07t — left for #12942.

## Sweep 5 — duplicate helper: RNDFB (random fallback)
15 files (07m, 07n, 07p, 07r, 07v, 07w, 07x, 07zd, 07zk, 07zt, 07zz1, 07zzf, 07zzi, 07zzk, 07zzm) each carried a one-line copy of "EntityList.random, else a seeded private stream (JRandom or an imul LCG)". Now one `NS.rndFb(seed)` in `01_util.js`; each file keeps its own seed (`var RNDFB = NS.rndFb(0x6440)`), so fallback streams are unchanged. New stage `rndfbcheck` (4 breaks caught) fails if a copy returns. Two standalone-loader checks (wtrader11673check, patrolcountcheck) now supply `rndFb` in their stub NS.
Still left (#12942): the 4 other RNDFB variants without the LCG branch (`new NS.JRandom` only), `findOwner`/`distSq` copies in 07k/07t, per-row OWED truth check, line-by-line .decomp comparison.
Note: `owedcommentcheck` run over the whole src currently reports a tombstone in 07zze_oxidize.js:196 / 07zx_particle.js:2248 (outside this slice, not from this change).

## Sweep 6 — the last 4 RNDFB variants (JRandom-only)
07zl_panda, 07zm_axolotl, 07zo_bee, 07zp_turtle each had `var fbR; function RNDFB(){…new NS.JRandom(0x6438)…}`. Now `var RNDFB = NS.rndFb(0x6438)` (same stream: JRandom present in every harness). `rndfbcheck` scan widened to the JRandom form; `animal2rngcheck` accepts the new form. Axolotl/bee/panda/turtle checks green.
Still left (#12942): `findOwner`/`distSq` copies, per-row OWED truth check, line-by-line .decomp comparison.

## Sweep 7 — findOwner/distSq copies in 07t_fly
FollowOwnerGoal and SitOnOwnerShoulderGoal each carried their own `findOwner` (identical but for the sitting gate) and a `distSq`. Now `Fl.ownerOf` / `Fl.distSqTo`; the goals keep only the sitting gate locally. (07k copies are outside this slice's file list.)
Still left (#12942): per-row OWED truth check, line-by-line .decomp comparison.

## Sweep 8 — per-row OWED truth (07n, 07o)
Tm.OWED (multiplayer ownership) true, kept. Prof.OWED row 2 (offer tables, trading screen, restock, gossip, golems, raids) was false: 07p_trade/07l/07s/07zq exist; row deleted. The `Prof.release` comment claiming nothing frees a claim on block break was stale (`Prof.releaseAt`, called from 14_player.js:1163); fixed.
Still left (#12942): OWED truth for 07p, 07r, 07s, 07x..., line-by-line .decomp comparison.

## Sweep 9 — per-row OWED truth (07r, 07s, 07v, 07x, 07zb)
Checked against src: Mnt.OWED (mount sounds), Cr.OWED (creeper hiss; no ENTITY_CREEPER_PRIMED sound anywhere), Ps.OWED (no mushroom_fields biome in worldgen; only 07o/07x mention it), Rd.OWED (section-hop flood fill note) are all true; kept. No code change.
Still left (#12942): line-by-line .decomp comparison of the 22 files.

## Sweep 10 — per-row OWED truth (07t, 07v, 07x2, 07z, 07za) (#12942)
Deleted as stale (verified in src): Fl.OWED §8 (Fl.tickVexLife already passes a typed `source:'starve'` hit), SP.OWED KW-41 "FIXED" tombstone, Cs.OWED (Villager brain calls `Poi.reserveTicket`, 07zv:587), Po.OWED both rows (`e.eyeInWater` = isSubmergedIn(WATER) at 14b_physics:697, `e.isOnFire` set at 14d:704, held tipped_arrow read by 14j_combat:1695), Ex.OWED third row (explosion particle frames exist, 07zx:1573 #6056). Kept true: Eq.OWED (enchant coverage), Fl.OWED §5, SP.OWED illusioner clones, Ex.OWED rows 1-2, Trade/Passive already `[]`. creepercheck, spellcheck, flycheck, potion/throw checks green.
Still left: line-by-line .decomp comparison.

## Sweep 11 — per-row OWED truth (07p, 07w) (#12942)
Trade.OWED and Passive.OWED are already empty; 07w's header still said the invisible-sheep outline and the pig death-drop were owed. Both exist (07j_entityrender.js outlineOnly fur layer; Cb.dropLoot). Header text corrected. Still left: line-by-line .decomp comparison of 07n, o, p, r, t, v, y, z, s, w.

## Sweep 13 — line-by-line .decomp comparison (07p, 07pm, 07pn, 07po, 07pp) (#13440)
- 07pm_mapcontent: fillExplorationMap (FilledMapItem.java:216-289) matches: truncating `/`, brightness ids (LOW/NORMAL/HIGH/LOWEST), the n>7 hatch, BROWN rule. MapColor table/brightness match.
- 07pn_mapmarkers: MapIcon.Type flags/tints (27 entries), Banner/Frame marker NBT keys, ToolMaterials and ArmorMaterials tables (+BASE_DURABILITY 13,15,16,11) match.
- 07po_blockpred: BlockPredicatesChecker.check semantics match (any entry, unparsable skipped); non-vanilla namespaces cannot exist here (benign).
- 07pp_bookitems: KnowledgeBookItem.use order (spend before reading Recipes, any bad id fails) matches. Benign: non-string list elements are stringified.
- 07p_trade: TradeOffer demand/price math, shouldRestock/canRestock/restockAndUpdateDemandBonus, prepareOffersFor, afterUsing match.
- **BUG, fixed:** `Trade.tick` counted the level-up celebration timer down while a customer had the trade screen open; VillagerEntity.mobTick:276 gates it on `!hasCustomer()`. Now gated on `e.customer`. Check: tools/decompvillagertradecheck.mjs (10 rows, 10 breaks caught).
- Header of 07p_trade.js said every row is offered (stale: Trade.rollLevel/pickFromPool does the vanilla 2-of-pool draw); corrected.
Still left: line-by-line comparison of the other 07 files in this slice's list.

## Sweep 12 — .decomp comparison of 07oy_enchtable (#13439)
Against EnchantmentScreenHandler / EnchantmentHelper (calculateRequiredExperienceLevel, generateEnchantments, removeConflicts, Weighting.getRandom): match — draw order, float jitter, Math.round, the clue off the same generator, book entry removal, enchantability tables. One bug: `seed + button` is a Java int add (wraps at 2^31) but JS passed 2147483648 to setSeed; now `| 0` (enchseedwrap13439check, 1 break caught; enchtable11585check patch strings updated).
07o_profession vs VillagerProfession/VillagerType: match (15 professions in registry order, workstation sets, all 28 biome->type rows re-resolved through BiomeKeys). The adjacency claim is the ruled Prof.OWED deviation.
07ox_enchhelper vs EnchantmentHelper.generateEnchantments/getPossibleEntries/removeConflicts and every Enchantment subclass getMinPower/getMaxPower/canAccept: match (all 38 power windows, conflict rules, loop order and `/=2`). Benign deviations: weighted pick uses rng()*total (project convention, not bit-exact Random); Math.round on doubles rather than float.
07n_tame vs WolfEntity/CatEntity/OcelotEntity.interactMob, TameableEntity, PathAwareEntity.updateLeash, MobEntity.canBeLeashedBy overrides (wolf anger, panda, turtle, merchant, fish, ambient; hoglin/zoglin/squid/dolphin/axolotl true), AbstractDecorationEntity 100-tick counter: match. Benign: cat tame/sit also clears path/target (vanilla only wolf does; a sitting cat does not move), updateLeash runs for every leashed mob not just PathAwareEntity, leash approach is a velocity nudge (no pathfinder, ruled).
Still left: nothing.

## Sweep 14 — .decomp comparison of 07s_raid, 07x_patrol, 07x2_catspawner (#13443)
- 07x2_catspawner vs CatSpawner: match (1200 cooldown, 8+nextInt(24) offsets, canSpawn then POI-near house branch >4 HOME POIs/<5 cats in 48,8,48, swamp hut <1 cat in 16,8,16, spawn at block centre). Benign: sign draw is `rand()<0.5` not bit-exact nextBoolean; one-player collapse for getRandomAlivePlayer.
- 07x_patrol vs PatrolSpawner/PatrolEntity: match (peaceful/doPatrolSpawning gates, cooldown `+12000+nextInt(1200)`, day>=5 && isDay, nextInt(5), player pick draw, spectator, POI radius 2, 24+nextInt(24) offsets, mushroom refusal, ceil(difficulty)+1 members, leader break, random walk +-nextInt(5), leader target rolled at origin before setPosition, banner + 2.0 drop chance). Benign: region-loaded approximated by loadedAt of the 21x21 area; heightAt stands in for MOTION_BLOCKING_NO_LEAVES top.
- 07s_raid vs Raid: Member table, getMaxWaves, getBonusCount (incl. the double draw on easy), getCount, extra-wave rules, tick order (center move, 48000 timeout, preRaid 300, tier-1 precalc, post-raid 40, hero effect amplifier, 600 finish cooldown), spawnNextWave captain/ravager rider rule, enchantment chance, vindicator axe: match.
- **BUG, fixed:** `Rd.addBonusForWave` for pillagers used wave > getMaxWaves(HARD)/(NORMAL) for quick_charge 2/1; PillagerEntity.java:266-270 uses NORMAL (5) and EASY (3). Waves 4-5 got no quick charge and wave 6-7 only level 1. Check: tools/decompraid13443check.mjs (8 rows, 8 breaks caught; reverting the fix fails it); raidmobcheck's expected table had encoded the bug and was corrected.
- **Deviation, not fixed here (filed):** `Raid.removeObsoleteRaiders` (raiders >= 112 blocks from centre, removed entities, outOfRaidCounter >= 30) and the `active = isChunkLoaded(center)` gate have no counterpart in `Rd.tick`.
Still left: nothing.

## Sweep 14 — .decomp comparison of 07r_mount, 07u_leash (#13442)
07r vs HorseBaseEntity/HorseEntity/AbstractDonkeyEntity: getChild{Health,JumpStrength,MovementSpeed}Bonus (draw order and literals), initAttributes order (health, speed, jump), setChildAttributes (/3 averaging), addTemper clamp, receiveFood table + temper/grow/love gating, travel (rider yaw, pitch*0.5, sideways*0.5, forward<=0 *0.25, angry freeze, jump kick -0.4/0.4), setJumpStrength (0.4F+0.4F*n/90), interactMob order: all match. **BUG fixed:** `Mnt.mount` (putPlayerOnBack) skipped `setEatingGrass(false); setAngry(false)`; now clears both (mount13442check, 3 breaks caught).
07u vs MobEntityRenderer.renderLeash/renderLeashPiece and PlayerEntity.getLeashPos: 24 pieces, sag law, 0.7/1.0 banding, base colour (0.5,0.4,0.3), 0.025 half-width, player anchor offsets all match; flat colour/no texture and per-vertex lightmap blend are render-only deviations (cheap rendering, allowed).


## Sweep 13 — .decomp comparison of 07q_effects and 07z_potion (#13441)
07q vs StatusEffectInstance (upgrade, update, updateDuration, copyFrom, NBT write/read incl. HiddenEffect, Amplifier<0 clamp), StatusEffect (canApplyUpdateEffect, applyUpdateEffect five branches + instant reversal, applyInstantEffect rounding, adjustModifierAmount), LivingEntity.tickStatusEffects / updatePotionVisibility / containsOnlyAmbientEffects / clearStatusEffects: **match**. 07z vs PotionEntity (splash 16.0 radius, factor, >20 floor, instant path, direct hit = 1.0), WitchEntity.attack (choice chain, velocity incl. target velocity, 0.2 arc, 0.75/8.0, RNG order) and tickMovement (four rolls in order, drink time 32, `drinkTimeLeft-- <= 0`): **match**. Benign: the 7.5E-4 particle roll uses its own RNG (not the witch's draw sequence).
**BUG, fixed:** `ES.thornsOnUserDamaged` rolled ONE piece (highest, last found) once. Vanilla `EnchantmentHelper.onUserDamaged` runs `ThornsEnchantment.onUserDamaged` for EVERY thorns piece with its own level; each run draws `chooseEquipmentWith`'s `nextInt(n)` (the piece that takes the 2 durability), then `nextFloat`, then `nextInt(4)` for level<=10 only when attacker != null; armor is damaged even with a null attacker. Check: tools/thornsmultickcheck.mjs.
Not changed (noted): armor durability hit ignores Unbreaking (`damageArmorPiece` is shared with 14d wear/soul speed); hand-held thorns items not iterated (armor slots only).

## Sweep 14 — line-by-line .decomp comparison of 07za_explosion, 07zb_creeper (#13446)
- 07zb_creeper: tick (lastFuseTime, ignite latch, hiss at currentFuseTime==0, clamp, explode), handleFallDamage (+(int)(d*1.5), cap fuseTime-5), explode (dead before createExplosion, power * charged 2, mobGriefing gate), spawnEffectsCloud numbers (2.5, -0.5, 10, duration/2, growth): match. Benign: fuseSpeed unset reads 0 not the tracker default -1 (the ignite goal writes it each tick; clamp makes it equal).
- 07za_explosion: ray grid, float arithmetic, 0.22500001 decay, resistance term, canDestroy, exposure grid, damage formula, knockback transform, TNT special-casing, shuffle, fire tail, loot radius gate: match. Benign: isInBuildLimit break not modelled (rays past the world edge hit air).
- **BUG, fixed:** `affectedBlocks.addAll(HashSet<BlockPos>)` takes the Java hash iteration order (Vec3i.hashCode, HashMap spread/resize); JS used insertion order, so the following `Collections.shuffle` permuted a different list (different break/drop order and RNG-to-block mapping). `Ex.hashSetOrder` now reproduces it. Check: tools/explosionhashordercheck.mjs (2 breaks caught).
Still left: nothing.

## Sweep 14 — line-by-line .decomp comparison (07v_spell, 07y_equip) (#13445)
07v_spell vs SpellcastingIllagerEntity / EvokerEntity / EvokerFangsEntity / IllusionerEntity: match — Spell ids + particle colours, CastSpellGoal canStart/shouldContinue/start/tick (cooldown halving is the ruled tick-rate deviation), LookAtTargetGoal, SummonVexGoal (spellTicks 100 / delay 340, nextInt(8)+1 > count, 3 vexes, lifeTicks), ConjureFangsGoal ring/line geometry, ground search, warmups, EvokerFangsEntity tick/damage/handleStatus/animation, Blind/Invisibility goals and durations. Benign: MathHelper's sin/cos/atan2 tables are not used for the fang ring (sub-1e-4 offsets); `targetId` starts at -1, not 0.
- BUG fixed: `SP.isTeammate` made every illager a teammate; EvokerEntity.java:107-109 requires BOTH to have no scoreboard team.
- BUG fixed: `SP.wololoCandidates` Y bounds used a non-strict box test (Box.intersects is strict).
07y_equip vs MobEntity / LocalDifficulty / DrownedEntity / PillagerEntity / Raid: match — initEquipment (draw order, slot order, tier clamp), getEquipmentForSlot, LocalDifficulty, updateEnchantments/enchantMainHandItem/enchantEquipment, Pillager piercing roll, dropEquipment (order, vanishing, damage draw order), tryEquip, prefersNewEquipment, Raid.getOminousBanner. Benign: float rounding of `(t-72000)/1440000`; pickup box edge equality.
- BUG fixed: Drowned shell roll was drawn BEFORE the enchant/halloween draws; vanilla's DrownedEntity.initialize runs super.initialize first.
- BUG fixed: `Eq.prefersNewDamageableItem` ignored that a damaged stack has NBT (MobEntity.java:622-630), so a damaged candidate vs a fresh one was refused.
- BUG fixed: `Eq.tickPickup` skipped items whose `itemOwner` differs; ItemEntity.cannotPickup() is pickupDelay only.
- Eq.OWED's single row was stale (rollEnchants uses the whole registry, D-670): emptied.
Check: tools/equip13445check.mjs (5 source breaks caught). Still left: nothing.

## Sweep 12 — .decomp comparison of 07t_fly and 07w_passive (#13444)
- 07t `Fl.MoveControl` vs `FlightMoveControl.java`: MOVE_TO branch matches (2.5000003E-7 arrival, yaw 90° step, onGround/FLYING speed pick, pitch wrap by maxPitchChange 10/20/10, upward speed ±speed). The "pitch epsilon fails" else-branch is unreachable (distSq ≥ 2.5e-7 ⇒ |d|>1e-5): benign. **BUG fixed:** the WAIT branch cleared `noGravity` for every mob, but vanilla only does so `if (!this.noGravity)` and `BeeEntity` passes `noGravity=true` (Parrot/Wither pass false) — an idle bee fell. `Fl.KEEP_NO_GRAVITY = {bee:true}`; new stage `flywaitcheck` (2 breaks caught; fails when the fix is reverted).
- 07t `Fl.locateTree`/`wanderTarget`/`FollowOwnerGoal`/escape/follow-mob: match (box 7×13×7, leaves/air test, 144 teleport, 10 tries, 10-tick steer); BirdNavigation is a ruled stand-in (A* in `Ai.findSwimPath`).
- 07w: `rollWoolColor` (5/10/15/18 thresholds, nextInt(500) pink; same draw count), `rollEggTimer` (6000+nextInt(6000)), `EatGrassGoal` (grass/grass_block→dirt, 40-tick timer; baby/adult rolls 100/2000 are the 2-tick-goal-evaluation ruling #6301, trigger 5) match.
