# AUDIT-C1 (#12873): checks that report no assertion count or silently SKIP

Part of #11464. Measured by running stages through the real suite path (`node tools/suite.mjs --core`, and `--fast` in part), not from titles.

## Class and cause
`tools/suite.mjs` already printed a warning for check stages that report no assertion count, but a stage that printed neither an
assertion count nor a "<n> breaks caught" line still passed green, and so did SKIP + exit 0.
The static gate `tools/vacuitycheck.mjs` (#7708, waivers in `tools/vacuity-waivers.json`) covers source patterns V1-V4; this audit adds the RUNTIME gate.

## Fix (the class)
- `tools/infra/proof.mjs`: `hasProof(out, asserts)` - an assertion count, or "<n> breaks caught" / "breaks caught ... n" / "<n> anti-vacuity breaks" / a ✓ line.
- `tools/suite.mjs`: a passing `check` stage without proof now FAILS with `NO PROOF ...`, unless named (with an issue) in `tools/noproof-known.json` (empty).
  A SKIP-and-exit-0 stage prints no proof, so it fails too. The assertion-count regex also reads `N passed,` / `N ok,` / `N assertions, M failed` summaries.
- `tools/noproofcheck.mjs` (stage `noproofcheck`): accepts 5 real formats, refuses 5 bare outputs (5 breaks caught).

## Measured
- `--core`: the old warning listed 103 check stages with no assertion count; all but `aicheck` print breaks caught, so only `aicheck` was a real offender
  ("58 ok, 10 anti-vacuity breaks caught": format unrecognised; now recognised).
- `--fast`, partial (about 730 of ~2000 stages, alphabetical `a`..`g`): offenders avoidboxcheck and canefeaturecheck (had anti-vacuity probes but printed no count:
  fixed, they now print `N anti-vacuity breaks caught`), blazeghastcheck and enchhelpercheck (had counts in an unrecognised summary format: fixed in the regex).

## Left
left: `--fast` stages after `ghastclassescheck` and all browser stages were not measured with the new gate. The first full-suite run lists any `NO PROOF` row;
fix each as a check that prints its count and breaks, or add it to `tools/noproof-known.json` with an issue.
