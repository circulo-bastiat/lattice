# #12066 perf-regression 3a875813f (PR #12058): false positive

PR #12058 changes only docs/audits/classmap.md, tools/advscreen11619check.mjs, tools/classmap.json and tools/stages.d/advscreen11619check.json. No src/ change, so it cannot move the low/micro timings (meanMs, p95Ms, genMsPerChunk, remeshMsPerSection, entityTickMs60). The jump is runner noise.
