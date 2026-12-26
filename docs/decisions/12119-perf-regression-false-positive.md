# #12119 perf-regression false positive

PR #12114 (172d370aa) changes only docs/audits/classmap.md, tools/classmap.json and a new check (tools/passive11655check.mjs + stage json). No src/ change, so it cannot move low.meanMs, genMsPerChunk, remeshMsPerSection or entityTickMs60. Runner noise.
