# #11982 perf-regression c59d9eefd: false positive
PR #11977 changes only docs/, tools/classmap.json, tools/raidcmdcheck.mjs and tools/stages.d/*.json. No src/ change, so it cannot move gen/remesh/entity-tick timings. All five metrics moved together, which points to runner noise.
