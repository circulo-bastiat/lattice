# 14804 — vanillacheck §2b reads 960 chunks

The sea-level spread ratio depends on which chunks are sampled: same world, 39.5% at 240, 40.9% at 960, 42.1% at 4000
(bootstrap 2 se at 240 chunks: +-11 points). §2b now samples 960 (`--sea-chunks`); the 40-130% band is unchanged.
The margin over the floor is under one point, deterministically for a given golden world.

The igloo refusal was the check's fault: the paired replay passed `rngFor` to a grammar that `buildStart` gives
`carverRandom`.
