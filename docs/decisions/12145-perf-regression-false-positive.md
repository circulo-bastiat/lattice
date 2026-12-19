# 12145: perf-regression false positive
PR #12138 changes only docs/audits/classmap.md, tools/classmap.json and tools/entityrenderauditcheck.mjs: no src, so no runtime effect on low.meanMs/p95Ms. Benchmark noise.
