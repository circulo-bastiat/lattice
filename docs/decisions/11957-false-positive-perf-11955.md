# #11957 perf-regression false positive
PR #11955 (merge 200194dd4) changes only tools/classmap.json and tools/waterfeatwirecheck.mjs, no src/. The runtime cannot have changed; the delta is runner noise.
