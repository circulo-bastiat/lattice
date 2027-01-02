# #11989: perf-regression false positive

PR #11987 (merge 7be3e5975) changes only docs/audits/classmap.md, tools/classmap.json,
tools/rabbitaudit11576check.mjs and tools/stages.d/rabbitaudit11576check.json. No src/ file changed,
so it cannot move low.worldMB or low.arenaMB. Runner noise. No code change.
