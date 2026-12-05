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
