# 13899 — stale chunkgen golden: refuse at `go.mjs done`

Chose **refuse**, not auto-regenerate. A regenerated golden says "chunks changed on purpose"; auto-committing it would hide an accidental worldgen regression (the very thing the golden exists to catch). The author must run `node tools/chunkgenprofile.mjs --golden --write`, review the diff and commit it.

`go.mjs done --finished` diffs the branch against master; if it touches a file in `tools/chunkgengate.mjs` CHUNKGEN_DEPS (taken from what the check really loads: `WORKER_FILES` from loadsrc.mjs, loadsrc's helpers, the profile tool and the check) it runs chunkgengoldencheck in the clone and dies with the command when red. Non-worldgen PRs never run it. Proof: `chunkgengatecheck`.
