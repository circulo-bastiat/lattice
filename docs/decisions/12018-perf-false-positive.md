# #12018 perf-regression bf2b5ef95 (PR #12015): false positive
PR #12015 changes only docs/audits/classmap.md, tools/classmap.json, tools/xporb11593check.mjs and tools/stages.d/xporb11593check.json. No src/ change, so the shipped engine is identical; the timing deltas are runner noise.
