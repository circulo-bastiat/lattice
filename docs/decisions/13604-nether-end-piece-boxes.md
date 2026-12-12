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
