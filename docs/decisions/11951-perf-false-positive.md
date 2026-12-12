# #11951: perf-regression at c601c5c3b (PR #11946) is a false positive
The PR touches only tools/stages.d/waterfeatwirecheck.json (one line); nothing in src/ or build.mjs changed, so the low.meanMs/p95Ms and micro gen/remesh/entityTick deltas are runner noise, not caused by it.
