# #11923: perf-regression at 03daf24a5 (PR #11920) is a false positive
The PR touches only tools/ (miningmutcheck, mutate/floor.json, mutate/out/mining.json, stages.d/miningmutcheck.json); nothing in src/ or build.mjs changed, so the low/micro timing deltas are runner noise, not caused by it.
