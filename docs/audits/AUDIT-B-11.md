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
