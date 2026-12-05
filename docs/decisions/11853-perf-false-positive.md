# 11853 perf-regression false positive

PR #11851 (fdc2026b1) changes only `Spawn.borderContainsChunk` in src/07l_spawn.js (a spawn-tick border test) plus a tools check. Worldgen (micro.genMsPerChunk) and meshing (micro.remeshMsPerSection) never call it, so it cannot move those numbers. Runner noise.
