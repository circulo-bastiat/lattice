# #12087 perf-regression false positive
PR #12079 (ecc8d729b) changes only docs/tools (classmap, hitbox11631check), no src; the low.meanMs/p95, genMsPerChunk, remeshMsPerSection, entityTickMs60 jumps are measurement noise or came from another commit.
