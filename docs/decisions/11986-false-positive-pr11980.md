# #11986: perf-regression false positive (PR #11980)

PR #11980 (99a04a06e) changes only docs/ and tools/ (classmap, redstonegateproofcheck + stage). No src/ change, so it cannot affect low.meanMs, genMsPerChunk, remeshMsPerSection or entityTickMs60. Runner noise. No action.
