# #12103: perf-regression false positive (PR #12095)

PR #12095 (commit a45e18138) changes only docs/audits/classmap.md, tools/bemodel11644check.mjs, tools/classmap.json and tools/stages.d/bemodel11644check.json. No src/ change, so it cannot move low.meanMs, genMsPerChunk, remeshMsPerSection or entityTickMs60. The deltas are measurement noise or came from an earlier commit.
