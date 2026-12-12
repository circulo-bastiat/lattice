# #12173 perf-regression e9fe23068 (PR #12168): false positive
PR #12168 changes only docs/audits/classmap.md, tools/classmap.json, tools/entityrenderauditcheck.mjs and a stage json. No src/ change, so it cannot move runtime perf. The deltas are runner noise.
