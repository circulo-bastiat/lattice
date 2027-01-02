# Lithium-1 measure — server tick cost per subsystem (#13344)

Date: 2026-12-05. Commit: 4ed750181. Tool: `node tools/lithiummeasure.mjs --ticks 400 --md docs/audits/lithium-measure-2026-12-05.md` (headless node, one thread; absolute ms are this runner's, the SHARES are the finding).

World: flat stone floor, 5x5 chunks, **200 mobs** (cow, pig, sheep, chicken, zombie, villager, skeleton, spider), 12 hopper+chest+furnace stacks (full hoppers), a 40-wire redstone line with torches pulsed by a redstone block every 40 ticks, a 11x5 water pond plus a lava source, one 4-power explosion at mid-run. 400 ticks. Mean 17.141 ms/tick, p95 25.795 ms.

Times are EXCLUSIVE (a wrapped call nested in another is subtracted from the outer). Instrumentation is outside src/ (wrappers around exported entry points); stage `lithiummeasurecheck` proves it leaves the world fingerprint identical. A function called through a private alias is counted inside its caller; entry points absent from this engine: none.

| subsystem | ms/tick | share of tick | calls/tick |
|---|---:|---:|---:|
| entity-vs-entity lookup | 7.3650 | 43.0% | 200.0 |
| entity-vs-block collision | 4.1962 | 24.5% | 200.0 |
| goal/sensor ticking | 2.7735 | 16.2% | 200.0 |
| pathfinding | 1.1067 | 6.5% | 2.2 |
| VoxelShape lookup (shapeAt) | 0.6285 | 3.7% | 7813.5 |
| fluid ticks | 0.5292 | 3.1% | 3.7 |
| redstone updates | 0.3852 | 2.2% | 12.7 |
| other entity ticking | 0.2072 | 1.2% | 200.0 |
| block entities (hopper/furnace) | 0.0253 | 0.1% | 1.0 |
| explosions | 0.0218 | 0.1% | 0.0 |
| random ticks | 0.0187 | 0.1% | 1.0 |
| scheduled tick queue | 0.0007 | 0.0% | 0.1 |
| unattributed rest + timer overhead | -0.1177 | -0.7% | |
| allocation / GC | 0.2671 (324 GC events) | 1.6% | heap Δ -86.7 MiB |

## Verdicts for LITHIUM-2..5 (threshold: under 3% everywhere = not needed)

| unit | measured share | verdict |
|---|---|---|
| LITHIUM-2 entity collisions (#13345) | entity-vs-block 24%, entity-vs-entity lookup ~42% (`mergeNear`/`pushAround`, an all-pairs scan of the entity list: 200 calls/tick), shape lookups 3.7% | **needed**; the entity-vs-entity scan is the biggest single cost |
| LITHIUM-3 pathfinding (#13346) | 6.4% (2 searches/tick) | **needed** (above 3%), but second priority; share grows with mob count that re-path |
| LITHIUM-4 block-entity sleeping (#13347) | 0.2% with 12 hoppers + 12 furnaces | **under 3%** on this world; re-measure with a hopper-clock farm of hundreds before closing |
| LITHIUM-5 tick bookkeeping (#13348) | scheduled queue ~0.0%, fluid 3.1%, POI search not exercised (0 calls: no villagers with jobs/beds), random ticks 0.1% | scheduler under 3%; fluid at the line; POI share unmeasured here |

Limits, said plainly: one flat world, headless node, 200 mobs; the bench terrain worlds and a full villager/POI world were not run. Redstone wire updates were 2.4% with a 40-wire line. Explosions 0.2% with one blast.

## LITHIUM-8 re-measure at scale (#13380, 6 Dec)

Tool: `node tools/lithiummeasure.mjs --scale --ticks 400`. World: no mobs; **296 hoppers** (100 over full chests pulling from stocked chests, 100 idle over empty chests, a 96-hopper ring with 16 circulating items = the item-sorter/hopper-clock loop), **300 chests**, **300 furnaces** (100 smelting iron ore on coal, 200 idle). 400 ticks, same wrapper instrumentation (outside `src/`).

| measure | result |
|---|---|
| `BlockEntities.tick`, 896 block entities | **0.15 ms/tick** (mean whole tick 0.17 ms in this mob-free world) |
| as a share of the 50 ms tick budget | 0.3% |
| as a share of the mob-heavy 17.1 ms tick above, added to it | 0.9% |

Verdict: **LITHIUM-4 / sleeping block entities: not needed at scale.** Even 300 hoppers + 300 furnaces + a hopper loop cost ~0.15 ms/tick, far below the 3% line (1.5 ms of the 50 ms budget), so no change to hopper/furnace timing was made and no lockstep-vs-unoptimised check is owed. Re-open only if a world with several thousand block entities is measured above 3%. (The 'share of tick' column of the tool is of the measured loop, which here contains almost nothing else; the budget-based figures above are the meaningful ones.)
