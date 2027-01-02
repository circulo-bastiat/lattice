# vanillacheck §10: the decoration rows read 960 chunks of each world (#14852)

The hosted shard began generating the seed-4242 world (#14802) and §10 went red on `jungle_leaves` and `jungle_log`.
Jungle blocks stand in a few mega-tree chunks, so at 240 chunks the cross-seed ratio is mostly the draw.
Measured on the same two worlds, 240 -> 960 chunks: jungle_leaves 2.03x -> 1.24x, vine 2.26x -> 1.37x,
jungle_log 1.81x -> 1.34x (band 1.4x). No band or fence moved; ore and void rows still read 240.
`--cross-deco-chunks N` sets the size. The named `vine` / `jungle_log` fences stay: the hosted worlds differ a
little from a local pregen, and both sit close to the band.
