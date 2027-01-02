# #11880: perf-regression at 2384ff9e4 (PR #11877) is a false positive
The PR changes one comment line in src/03_section.js; no runtime code changed, so the worldMB/arenaMB deltas are runner noise.
