# #12047 perf-regression bd43338b5 (PR #12043): false positive

PR #12043 changes only docs/audits/classmap.md, tools/classmap.json, tools/title11608check.mjs and tools/stages.d/title11608check.json. No src/ change, so it cannot move frame time, genMsPerChunk, remeshMsPerSection or entityTickMs60. The jump is runner noise.
