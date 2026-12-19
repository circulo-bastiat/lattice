# 13605 — village starts and pieces vs the real 1.18.2 server (seed 1337)

Golden: `tools/golden/structgolden-villages-1.18.2.json` (`node tools/structgolden-villages-pregen.mjs`, real server): 30 candidates
(6 per variant: plains, desert, savanna, snowy, taiga) + 8 negatives. Since the reopen it also records, per piece, the template path,
rotation and origin, so zombie pieces and layout can be compared. `structgolden-villages` prints a per-variant table.

**Fixed (start chunks):** the `villages` set drew its candidate with the engine's own D-124 sequence (0 of 30 matched); it now uses vanilla's
`RandomSpreadStructurePlacement` draw. 27 of 30 starts match in chunk and variant; all 8 negatives match.

**Measured, per variant (27 matched starts; engine `template` pieces only, its beard/shave pieces are not vanilla pieces and had inflated the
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
- 3 candidates (chunks 382,-420 plains, 481,-44 and 545,37 snowy) start a village in the engine but not on the server. Cause not yet proved
  (suspects: the engine's biome at the start piece centre vs vanilla's `checkForBiomeOnTop`; the D-243 tooLow/tooRough vetoes remove, they do not add).
- Zombie village pieces uncompared (sample has none).
