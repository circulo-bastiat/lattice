# AUDIT-C3 (#12875): flaky checks by class, and stages the lander selection never picks

Part of #11464. Measured from the real records: the 72 `master is red` issues (open and closed) whose body has a `**N red** - ids` headline, the
failure text in their bodies, `tools/core.json`, `tools/infra/tia.mjs select` and `tools/stage-times.json`. Not from titles.

## 1. Flake classes (72 full-suite reds: 47 single-stage, 25 multi-stage)
Stages red in more than one `master is red` issue: cullcheck 14, mobpackcheck 7, lumacheck 7, classmapcheck 6, mobinteractcheck 6, bowdrawcheck 5, titlecheck 4,
gitnopopupcheck 3, g18ccheck 3, mobdrawcheck 3, diagcheck 3.

| class | stages | signature in the red body | disposition |
|---|---|---|---|
| browser page command wedges under SwiftShader/runner load | cullcheck, diagcheck, backendcheck, titlecheck, lumacheck ("0 of 139 frames scorable"), g18ccheck ("world quiet enough: 223 px") | prints its sections, then dies at `tools/cdp.mjs:129` (rethrown uncaughtException), or a settle precondition fails | #13016 (fix in cdp.mjs by class: one bounded retry with the same seed, persistent wedge still fails) |
| unseeded/timing agent behaviour | mobpackcheck ("both zombies keep e.target === player ... no flicker" once in 7), mobinteractcheck, bowdrawcheck | one assertion fails, the rest of the file is green | measured in section 3 (#13076): mobpackcheck 18/20, mobinteractcheck 19/20; bowdrawcheck 20/20 |
| generated doc stale | classmapcheck (6), owedcommentcheck | `docs/audits/classmap.md verdict line is stale` | deterministic, not a flake: fixed by regenerating; `classmapregencheck` is in core |
| infra/mirror text rules | gitnopopupcheck (3) | a new workflow file lacks `-c credential.helper=` | deterministic, caught at the lander only if the file is in the diff |
| mass reds (`10 red`, 3 issues) | many | one infrastructure fault | not stage flakes |

Noise floors for picture checks already live in `tools/noisefloors.json` (`noisefloorcheck`): 16 floors, none owed.

## 2. Selection-miss (stages the lander can never pick)
The lander runs `core.json` (205 checks) plus `tia.mjs select`, which only considers `kind: check` stages, never quarantined ones, and never ids matching the pilot rule.
`node tools/selectionmiss.mjs` (new) prints the classes:

| class | stages | recorded s | untimed |
|---|---|---|---|
| core | 205 | 0 | 205 |
| selectable (picked when a read file changes, or by the 5 % branch sample) | 1603 | 0 | 1603 |
| browser (never picked by TIA; run only when a PR names them) | 63 | 482 | 62 |
| quarantined | 13 | 0 | 13 |
| pilot (`lockstep-<x>` real-server runs; owned by the full run and the pilot farm) | 458 | 422 | 317 |

**Real miss found and fixed:** the pilot rule was `/^lockstep[-_]/`, so the infra check `lockstep-tablecheck` (no server, ~1 s; the comment said only `lockstep<x>check` without a separator was infra) was classed a pilot and could never be selected by a change to `src/07zb_creeper.js`, which it exists to catch. The rule is now `/^lockstep[-_]/ && !/check$/` in `tools/infra/tia.mjs`; `tools/tiacheck.mjs` gained a case and a break (18 breaks caught); `tools/selectionmisscheck.mjs` (new stage, 4 breaks caught) keeps the classifier equal to the tia rule. `lockstep-rowcheck` was already in core.

## 3. Runtime table
`stage-times.json` holds seconds for 179 of 2341 stages, and 37 of those ids no longer name a stage. The table above is therefore nearly empty for core and selectable checks: filed as #13017 with the cause to locate.

## Left
left: per-stage runtime table (#13017); left: fix of the cdp.mjs wedge class (#13016); decision on TIA paths is in section 3.

## 3. Repeat-run measurement (#13076)
Each check run 20 times alone, in the foreground (`node tools/suite.mjs --only <id>`, one browser at a time, 4-core runner, 2026-12-04).

| check | runs | passed | pass rate | failure seen |
|---|---|---|---|---|
| mobpackcheck | 20 | 18 | 90 % | both fails: "25 assertions, 1 failures, 4 breaks caught" (5 expected); section d's frozen-zombie anti-vacuity line printed with the zombie unmoved (0.000) |
| mobinteractcheck | 20 | 19 | 95 % | "the golem actually landed real damage on it": target health still 20 (a live attack never landed in the sampled window) |
| bowdrawcheck | 20 | 20 | 100 % | none (its 5 red-issue appearances were under full-suite load) |
| bellrendercheck | 20 | 20 | 100 % | none |
| skyviewcheck | 20 | 20 | 100 % | none |

Reading: bellrendercheck and skyviewcheck are stable when run alone; bowdrawcheck too. The two failing checks are both **agent-behaviour** (a golem attack
that has a cooldown/path before it connects; zombies' pathing in a fixed window), failing at 5-10 % even on an otherwise idle box, so it is
seed/tick-window sensitivity, not only load timing. Class fix owed: sample until the event happens (bounded by a tick budget) instead of a fixed window - filed as part of the next audit step.
The mobpackcheck failing assertion line is not in the suite's trimmed output (the failure list printed none); the 4-vs-5 breaks count is the signature.

TIA decision for the 63 browser stages: none get a TIA path. They run 50 s+ each, one browser at a time (D-281), and the full suite runs them every 2 hours on the mirror; a PR that touches one names it with `--only`. Exception worth doing later: the agent-behaviour ones above, once made deterministic.
