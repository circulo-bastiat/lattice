# #12063 perf-regression a53abf87a (PR #12056): false positive

PR #12056 changes only docs/audits/classmap.md, tools/classmap.json, tools/stats11618check.mjs and tools/stages.d/stats11618check.json. No src/ change, so it cannot move the low/micro timings. The jump is runner noise.
