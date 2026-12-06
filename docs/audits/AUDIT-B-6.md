# AUDIT-B-6 — src/07k_goals.js, 07l_spawn.js, 07m_breed.js (10.9k lines) — #12862

Method: every `X.name =` export of the 3 files, counted as a whole word over src/ + tools/ (+json); grep OWED/TODO/FIXME/HACK.

## OWED rows
- `Ai.OWED` (07k), `Spawn.OWED`, `Village.OWED`, `Diff.OWED = []` (07l), `Br.OWED` (07m): all are mixed prose/STRUCK history rows; Diff.OWED is an empty array with a comment, kept (read by comments only). Rows read as "STRUCK" are history, not live gaps; none produced a new issue this pass.
- No TODO/FIXME/HACK in the 3 files.

## Dead exports — DELETED (only the definition existed in the whole repo, git grep)
`Ai.FLOAT_ACCEL`, `Ai.currentPath`, `Ai.PATROL_GROUP_RADIUS_SQ` (07k). 07l and 07m: no dead exports.
Checked: build exit 0 and the goal/spawn/breed checks (see hand-off).

left: line-by-line .decomp comparison; duplicate-constant sweep; private-function dead-code sweep; pruning of STRUCK history rows in the OWED arrays.

## #13434 AUDIT-B6-R2 — 07k_goals.js 1971-3940, .decomp comparison (partial; tools/decomplookgoalcheck.mjs)
- LookAtEntityGoal (`Ai.LookAtPlayerGoal`): chance roll, lookTime 40+nextInt(40), LOOK request = match. BUG fixed: `shouldContinue` used the eye-based distance of canStart; vanilla uses `mob.squaredDistanceTo(target)` (feet). BUG fixed: `tick` decremented lookTime even when the target was dead; vanilla gates both lookAt and `lookTime--` on `target.isAlive()`.
- LookAroundGoal (`RandomLookAroundGoal`): match (nextFloat<0.02, nextDouble angle, 20+nextInt(20), continue >= 0).
- WanderAroundGoal / WaterAvoidingRandomStrollGoal: roll nextInt(120), despawn>=100 refusal, ignoreChanceOnce = match. Benign deviation: the engine picks the target in `start` not `canUse`, so `ignoringChance` is cleared even when no target is found (vanilla keeps it until a target is found).
left: Fuzzy/MoveThroughVillage/GoToWalkTarget/WolfBeg, MeleeAttack, BreakDoor/Vindicator*, Ravager*, bow/crossbow/ProjectileAttack, target goals (1971-3940 remainder).
