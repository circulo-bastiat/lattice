# #11998 perf-regression 799b0bea5 (PR #11991): false positive
PR #11991 changes only docs/audits/classmap.md, tools/classmap.json, tools/oxidize11580check.mjs and tools/stages.d/oxidize11580check.json. No src/ change, so the shipped engine is identical; the timing deltas are runner noise.
