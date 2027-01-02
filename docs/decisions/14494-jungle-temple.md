# 14494: jungle temple is JungleTempleGenerator

`jungle_pyramid` is built from `K.JungleTempleGenerator` (04w2): vanilla facing/mirror/rotation, chest orientation, lever,
tripwire, dispenser, piston and repeater blocks, both loot tables, no beard or shave.

Declared differences: mossy draws come from the start's own random stream (vanilla: per-chunk decoration stream, D-185);
hPos is the mean of the engine's surface (`Column.height`, sea counts) over the whole footprint; loot seed is 0 (random).
`tools/pack-loot.mjs` packs only the two jungle temple chest tables; the other `chests/` tables are a separate issue.
