# #11930: perf-regression at a99201ebe (PR #11926) is a false positive
The PR touches only tools/ (goalmutantscheck, classmap.json, stages.d) and docs/audits; nothing in src/ or build.mjs changed, so the low/micro timing deltas are runner noise, not caused by it.
