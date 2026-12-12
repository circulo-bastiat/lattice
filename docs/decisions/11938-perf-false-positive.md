# #11938: perf-regression at 8206a69bb (PR #11934) is a false positive
The commit touches only docs/audits/classmap.md (1 line); nothing in src/ or build.mjs changed, so the low/micro timing deltas are runner noise, not caused by it.
