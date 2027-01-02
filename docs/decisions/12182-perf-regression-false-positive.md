# #12182 perf-regression b5f9d154c (PR #12177): false positive

PR #12177 changes only docs/audits/classmap.md, tools/classmap.json and tools/entityrenderauditcheck.mjs. No src/ file changed, so the engine cannot have regressed; the shift is runner noise.
