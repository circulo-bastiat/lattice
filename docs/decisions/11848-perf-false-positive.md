# 11848 perf-regression false positive

PR #11846 (237d62292) touches only tools/enchclassescheck.mjs and its stage json; no src, so it cannot move gen/remesh/frame times. Runner noise.
