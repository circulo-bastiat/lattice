# #12226 perf-regression false positive
PR #12219 (merge 2ae5b4cfe) changes only docs/tools (classmap.md, classmap.json, patrolgroupcheck.mjs, its stage json), no src. The low/micro timing shifts cannot come from it; measurement noise or an earlier src change.
