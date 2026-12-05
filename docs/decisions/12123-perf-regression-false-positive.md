# #12123 perf-regression c7c5fc338 (PR #12118): false positive
PR #12118 (#11658) changed only docs/audits/classmap.md, tools/classmap.json, tools/goat11658check.mjs and its stage json. No src/ file changed, so dist/mclite.html is unchanged and low.worldMB/low.arenaMB cannot have moved because of it; the +12% is measurement noise.
