# #11844: perf-regression for b8f609246 (PR #11838) is a false positive

PR #11838 (b8f609246) changed only `docs/audits/classmap.md`, `tools/classmap.json`,
`tools/seekwateraudit11484check.mjs` and `tools/stages.d/seekwateraudit11484check.json`.
No `src/` or worker file changed, so it cannot affect low.meanMs/p95Ms, micro.genMsPerChunk,
micro.remeshMsPerSection or micro.entityTickMs60. The deltas are runner noise.
Verified with `git show --stat b8f609246`. No engine change is needed.
