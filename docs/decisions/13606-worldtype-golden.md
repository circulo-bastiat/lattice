# 13606 — world-type golden (amplified, large_biomes)

`tools/worldtype-pregen.mjs` runs the real 1.18.2 server (seed 1337) per type, 4 areas x 49 chunks, and writes
`tools/golden/worldtype-golden-1.18.2.json`. `tools/worldtypegolden.mjs` compares `G.genColumn` against it.

**Trap found:** `GeneratorOptions` switches on the bare names `amplified` / `largebiomes`; `level-type=minecraft:amplified`
silently generates the DEFAULT world. The pregen writes the bare names.

Measured deviation (engine vs real, 50,176 columns each): amplified biome 98.99%, top-y within 4 blocks 36.3%, residual
median -1, p10 -39 (peaks above y=255 are cut, D-19, plus amplified splines); large_biomes biome 99.97%, within 4 74.5%,
median 0, p10 -5 / p90 8. Soft parity (worldgen middle path): bounds sit just under these.
