# #12107 perf-regression false positive

PR #12099 (af365301f) changes only docs/audits/classmap.md, tools/classmap.json and a new check (tools/itemrenderer11646check.mjs + stage json). No src/ change, so it cannot move low.meanMs, genMsPerChunk, remeshMsPerSection or entityTickMs60. Runner noise.
