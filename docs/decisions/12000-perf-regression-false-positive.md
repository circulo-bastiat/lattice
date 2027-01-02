# #12000: perf-regression false positive

PR #11994 (merge 1749d057e) changes only docs/audits/classmap.md, tools/classmap.json,
tools/goals11582check.mjs and tools/stages.d/goals11582check.json. No src/ file changed,
so it cannot move the low/micro timings. Runner noise. No code change.
