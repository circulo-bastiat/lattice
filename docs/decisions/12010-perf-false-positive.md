# #12010 perf-regression b967800ea (PR #12005): false positive

PR #12005 changes only docs/audits/classmap.md, tools/classmap.json and tools/mapcontent11588check.mjs plus its stage json. No src/ change, so it cannot move engine timings. The jump is runner noise.
