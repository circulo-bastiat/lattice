# #11947: perf-regression at 8291a1895 (PR #11945) is a false positive
The PR touches only tools/blockboxcheck.mjs, tools/classmap.json, tools/stages.d/blockboxcheck.json and docs/audits/classmap.md; nothing in src/ or build.mjs changed, so the low.worldMB/arenaMB deltas are runner noise, not caused by it.
