# #12152 perf-regression false positive

PR #12150 (1435996f0) changes only docs/audits/classmap.md, tools/classmap.json, tools/entityrenderauditcheck.mjs and its stage json. No src/ change, so it cannot move genMsPerChunk, remeshMsPerSection or entityTickMs60. Runner noise.
