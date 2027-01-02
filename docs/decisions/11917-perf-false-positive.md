# #11917: perf-regression false positive

PR #11914 (merge 41aeda49f) changes only docs/ and tools/ (mutation checks, stages.d, classmap). No src/ change, so it cannot move low.meanMs, low.p95Ms or micro.genMsPerChunk; the deltas are runner noise.
