# #12082: perf-regression false positive (PR #12076)

PR #12076 (merge 974eb900c) changes only docs/audits/classmap.md, tools/classmap.json, tools/sky11629check.mjs and tools/stages.d/sky11629check.json. No src/ change, so it cannot move drawsPerFrame, worldMB or arenaMB. The deltas are measurement noise or came from an earlier commit.
