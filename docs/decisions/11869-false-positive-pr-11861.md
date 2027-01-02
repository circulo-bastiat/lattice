# #11869 perf-regression 22f0950d0 (PR #11861): false positive
PR #11861 only added comment lines to src files, a decision note and classmap docs/json. No executable change, so gen/remesh/entity timings cannot move; runner noise.
