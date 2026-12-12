# #11943: perf-regression 40ee8cc3a (PR #11937) is a false positive
PR #11937 changes only tools/stages.d/structrestwirecheck.json (no src/), so it cannot change worldMB/arenaMB. The measured jump comes from an earlier change or measurement noise.
