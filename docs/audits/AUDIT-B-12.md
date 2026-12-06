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
