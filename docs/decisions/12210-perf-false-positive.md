# #12210 perf-regression false positive
PR #12196 (merge 1dbb8c2af) changes only docs/tools (classmap, brewregcheck, stage json), no src. The low.trisPerFrame/worldMB/arenaMB shifts cannot come from it; measurement noise or an earlier src change.
