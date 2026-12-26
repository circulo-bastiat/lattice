# 13605 — village starts and pieces vs the real 1.18.2 server (seed 1337)

Golden: `tools/golden/structgolden-villages-1.18.2.json` (`node tools/structgolden-villages-pregen.mjs`, real server): 30 candidates
(6 per variant: plains, desert, savanna, snowy, taiga) + 8 negatives. Since the reopen it also records, per piece, the template path,
rotation and origin, so zombie pieces and layout can be compared. `structgolden-villages` prints a per-variant table.

**Fixed (start chunks):** the `villages` set drew its candidate with the engine's own D-124 sequence (0 of 30 matched); it now uses vanilla's
`RandomSpreadStructurePlacement` draw. 27 of 30 starts match in chunk and variant; all 8 negatives match.

**Historical first measurement, before #13941/#13943 (current numbers: run the check). Per variant (27 matched starts; engine `template` pieces only, its beard/shave pieces are not vanilla pieces and had inflated the
earlier "110-440 vs 30-220" comparison; vanilla feature/decoration elements are excluded the same way):**

| variant | starts | vanilla vs engine template pieces | start template | start rotation | start box | engine boxes equal to a vanilla box |
|---|---|---|---|---|---|---|
| desert | 6 | 396 vs 446 | 2/6 | 1/6 | 0/6 | 0/446 |
| plains | 5 | 572 vs 525 | 4/5 | 0/5 | 0/5 | 1/525 |
| taiga | 6 | 570 vs 726 | 1/6 | 1/6 | 0/6 | 0/726 |
| savanna | 6 | 798 vs 760 | 1/6 | 2/6 | 0/6 | 0/760 |
| snowy | 4 | 430 vs 502 | 1/4 | 1/4 | 0/4 | 0/502 |

Piece counts are the same order of magnitude; layouts are NOT equal. **Zombie variants: none of the 27 vanilla starts is a zombie village
(and none of the engine's), so zombie pieces are not yet compared at all** - open item, not a pass.

**Cause of the layout difference (proved):** vanilla's `JigsawPlacement.addPieces` seeds `LegacyRandomSource(0).setLargeFeatureSeed(seed, cx, cz)`
and draws the start ROTATION first (`nextInt(4)`), then the start template. A JDK `java.util.Random` run of exactly that predicts the golden start
rotation of **27 of 27** starts. The engine seeds the assembler with its own `rngFor(...)` stream and draws the pool order BEFORE the rotation
(`src/04t_jigsaw.js` assemble), so start rotation/template/every later shuffle differ. Terrain height also differs (cheap worldgen), so y differs.

**Declared deviations still standing (soft parity, worldgen row) - each has a child issue:**
- Piece layout (cause above): to be fixed, not ruled away.
- (#13942, resolved) the 3 candidates (382,-420 plains; 481,-44 and 545,37 snowy) no longer start a village in the engine: measured on master, `startsOfRegion` returns nothing at all three (D-257's start-piece-centre probe and #13925 landed since). The ENGINE_ONLY allow-list is removed from `structgolden-villages` and the check passes 27/27 starts and the negatives without it. `structgolden-villages-pregen.mjs` now also records the server's biome at the engine's start-piece centre (`probe`), and takes `NPER`/`NNEG` (more samples) and `ONLY=cx,cz;...` (writes to the temp dir, not the golden).
- (#13943, compared) zombie villages: the golden now has 42 starts, zombie ones in all five variants. Start pool (zombie or not), start template,
  rotation and x/z box equal the server's in 42/42; zombie share of pieces per variant is within 0.04 of the server's. Zombie piece counts
  (engine/server: desert 152/133, plains 142/189, taiga 239/232, savanna 162/236, snowy 201/163) and boxes are NOT exact. This is put down to the
  engine's own terrain heights (the assembler's first divergences traced under #13941 were height decisions; not traced per zombie village).

**#13941 step 3 (measured):** the jigsaw assembler is a draw-for-draw port of `StructurePoolBasedGenerator.generatePiece` (checked line by line against `.decomp`:
FIFO queue, connector/pool/rotation shuffles, the two-level free space, the expansion hack). The ORDERED creation-order prefix of each village equals vanilla's
(template + rotation + x/z footprint) for 278 pieces, >= 2 in every one of the 27 villages (`ordered-prefix` in the check). Past that prefix the first
divergence is always a terrain-height decision: e.g. desert village 1, vanilla puts its first street at y 65 and the farm at y 66, the engine at 64 (its own
terrain), so a collision/ground-matched y differs and the following queue order diverges. Not a draw-order bug. Remaining: full box parity needs
vanilla terrain heights (worldgen row, declared deviation); the engine also stores the template box, not vanilla's expansion-hack box (y only).

**#14752 (zombie villages, piece and box level):** `structgolden-zvillage` compares 20 zombie villages (4 per type) from the real server on FLAT ground,
where the height deviation does not exist. Per function: `StructurePoolBasedGenerator.generate`/`generatePiece` (`JG.assemble`, vanilla order): match, every
template, rotation and creation order equal (1,601 pieces). `PoolStructurePiece` saved box (`jigsawSurface.expand`, `04v_struct_village.js`): **bug, fixed** —
the published piece box was recomputed from the template and lost the assembler's expansion hack (`y1` up to 17 blocks too low; structure containment and
spawn-override tests read it). Now all six box numbers are equal. Terrain-dependent differences on normal worlds remain the declared worldgen deviation above.
