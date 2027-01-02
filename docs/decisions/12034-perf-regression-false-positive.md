# #12034 perf-regression e1065e58b (PR #12029): false positive

PR #12029 changes only docs/audits/classmap.md, tools/carvers11601check.mjs, tools/classmap.json and
tools/stages.d/carvers11601check.json. No src/ file changed, so the shipped engine is identical; the
shift in low.meanMs/p95Ms, genMsPerChunk and entityTickMs60 is runner noise.
