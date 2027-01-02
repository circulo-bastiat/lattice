# #12053 perf-regression 49bbcf371 (PR #12050): false positive

PR #12050 changes only docs/audits/classmap.md, tools/classmap.json, tools/cmdscreen11613check.mjs and tools/stages.d/cmdscreen11613check.json. No src/ change, so it cannot move low.worldMB or low.arenaMB. The jump is runner noise.
