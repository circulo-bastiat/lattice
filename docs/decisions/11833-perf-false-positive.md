# #11833 perf-regression 60708e959 (PR #11830): false positive

PR #11830 touches only docs/audits/classmap.md, tools/classmap.json and tools/usebehaviourcheck.mjs.
None of these are in src/ or the shipped dist/mclite.html, so it cannot change low.meanMs, low.p95Ms or micro.entityTickMs60. The shift is runner noise.
