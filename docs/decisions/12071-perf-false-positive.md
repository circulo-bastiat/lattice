# #12071 perf-regression ae986579e (PR #12062): false positive

PR #12062 changes only docs/audits/classmap.md, tools/classmap.json, tools/creative11621check.mjs and tools/stages.d/creative11621check.json. No src/ change, so it cannot move the low timings (meanMs, p95Ms). The jump is runner noise.
