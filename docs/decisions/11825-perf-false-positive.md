# #11825: perf-regression at 69d917a5c (PR #11822) is a false positive

PR #11822 (merge 69d917a5c) changes only `tools/goalaudit11484check.mjs` (9 lines), which is not in
`dist/mclite.html`. Worldgen, remesh, entity tick and frame mean/p95 all rose 22-29% together: runner noise,
not a code regression. No runtime change was made.
