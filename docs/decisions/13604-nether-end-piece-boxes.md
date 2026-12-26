# 13604 — nether/end structure placement equals vanilla; piece boxes and the End city gate are declared deviations

Measured against the real 1.18.2 server (tools/structgolden-nether-pregen.mjs -> tools/golden/structgolden-nether-1.18.2.json, seed 1337,
forceloaded candidate chunks in the Nether and End, structures.starts read from the region files).

FIXED: `nether_complexes`, `nether_fossils`, `end_cities` drew their candidate chunk with D-124's legacy sequence, not vanilla's
`setRegionSeed` (region (-1,-1) of nether_complexes: engine (-14,-13), JDK and server (-6,-22)). They now use the vanilla draw
(`vanillaDraw` in 04r_structures.js), and `nether_complexes` picks fortress/bastion with the vanilla carver-seed weighted draw.
Now exact: candidate chunks (60/60 vs java.util.Random), nether fossil start/id/box (14/14), a start in every complex candidate chunk.

DECLARED, not fixed here (owed, issue filed under #13604):
- fortress/bastion piece boxes and piece counts differ (0/16 exact boxes): the piece grammars draw from their own rng, not the chunk's
  vanilla StructurePiece sequence.
- fortress/bastion id differs in 3/16 chunks (engine accepts a bastion where the server falls through to the fortress).
- end_city: FIXED the piece rng (vanilla's setCarverSeed ChunkRandom, `oceanRng`): now all 7 server starts have the engine's piece count and
  first-piece x/z exactly. Still declared: the engine starts a city in all 16 outer-island candidates, the server in 7-8 (the gate
  `>= 60` uses the island function without base_3d_noise, ruling #258), and the start y differs by 1 in 3 of 7 for the same reason.
- nether ruined portal: MEASURED (16 golden candidates, the Nether): start, id and piece box equal the server's 16/16 after the fix: the grammar now draws from setCarverSeed's ChunkRandom, consumes the mirror float, anchors the box at the chunk's start pos with Structure.createBox's pivot, and counts the lava sea (y<=31) as non-air in the floor search. DECLARED: the template's blocks are not mirrored (JG has no mirror), so a FRONT_BACK portal stands unmirrored inside vanilla's box.

## #13926 update
- FIXED: fortress/bastion_remnant now ask the Nether biome (NetherTerrain.biomeAt at the start piece's box centre; bastion is not allowed in basalt_deltas), so the server's fall-through to the fortress is reproduced: complex ids 15/16 (was 13/16). The last differs because the engine's bastion start piece box differs from vanilla's (jigsaw draws), still owed with the piece boxes (0/16).
- FIXED: the End city height gate includes base_3d_noise (old_blended_noise, sampling 2/1/80/160, legacy random, 8x4 cells): the engine rejects exactly the 5 chunks outside the island ring that the server rejects (12/12 candidates agree on start / no start). DECLARED: start y is still 1 above the server's in most starts (within the +-1 the check allows).
- OWED: fortress/bastion piece sequences (box and count) - using the carver-seeded ChunkRandom for their grammars was tried and did not make any box match, so it was not kept.

## #13926 update 2
- FIXED: fortress piece layout is exact: 7/7 server fortresses (that the engine also calls a fortress) match in piece count and union box. The bug was `pick`'s total: `checkRemainingPieces` (.decomp NetherFortressGenerator:1131) adds each weight ONCE; the engine added it twice, so every weighted draw differed. The carver-seeded rng was right all along.
- OWED: bastion_remnant jigsaw boxes/counts (0/8) and the one complex (60,17) the engine still calls a bastion.

## #13926 update 3
- FIXED: bastion_remnant now assembles like vanilla's JigsawFeature: carver-seeded rng, start rotation drawn first, start pos = chunk corner, fixed y 33 (no heightmap; `fixedY` in assembleVanilla). Complex ids 16/16; union box equal to the server's in 5/7 bastions.
- OWED: bastion piece counts (engine's differ from the server's in most starts) and 2 union boxes — the pool-expansion/jigsaw-count details in assembleVanilla for the bastion pools.

## #13926 update 4
- VERIFIED: structgolden-nether passes (14 assertions, 9 breaks caught): fortress 8/8, complex ids 16/16, End city gate 0 wrongly started. Nothing but bastion jigsaw piece counts (and 2 of 7 union boxes) remains owed.

## #13926 update 5
- FIXED: bastion_remnant is exact: piece count and EVERY piece box equal the server's in 8/8 bastions (complex boxes 16/16). Cause: a jigsaw whose pool is `minecraft:empty` made `assembleVanilla` shuffle a one-element list (one `nextInt(1)` draw); vanilla's empty pool has no elements, so no draw. Also: the "extra height" hack is off for bastions (vanilla passes false; `fixedY`).
- structgolden-nether now asserts all of it (anti-vacuity: a moved child box is caught). End city start y (+1) stays declared.
