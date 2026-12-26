# #11870: perf-regression at c5230d4c0 (PR #11867) is a false positive
The PR's src/ changes are two comment lines (06_atlas.js, 07j_entityrender.js); no runtime code changed, so the +16-26% is runner noise.
