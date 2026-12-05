# AUDIT-B-6 — src/07k_goals.js, 07l_spawn.js, 07m_breed.js (10.9k lines) — #12862

Method: every `X.name =` export of the 3 files, counted as a whole word over src/ + tools/ (+json); grep OWED/TODO/FIXME/HACK.

## OWED rows
- `Ai.OWED` (07k), `Spawn.OWED`, `Village.OWED`, `Diff.OWED = []` (07l), `Br.OWED` (07m): all are mixed prose/STRUCK history rows; Diff.OWED is an empty array with a comment, kept (read by comments only). Rows read as "STRUCK" are history, not live gaps; none produced a new issue this pass.
- No TODO/FIXME/HACK in the 3 files.

## Dead exports — DELETED (only the definition existed in the whole repo, git grep)
`Ai.FLOAT_ACCEL`, `Ai.currentPath`, `Ai.PATROL_GROUP_RADIUS_SQ` (07k). 07l and 07m: no dead exports.
Checked: build exit 0 and the goal/spawn/breed checks (see hand-off).

left: line-by-line .decomp comparison; duplicate-constant sweep; private-function dead-code sweep; pruning of STRUCK history rows in the OWED arrays.
