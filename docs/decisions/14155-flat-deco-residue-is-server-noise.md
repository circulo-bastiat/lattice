# #14155 — flat decoration residue (tunnelers 3395, overworld 15) is the real server's own noise

Measured 21 Dec 2026 with `node tools/flatnoise.mjs <key> 3 <dir>` (real 1.18.2 server, seed 1337, three runs) and
`FLATGOLDEN_FILE=<dir>/merged.json node tools/flatgolden.mjs` (engine against each run).

| | server run1 vs run2 / run3 | engine vs run1 / run2 / run3 |
|---|---|---|
| tunnelers | 5612 / 6019 blocks (36-40 of 49 chunks) | 4199 / 3682 / 2441 |
| overworld | 20 / 14 blocks | 18 / 12 / 26 |

The server disagrees with itself by about as much as the engine disagrees with it, in the same block pairs
(stone<>coal_ore, granite/diorite/andesite/tuff, grass<>tall_grass). Ruling: the KNOWN bounds in flatgolden.mjs are a floor
set by the server's worker-thread chunk decoration order, not a port gap. Do not chase them without a deterministic reference.
Side fix: flat-pregen.mjs read argv[2] as the seed even when imported (NaN seed); now only when run directly.
