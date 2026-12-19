# #11860: perf-regression at 3677ffec8 (PR #11858) is a false positive
Merge 3677ffec8 has an empty diff against its first parent 346fa87c1 and the PR side touches only tools/ (no src/). No runtime code changed; the +20-27% across gen, remesh, entity tick and frame time is runner noise.
