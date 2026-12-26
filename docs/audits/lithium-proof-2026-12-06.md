# Lithium proof — whole-tick before/after (#13378)

Date: 2026-12-06. BEFORE = `48218f7df` (parent of the first Lithium src landing, LITHIUM-3 bd992dd84; the brief's 4ed750181^ is an unrelated turtle audit commit from 5 Dec, before any Lithium work, so it is the same engine for these subsystems). AFTER = `23cd2fb20`.
Tool: `node tools/lithiumbench.mjs --ticks 150 --reps 3` (before/after alternate; each number is the median of 3 runs; headless node, this runner's absolute ms, one thread). Worlds: **flat200** = the LITHIUM-1 world (200 mobs, hoppers, redstone, pond, explosion); **terrain** = rolling hills with trees, a pond and 120 mobs; **many** = 600 mobs in a 16x16 pen (LITHIUM-7's "many entities" case).
Same seeds, same 150 ticks, Math.random pinned. Verdict threshold: a change under 5% or 0.05 ms/tick counts as noise.

## World fingerprints (blocks + entities + block-entity items)

| world | before | after | identical |
|---|---|---|---|
| flat200 | d3ce1f06/200e/24i | d3ce1f06/200e/24i | YES |
| terrain | f33e42/120e/0i | f33e42/120e/0i | YES |
| many | 46d5737e/600e/0i | 46d5737e/600e/0i | YES |

**All fingerprints byte-identical: the optimisations changed no game state.**

## flat200 (200 entities)

Whole tick: mean 12.104 → 6.989 ms (faster), p95 20.242 → 14.286 ms.

| subsystem | before mean | after mean | before p95 | after p95 | verdict |
|---|---:|---:|---:|---:|---|
| pathfinding | 1.129 | 0.980 | 6.353 | 4.732 | faster |
| goal/sensor ticking | 1.809 | 1.739 | 3.017 | 3.185 | no change |
| POI search | 0.000 | 0.000 | 0.000 | 0.000 | no change |
| entity-vs-block collision | 2.810 | 1.472 | 3.397 | 1.838 | faster |
| VoxelShape lookup (shapeAt) | 0.469 | 0.472 | 0.913 | 0.916 | no change |
| entity-vs-entity lookup | 4.998 | 1.302 | 5.854 | 1.642 | faster |
| block entities (hopper/furnace) | 0.024 | 0.023 | 0.077 | 0.075 | no change |
| redstone updates | 0.069 | 0.071 | 0.546 | 0.536 | no change |
| explosions | 0.043 | 0.057 | 0.000 | 0.000 | no change |
| other entity ticking | 0.108 | 0.102 | 0.158 | 0.151 | no change |
| random ticks | 0.014 | 0.013 | 0.031 | 0.037 | no change |
| spawning | 0.000 | 0.000 | 0.000 | 0.000 | no change |
| fluid ticks | 0.579 | 0.626 | 3.688 | 4.024 | no change |
| scheduled tick queue | 0.001 | 0.001 | 0.000 | 0.000 | no change |

## terrain (120 entities)

Whole tick: mean 8.253 → 5.714 ms (faster), p95 31.172 → 23.565 ms.

| subsystem | before mean | after mean | before p95 | after p95 | verdict |
|---|---:|---:|---:|---:|---|
| pathfinding | 2.239 | 1.842 | 24.258 | 18.444 | faster |
| goal/sensor ticking | 1.468 | 1.499 | 2.263 | 2.392 | no change |
| POI search | 0.000 | 0.000 | 0.000 | 0.000 | no change |
| entity-vs-block collision | 1.291 | 0.798 | 1.710 | 1.044 | faster |
| VoxelShape lookup (shapeAt) | 0.395 | 0.413 | 1.700 | 1.841 | no change |
| entity-vs-entity lookup | 2.263 | 0.595 | 3.065 | 0.813 | faster |
| block entities (hopper/furnace) | 0.002 | 0.001 | 0.002 | 0.002 | no change |
| redstone updates | 0.146 | 0.156 | 0.659 | 0.746 | no change |
| explosions | 0.000 | 0.000 | 0.000 | 0.000 | no change |
| other entity ticking | 0.098 | 0.101 | 0.129 | 0.138 | no change |
| random ticks | 0.031 | 0.033 | 0.067 | 0.071 | no change |
| spawning | 0.000 | 0.000 | 0.000 | 0.000 | no change |
| fluid ticks | 0.141 | 0.149 | 0.729 | 0.841 | no change |
| scheduled tick queue | 0.016 | 0.016 | 0.009 | 0.009 | no change |

## many (600 entities)

Whole tick: mean 88.402 → 40.661 ms (faster), p95 104.289 → 50.512 ms.

| subsystem | before mean | after mean | before p95 | after p95 | verdict |
|---|---:|---:|---:|---:|---|
| pathfinding | 6.286 | 4.288 | 20.525 | 11.914 | faster |
| goal/sensor ticking | 6.471 | 5.868 | 7.477 | 7.108 | faster |
| POI search | 0.000 | 0.000 | 0.000 | 0.000 | no change |
| entity-vs-block collision | 31.678 | 15.346 | 33.848 | 16.965 | faster |
| VoxelShape lookup (shapeAt) | 2.278 | 2.311 | 3.352 | 3.421 | no change |
| entity-vs-entity lookup | 40.783 | 12.231 | 42.351 | 13.184 | faster |
| block entities (hopper/furnace) | 0.005 | 0.004 | 0.007 | 0.005 | no change |
| redstone updates | 0.000 | 0.000 | 0.000 | 0.000 | no change |
| explosions | 0.000 | 0.000 | 0.000 | 0.000 | no change |
| other entity ticking | 0.446 | 0.385 | 0.505 | 0.460 | faster |
| random ticks | 0.026 | 0.024 | 0.041 | 0.041 | no change |
| spawning | 0.000 | 0.000 | 0.000 | 0.000 | no change |
| fluid ticks | 0.000 | 0.000 | 0.000 | 0.000 | no change |
| scheduled tick queue | 0.000 | 0.000 | 0.000 | 0.000 | no change |

## Verdict per LITHIUM unit

| unit | verdict | evidence (summed accountable subsystems, mean ms/tick) |
|---|---|---|
| LITHIUM-1 measure (#13344) | **no change** | instrumentation only, no engine change |
| LITHIUM-2 entity collisions (#13345) | **faster** | flat200 8.277→3.246 ms (faster); terrain 3.949→1.806 ms (faster); many 74.739→29.887 ms (faster) |
| LITHIUM-3 pathfinding node-type cache (#13346) | **faster** | flat200 1.129→0.980 ms (faster); terrain 2.239→1.842 ms (faster); many 6.286→4.288 ms (faster) |
| LITHIUM-4 block-entity sleeping (#13347) | **no change** | flat200 0.024→0.023 ms (no change); terrain 0.002→0.001 ms (no change); many 0.005→0.004 ms (no change) |
| LITHIUM-5 tick bookkeeping (#13348) | **no change** | flat200 0.594→0.641 ms (no change); terrain 0.189→0.199 ms (no change); many 0.026→0.024 ms (no change) |

## Ruling on LITHIUM-4 / LITHIUM-5 (#13409)

Not built: the bench worlds put these subsystems under 0.7 ms/tick (block entities 0.024 ms) with no POI load, so "no change" means nothing to save, not a failed optimisation. Reopen with a heavy world (LITHIUM-8/9) if they exceed 5% of the tick. See docs/decisions/13409-lithium-4-5-not-needed.md.
