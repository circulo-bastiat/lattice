# #12221: perf-regression for 2b3f90480 (PR #12218) is a false positive

PR #12218 (2b3f90480) changed only `docs/audits/classmap.md`, `tools/classmap.json`,
`tools/stages.d/structurepiececheck.json` and `tools/structurepiececheck.mjs`.
No `src/` or worker file changed, so it cannot affect the reported metrics. The deltas are runner noise.
Verified with `git show --stat 2b3f90480`. No engine change is needed.
