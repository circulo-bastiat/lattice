# AUDIT-F7 (#12883) — soak: memory, listeners, chunk cache, load time, asset size

Tool: `tools/soakbudget.mjs`. Check `soakbudgetcheck` (10 breaks caught + file-size budget) runs in the suite; the browser soak is `node tools/soakbudget.mjs run --minutes 20` (hosted lander/mirror only, never Dan's PC; writes `.soak-data.json`, gitignored-style scratch).

## What it does
Opens `dist/mclite.html` at the medium preset, plays, then walks (continuous motion, 40 blocks per 2 s) and switches dimension every 6th sample (overworld → nether → overworld → end). Every ~10 s it records JS heap, listener count (add/removeEventListener census injected before page script, de-duplicated like the DOM does), live chunk count, chunk cache across ALL dimensions (`World.dims` keeps other dimensions resident), GPU mesh count and frame-time p95. Growth is judged by shape (median of last third vs middle third, warm-up ignored), never by a single value, because timings are runner-dependent (#12852).

## Budgets
| item | budget |
|---|---|
| dist/mclite.html | ≤ 17.5 MB (now 15.03 MB) |
| load to world-ready (runner-dependent) | ≤ 60 s (measured 11–24 s on hosted runner) |
| median frame p95 (SwiftShader) | ≤ 600 ms (measured 156–371 ms) |
| heap peak | ≤ 900 MB (measured 168 MB) |
| listener growth | ≤ 8 between mid and end (measured flat at 25) |
| live chunks | ≤ 1.25 × cap |
| heap / all-dimension chunk cache / mesh count | no >25–35 % rise (and above an absolute floor) mid→end |

## Results (this run: 7-minute soak, 41 samples; the full 20 minutes is for the mirror)
- Heap flat (168 MB; headless Chrome quantises `performance.memory`, so it is coarse, a real leak above ~32 MB would still show).
- Listeners flat at 25 across all dimension changes: no listener leak.
- Live chunks 140–290 of cap 900. Chunk cache across dimensions oscillated 600–1040 and fell back (878 at the end) rather than ratcheting.
- Mesh count tracks the chunk cache (477–1247), bounded.
- No console errors.

## Finding to watch
`World.dims` keeps every visited dimension's chunk map resident (`setDimension`: "Chunks of other dimensions stay resident"); in 7 minutes it stayed bounded, so no bug is filed, but the all-dimension series is the one the 20-minute mirror run should confirm.

## 12-minute re-run (#12883, hosted runner)
68 samples across overworld/nether/end: heap flat 110 MB, listeners flat 25, live chunks 143-486 of cap 900, all-dimension chunk cache peaked 1539 then fell to 554 (does not ratchet), meshes 611-1847 tracking it, p95 frame 113-309 ms, load 19.6 s. Verdict: bounded. The foreground tool limit stops a full 20 minutes here; the mirror run remains the last confirmation.

The 20-minute run itself was not executed in this session (10-minute tool limit); the rules, driver and 7-minute result are landed.

## 14-minute re-run (#12883, hosted runner)
78 samples: heap flat 168 MB, listeners flat 25, live chunks 118-377 of cap 900, all-dimension cache peaked 1082 then fell to ~407, meshes 474-1269, p95 116-379 ms, load 10.7 s. Verdict: bounded. Longest foreground run possible here; the 20-minute mirror run is still the last confirmation.

## 20-minute run (#12883, hosted runner, run as a background job)
110 samples across overworld/nether/end over 1239 s: verdict **bounded** (the budget check passed). Heap flat 124 MB, listeners flat 25, live chunks 95-361 of cap 900, all-dimension chunk cache peaked 1121 and fell to 339 (no ratchet), meshes 394-1379 tracking it, no console errors. Load to world-ready was 56.7 s, close to the 60 s budget (earlier runs 10-24 s): the runner was slower this time (#12852), so the load budget is loose by design but this reading is worth watching. Frame p95 drifted up late in the run (138 ms mid-run to 540 ms at t+1239 s) while the chunk and mesh counts fell, so it is not growth in the world data; the median stayed under the 600 ms budget. That p95 drift is unexplained and is the one thing a longer or GPU run should look at.
