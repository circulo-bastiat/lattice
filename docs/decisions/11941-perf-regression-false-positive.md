# #11941 perf-regression 0dbb72d80 (PR #11935): false positive
PR #11935 changed only docs/audits/classmap.md, tools/classmap.{json,mjs}, tools/fortresswirecheck.mjs. No src/ or build change, so it cannot move gen/mesh/entity timings. Runner noise.
