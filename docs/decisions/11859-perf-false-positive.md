# 11859 perf-regression false positive

PR #11854 (830cdb680) touches only docs/audits/classmap.md, tools/classmap.json, tools/netherterrainaudit11493check.mjs and its stage json; no src, so it cannot move gen/remesh/frame/entity times. Runner noise.
