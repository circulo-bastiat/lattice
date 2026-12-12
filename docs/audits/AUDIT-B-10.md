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
