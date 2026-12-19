# #12136 perf-regression false positive

PR #12129 (32922ec50) changes only docs/audits/classmap.md, tools/classmap.json, tools/entityrenderauditcheck.mjs and its stage json. No src/ change, so it cannot move low.p95Ms, genMsPerChunk, remeshMsPerSection or entityTickMs60. Runner noise.
