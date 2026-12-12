# #12028 perf-regression 802d646aa (PR #12025): false positive

PR #12025 changes only docs/audits/classmap.md, tools/classmap.json, tools/player11597check.mjs and tools/stages.d/player11597check.json. No src/ change, so it cannot move trisPerFrame, worldMB or arenaMB. The jump is runner noise.
