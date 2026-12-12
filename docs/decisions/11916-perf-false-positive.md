# #11916: perf-regression at efd439fae (PR #11911) is a false positive
The PR touches only tools/ (coveredblockcheck, infra/coveredblock, infra/land, core.json, stages.d); nothing in src/ or build.mjs changed, so the low/micro timing deltas are runner noise, not caused by it.
