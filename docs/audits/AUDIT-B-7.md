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
