# 14022 — desert pyramid / jungle temple: vanilla's draw, anchor and gate

- Candidate chunk: `desert_pyramids` and `jungle_temples` now use vanilla's `setRegionSeed` draw (they had kept D-124's legacy sequence, so every candidate sat in the wrong chunk). Proven against java.util.Random and 21 golden chunks.
- Piece box: anchored at the chunk corner (`getStartX/Z`), 21x21, or 12x15 / 15x12 by orientation; orientation is the first `nextInt(4)` of `setCarverSeed(worldSeed, x, z)`. Exact against the real server.
- Gate: vanilla's `getMinCornerHeight(w, d) >= seaLevel` (lowest of the four corner NOISE heights) replaces the centre-column test. The spread veto of D-243 is dropped for these two (vanilla has none; the beard is under the box).
- DECLARED: `Column.height` is not vanilla's noise height, so a start whose lowest corner is within 3 blocks of sea level can flip. 3 of 10 jungle golden candidates did (checked by `structgolden-land`, at most 4 allowed). Y of the piece is the engine's surface survey (vanilla's is a heightmap read at generate time).
