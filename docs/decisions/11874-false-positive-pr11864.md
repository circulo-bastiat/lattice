# #11874 perf-regression false positive (PR #11864)
Commit 281e09cd0 changes in src only comment lines (verified: no non-comment +/- lines in `git show 281e09cd0 -- src`), plus docs and tools/classmap.json. It cannot move gen, remesh, entity-tick or frame times; the deltas are runner noise. No code change.
