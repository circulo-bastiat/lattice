# #12042 perf-regression 0fff14c55 (PR #12039): false positive

PR #12039 changes only docs/audits/classmap.md, tools/classmap.json, tools/particle11606check.mjs and
tools/stages.d/particle11606check.json. No src/ file changed, so the shipped engine is identical; the
shift in low.meanMs/p95Ms, genMsPerChunk, remeshMsPerSection and entityTickMs60 is runner noise.
