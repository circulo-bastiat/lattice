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
