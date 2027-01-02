# #12132 perf-regression false positive

PR #12126 (565ccd99b) changes only docs/audits/classmap.md, tools/classmap.json and a new check (tools/vbpanic11662check.mjs + stage json). No src/ change, so it cannot move low.meanMs, low.p95Ms, genMsPerChunk, remeshMsPerSection or entityTickMs60. Runner noise.
