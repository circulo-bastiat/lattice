# #12049 perf-regression b3d03ce7b: false positive
PR #12044 (b3d03ce7b) changes only docs/audits/classmap.md, tools/classmap.json, tools/hud11609check.mjs and tools/stages.d/hud11609check.json. No src/ change, so it cannot move low.meanMs, genMsPerChunk or entityTickMs60. The deltas are runner noise.
