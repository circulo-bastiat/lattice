# #12190 perf-regression 57c85d42e (PR #12186): false positive
The commit changes only docs/audits/classmap.md, tools/classmap.json and tools/entityrenderauditcheck.mjs; no src/ file.
A uniform ~25% slowdown across unrelated metrics (gen, remesh, entity tick, frame time) is runner noise.
