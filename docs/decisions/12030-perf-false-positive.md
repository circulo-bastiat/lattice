# #12030 perf-regression 8de4f6681 (PR #12026): false positive
PR #12026 changes only docs/audits/classmap.md, tools/classmap.json and tools/poi11600check.mjs + its stage json; no src/ change, so the runtime numbers cannot have moved from it (runner noise).
