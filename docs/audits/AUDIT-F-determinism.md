# AUDIT-F3 — determinism (#12881)

Check: `tools/determinismcheck.mjs` (stage `determinismcheck`, 6 breaks caught), through the real `Gen.init` / `genColumn` path.
Complements `chunkgengoldencheck` (golden hashes, 3 seeds) and `wkhashcheck` (pool 1/2/4/8, killed workers).

| Question | Result |
|---|---|
| Same seed twice, same engine re-init'd | identical (7x7 chunks, seed 20260115) |
| A second fresh engine | identical |
| Reverse / shuffled generation order | identical |
| After generating another seed in between (stale caches across `Gen.init`) | identical |
| A chunk generated cold and alone vs inside the sweep | identical |
| Single thread vs 3 real `chunk.worker.js` threads, shuffled dispatch | identical |
| `Save.encode` -> `decode` -> `encode` (and a third generation) | byte-identical |

## Findings
No determinism defect. One observation, not a bug: `Save.encode` walks `Map` insertion order, so the same set of edits made in a
different order gives different bytes (the palette and chunk order follow it). Decoding gives identical content, and
save->load->save is idempotent because decode preserves order. Sorting would cost time on every autosave for no player-visible gain, so it is left as is.

Scope: the save test covers the edit blob (`Save.encode/decode`), not the whole `Save.save()` JSON (player, mobs, block entities), which needs a full engine boot.
