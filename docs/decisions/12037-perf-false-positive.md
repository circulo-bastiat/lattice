# #12037 perf-regression ad2247fd1 (PR #12032): false positive

PR #12032 changes only docs/audits/classmap.md, tools/classmap.json, tools/entityrender11599ccheck.mjs and tools/stages.d/entityrender11599ccheck.json. No src/ change, so it cannot move frame time, genMsPerChunk, remeshMsPerSection or entityTickMs60. The jump is runner noise.
