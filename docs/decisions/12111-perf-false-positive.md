# #12111 perf-regression 45cb2919a (PR #12105): false positive

PR #12105 changes only docs/audits/classmap.md, tools/classmap.json, tools/equip11650check.mjs and tools/stages.d/equip11650check.json. No src/ change, so it cannot move gen/remesh/entity-tick timings. The deltas are runner noise.
