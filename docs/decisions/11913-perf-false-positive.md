# #11913: perf-regression at 782fd0d4e (PR #11909) is a false positive
The PR touches only tools/ (classmapregencheck, lander scripts, core.json); nothing in src/ or build.mjs changed, so the worldMB/arenaMB deltas are not caused by it.
