# #11966 perf-regression false positive
PR #11962 (merge 4ee632ec0) changes only tools/classmapcheck.mjs, no src/. The runtime cannot have changed; the delta is runner noise.
