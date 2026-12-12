# AUDIT-B-9 — src/07zu_poi.js .. 07zzf_piglin.js (24 files) — #12865

Method: script (every `X.name = function|(|=>` export and private `function x`, whole-word count over src/ + tools/; 1 = definition only); grep OWED/TODO/FIXME/HACK.

## TODO/FIXME/HACK
None in the 24 files.

## Dead code — DELETED (grep proof: count 1)
- `sameKey` (07zv_villagerbrain) — private, only its definition. No other dead exports in the slice.

## OWED rows
Live OWED arrays: Poi, VBP, VB(idle/brain), Particle, Composter, Ph, XpOrb, Lgt, Throw, Ox, Piglin. Prose rows remain, not yet each a filed issue.

## Sweep — stale tombstones in OWED arrays (class fix)
8 `STRUCK`/`CLOSED` comment blocks inside OWED arrays (07zu_poi, 07zv_villagerbrain, 07zx_particle, 07zz1_phantom) deleted by `tools/owedcommentcheck.mjs --fix`. The check's slice now covers these 24 files too (46 files, "5 breaks caught").

## left
Line-by-line .decomp 1.18.2 comparison of the 24 files; per-row truth check of remaining OWED strings and conversion into issues; duplicate-constant sweep.

## Duplicate helpers (pass 2)
Private names defined in more than one of the 24 files (each file is its own IIFE, so none collide): `rnd` x14, `dist` x7, `RNDFB` x5, `nextInt` x5, `alive` x4, `stateAt` x4, `clamp` x3, `key` x3, `ruleDrops` x3, plus 2x: blockAt, blockName, blockPosOf, gaussian, nearest, shapeOf, solidAt, wrapDegrees, validFloorUnder, explodeAndDiscard, hasPenalty, heightInvalid, maxDamage, nearRail. Not merged in this pass: merging needs a shared helper module and a behaviour-equal check per site (RNG fallbacks differ in seeding). Candidate class fix: one `NS.Util` helper for rnd/nextInt/dist/clamp/wrapDegrees with a check that fails if a slice file redefines it.
Remaining work filed as #12958.
