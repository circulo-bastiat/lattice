# AUDIT-B-3 — src/04p_feat_cold.js .. 07_world.js (21 files, 12.2k lines) — #12859

Method: grep every `X.name = function` export in the 21 files for references across src/ and tools/; grep OWED/TODO/FIXME/HACK.

## OWED / TODO rows
- `07_world.js:297 W.OWED_GROUND` — not a stale row: a live alias of `Survive.OWED_GROUND` (02k_survive.js:653), asserted by tools/supportcheck.mjs:935. Kept.
- `07_world.js:678`, `05_mesher.js:992` — stale OWED wording DELETED from the comments (Spawner.OWED is empty, D-503's tint channel is built); no open work. No TODO/FIXME/HACK in any of the 21 files.

## Dead code (zero references in src/ and tools/, grep -w) — DELETED
- `EndTerrain.generateSpikesInChunk` (04za_end.js) — the real End column (04_worldgen.js:684-690) iterates `ET.spikes` and calls `generateSpike` itself.
- `Atlas.tileUV` (debug/HUD only, no caller) and `Atlas.tileAvg` (hotbar fallback swatch never wired) in 06_atlas.js.
- `Jigsaw.rotatedPal` and `Jigsaw.resetReject` in 04t_jigsaw.js (`ROT_PAL` is now write-only; left in place, tiny).

## Wiring verified
End features (`generatePortal`, `generateGateway`, `generateSpike`, `generateChorus`) are all called from 04_worldgen.js and covered by endwirecheck (which breaks its own data).

## left
Not reached: line-by-line comparison of structure pools / jigsaw / village / mineshaft / stronghold / nether fortress against .decomp (the vanillacheck referee covers structure placement); duplicate-constant sweep across 04w3_structure_pools and 04w2_structure_classes; 05_mesher/07_world dead-private-function sweep (only exports were scanned).

## Sweep 3 (private code, constants)
- Private `function` declarations and `var/const/let` locals in 05_mesher, 07_world, 04w2, 04w3, 04p, 04q, 06b, 04za, 04t: every one is referenced at least twice (grep -w). No dead privates.
- No commented-out statements in any of the 21 files.
- 04u/04v/04w/04t: only repeated module aliases (`CFG`, `ST/JG/SU`, `MINY/H`); no copied numeric constants. Nothing to merge.
- left: line-by-line structure behaviour vs .decomp (referee tools/vanillacheck.mjs covers placement).
