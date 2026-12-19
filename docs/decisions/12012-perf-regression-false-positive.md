# #12012 perf-regression 003c59f75 (PR #12007): false positive

PR #12007 changes only docs/audits/classmap.md, tools/classmap.json, tools/enderman11589check.mjs and tools/stages.d/enderman11589check.json. No src/ change, so the built mclite.html cannot differ; the timing delta is runner noise.
