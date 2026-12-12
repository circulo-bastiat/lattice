# Lithium-9 re-measure: POI and villagers (#13381)

Tool: `node tools/lithiummeasure.mjs --scenario village|flow --ticks 400` (headless node; shares are the finding). Stage `lithiummeasurecheck` now also proves both scenarios deterministic and unchanged by the timers (5 breaks caught).

## Village: 30 villagers, 30 beds, 30 job sites, 1 bell, 400 ticks (Rd.tickLive drives Poi.tick)
```
ticks=400 mean 1.167 ms/tick p95 3.132 ms; entities=30; absent entry points: none
| subsystem | ms/tick | share of tick | calls/tick |
|---|---:|---:|---:|
| pathfinding | 0.3535 | 30.3% | 0.6 |
| goal/sensor ticking | 0.2321 | 19.9% | 30.0 |
| redstone updates | 0.2291 | 19.6% | 9.5 |
| entity-vs-block collision | 0.1791 | 15.4% | 30.0 |
| villager brain/sensor ticking | 0.1529 | 13.1% | 30.0 |
| VoxelShape lookup (shapeAt) | 0.1253 | 10.7% | 1369.5 |
| entity-vs-entity lookup | 0.0505 | 4.3% | 30.0 |
| other entity ticking | 0.0167 | 1.4% | 30.0 |
| random ticks | 0.0112 | 1.0% | 1.0 |
| block entities (hopper/furnace) | 0.0111 | 1.0% | 1.0 |
| POI search | 0.0050 | 0.4% | 1.1 |
| unattributed rest + timer overhead | -0.1997 | -17.1% | |
| allocation / GC | 0.0216 (19 GC events) | 1.9% | heap Δ -0.2 MiB |
```
**POI search (getInCircle + getPosition + tick) = ~0.4% of the tick, about 0.005 ms/tick, ~1 call/tick.** Under the 3% line, so
NO spatial index was built (the brute-force walk over the store is not a cost; `findPoiTick` only searches every 60-120 ticks per villager).
Villager brain/sensor ticking (VB.tick) ~13%, goal/sensor ticking ~19%, pathfinding ~31% (few calls, 0.6/tick, but each is expensive: the next Lithium unit if any).
Shares can sum past 100% (negative "unattributed"): the timers themselves add overhead inside nested calls.

## Flowing water: 12 sources feeding 12 terraces
```
ticks=400 mean 0.287 ms/tick p95 0.750 ms; entities=0; absent entry points: none
| subsystem | ms/tick | share of tick | calls/tick |
|---|---:|---:|---:|
| redstone updates | 0.4074 | 142.0% | 17.8 |
| fluid ticks | 0.1878 | 65.5% | 6.5 |
| random ticks | 0.0122 | 4.3% | 1.0 |
| block entities (hopper/furnace) | 0.0006 | 0.2% | 1.0 |
| entity-vs-entity lookup | 0.0001 | 0.1% | 0.0 |
| scheduled tick queue | 0.0000 | 0.0% | 0.1 |
| unattributed rest + timer overhead | -0.3214 | -112.0% | |
| allocation / GC | 0.0118 (16 GC events) | 4.1% | heap Δ 6.9 MiB |
```
Fluid ticks ~0.17 ms/tick at 6.5 fluid ticks/tick; the share is inflated here because the world has no other load (mean tick 0.27 ms). The mixed world's 3.1% stands as the realistic figure.
