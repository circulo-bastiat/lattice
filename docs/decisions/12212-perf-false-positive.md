# #12212 perf-regression false positive
PR #12209 (merge 5eb17e808) changes only docs/tools (classmap.md, structmapcheck.mjs, its stage json), no src. The low/micro timing shifts cannot come from it; measurement noise or an earlier src change.
