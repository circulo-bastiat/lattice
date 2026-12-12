# #11975: perf-regression false positive

PR #11972 (merge 7ce2676f3) changes only docs/audits/classmap.md, tools/advtriggerscheck.mjs,
tools/classmap.json and tools/stages.d/advtriggerscheck.json. No src/ file changed, so it cannot
move low.meanMs, genMsPerChunk, remeshMsPerSection or entityTickMs60. Runner noise. No code change.
