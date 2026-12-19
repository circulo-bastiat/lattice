# #12147 perf-regression false positive

PR #12140 (2553ee120) changes only docs/audits/classmap.md, tools/classmap.json and a new check (tools/gotowardslooktarget11667check.mjs + stage json). No src/ change, so it cannot move remeshMsPerSection or entityTickMs60. Runner noise.
