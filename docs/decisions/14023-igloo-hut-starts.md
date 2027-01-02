# 14023 — igloo and swamp hut starts vs the real 1.18.2 server

Ruling, from golden region files (`tools/structgolden-huts-pregen.mjs`, seed 1337) and `.decomp`:

1. `igloos` and `swamp_huts` drew their candidate chunk with the engine's own D-124 sequence; the server's start sat 2-6 chunks away. They now use `RandomSpreadStructurePlacement.getStartChunk` (JDK Random, checked against the JDK) and the carver-seeded start random (`setCarverSeed`).
2. Igloo pieces are `IglooGenerator` verbatim: origin = chunk corner, rotation first, `nextDouble() < 0.5`, depth `nextInt(8)+4`, order bottom / depth-1 middles / top, boxes from `Structure.createBox` about the pivots. Every x/z box and height extent equals the server's (13 of 14 golden starts; the 14th is a one-piece dome).
3. Swamp hut box starts at the chunk corner (`getStartX/Z`), 7x7x9 by direction.
4. DECLARED DEVIATIONS: (a) Y is the engine's own terrain (vanilla moves each piece to the heightmap at generate time); (b) the swamp hut keeps D-243's spread veto (no beard under a compiled-Java piece), so 2 of 16 golden huts are not started; (c) the engine's beard/shave pieces remain (terrain adaptation) and are not vanilla pieces.
