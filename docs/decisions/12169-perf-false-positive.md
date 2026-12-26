# #12169 perf-regression 6c8a5e923 (PR #12163): false positive
PR #12163 changes only docs/audits/classmap.md, tools/classmap.json and tools/damagetrackercheck.mjs. No src/ change, so it cannot move low.meanMs, genMsPerChunk, remeshMsPerSection or entityTickMs60. The shift is runner noise.
