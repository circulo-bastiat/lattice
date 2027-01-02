# 14091 — flat decoration: what is left in tunnelers (3463) is source ORDER, not a missing feature

Measured 12 Dec 2026 against tools/golden/flat-golden-1.18.2.json (tunnelers):

- Remaining diffs: ~1700 cells coal_ore<->stone, ~1000 granite/diorite/andesite/tuff blob swaps, ~100 gravel/dirt; surface (y>=170) only ~40 (snow vs grass/flowers).
- Skipped features (disk_*, springs, glow_lichen, mushrooms, sugar_cane) place nothing on dry flat stone, so they are not the gap.
- Order is the cause. 20 global source orders tried (nearest-first with every tie-break, row/column major, Chebyshev, Manhattan): the current `FD.order` (3463) is the best;
  row/column-major are 3-4x worse. Limiting sources to |x|,|z|<=3 gives 17185, so ring-4 sources ARE decorated by the real server.
- Per-target hill-climb over the 9 sources' order drops e.g. chunk 0,2 252->0, 0,3 615->3, 2,2 115->0, 3,3 45->0, -2,0 118->1: every one of those is exact for SOME order,
  so the ore/blob ports are right; but the best orders differ between chunks and are not a function of hash(chunkpos) (fastutil mix, any table size, scored 120-185 inversions of 324, i.e. chance).
  The real server's order comes from thread scheduling, so no global order reproduces it. A ratchet bound of 3463 is therefore the floor for a deterministic engine.
- Do not fit an order to this one golden world: it would not generalise.

## Addendum 12 Dec 2026: the overworld 15
`node tools/flatgolden.mjs --diffs` lists every differing block. Overworld's 15 are: one diamond_ore that the server made deepslate_diamond_ore (the cell was tuff there before the ore ran, i.e. a neighbouring chunk's tuff blob landed first), 2 grass_block-vs-dirt under trees, and tall_grass/grass/dandelion/azure_bluet swaps from patch_grass vs patch_tall_grass and flower draws. All are single cells at chunk-overlap positions: the same decoration-order dependence as tunnelers, not a missing feature.

## Addendum 12 Dec 2026 (commander): proof run + structure starts
`node tools/flatorderproof.mjs 6` (2.5 min, not in --core) hill-climbs the order of the 9 sources per chunk. Output of that run (tunnelers, 39 of 49 chunks differ, 3463 blocks):

    chunk 0,3:  615 -> 0   order [-1,-1 1,-1 1,0 1,1 0,-1 0,0 0,1 -1,1 -1,0]
    chunk -3,-1: 460 -> 0   order [1,1 -1,-1 0,-1 1,-1 1,0 0,0 -1,0 0,1 -1,1]
    chunk -2,-1: 335 -> 0   order [1,1 1,0 -1,1 1,-1 0,-1 0,0 -1,-1 -1,0 0,1]
    chunk 3,0:   261 -> 1 ; chunk 0,2: 252 -> 2 ; chunk 3,1: 243 -> 3   (local optima of the climb)
    3/6 reach 0; 6 distinct best orders

So the ports are exact (an order exists that reproduces the server for each chunk) and the order differs per chunk, so KNOWN cannot be 0 for a deterministic engine: 3463/15 is the floor.

**Structure starts: the golden holds none.** Every one of the 10 cases has `starts: []` for all 49 chunks, so the starts comparison in flatgolden.mjs passes vacuously (its break test only proves a bogus extra start is caught). "Structure starts match" is therefore NOT proven by flatgolden; it needs a flat golden over a region that contains starts (flat-pregen.mjs with more chunks / a structure-bearing preset).
