# #12061 perf-regression 44c7b2eaa (PR #12055): false positive

PR #12055 changes only docs/audits/classmap.md, tools/classmap.json, tools/gui15b11617check.mjs and tools/stages.d/gui15b11617check.json. No src/ change, so it cannot move frame time, genMsPerChunk or entityTickMs60. The jump is runner noise.
