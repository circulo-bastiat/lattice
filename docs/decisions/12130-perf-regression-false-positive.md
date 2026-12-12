# #12130 perf-regression false positive

PR #12125 (38f1f72aa) changes only docs/audits/classmap.md, tools/classmap.json and a new check (tools/hoglin11661check.mjs + stage json). No src/ change, so it cannot move low.meanMs, low.p95Ms, genMsPerChunk or remeshMsPerSection. Runner noise.
