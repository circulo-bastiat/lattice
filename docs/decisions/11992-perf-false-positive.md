# #11992 perf-regression 401d7a92d (PR #11988): false positive

PR #11988 changes only docs/audits/classmap.md, tools/classmap.json and tools/end04zaproofcheck.mjs plus its stage json. No src/ change, so it cannot move engine timings. The jump is runner noise.
