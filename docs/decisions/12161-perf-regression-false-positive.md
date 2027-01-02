# #12161 perf-regression false positive

PR #12155 (e73d5322a) changes only docs/audits/classmap.md, tools/classmap.json, tools/fly11672check.mjs and its stage json. No src/ change, so it cannot move low.worldMB or low.arenaMB. Measurement noise.
