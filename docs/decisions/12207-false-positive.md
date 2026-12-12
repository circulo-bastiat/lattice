# #12207 perf-regression b60e8cad9 (PR #12203): false positive
PR #12203 adds only tools/statclassescheck.mjs and tools/stages.d/statclassescheck.json; no src/ change, so the shipped engine is unchanged. The deltas are runner noise.
