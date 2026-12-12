# #11933: perf-regression at 8e8082b0e (PR #11931) is a false positive
The PR touches only tools/inhabitedcheck.mjs and docs/audits/classmap.md; nothing in src/ or build.mjs changed, so the low.worldMB/arenaMB deltas are runner noise, not caused by it.
