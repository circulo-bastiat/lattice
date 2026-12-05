# AUDIT-C: duplicate lockstep stages (#12874, part of #11464)

Method (measured on the real stage files, not titles): every `tools/stages.d/*lockstep*.json` stage was loaded; its script was
fingerprinted by the engine call (`engineZombieTrace(salt, {mob,...})`), the compared field list `F`, the `SALTS` expression and the stage args.

| | count |
|---|---|
| lockstep stage files before | 522 (522 stages, one per file) |
| stages sharing file+args (or identical script content) | 0 |
| stages with the same engine call (mob, opts), same F, same SALTS | 4 groups |
| lockstep stage files after (endermitechase) | 521 |
| lockstep stage files after (bat/dolphin/vindicator merge) | 518 |
| lockstep stage files after (cat merge, union F pos/vel/yaw/pitch/headYaw/onGround) | 517 |
| lockstep stage files after (cave_spider merge, union F incl vel, faults folded into lockstep-cave_spider) | 516 |
| lockstep stage files after (husk merge: `lockstep_husk`+`tools/lockstep-husk-20.mjs` folded into `lockstep-husk`, union F pos/yaw/pitch/headYaw/onGround/target/attackTicks/health, 4 faults added, 9 breaks caught) | 515 |
| lockstep stage files after (creeper merge: `lockstep_creeper`+`lockstep-creeper-20.mjs` folded into `lockstep-creeper`, 5 tick-exact faults added) | 514 |
| lockstep stage files after (zombie merge: `lockstep-zombie`+`lockstep-zombiechase` folded into `lockstep-zombie-20`; identical engine call, F and salts (zombiechase's 3 salts are a subset); its target/closes-in/strikes asserts and a yaw tamper folded in; table rows + report rows removed) | 512 |
| lockstep stage files after (turtle merge: `lockstep-turtle` deleted; same engine call and 20 salts as `lockstep-turtlewalk`, whose F pos/yaw/pitch/headYaw/onGround is a superset and whose tampers cover every one of its own; table + report rows removed) | 511 |
| lockstep stage files after (parrot merge: `lockstep_parrot`+`lockstep-parrot-20.mjs` folded into `lockstep-parrot`; engine call and 20 salts identical, union F pos/vel/yaw/pitch/target/attackTicks/health, per-salt rerun + vel/early-drift/pitch faults added, 8 breaks caught; no table/report row existed for the deleted one) | 510 |
| lockstep stage files after (donkey merge: `lockstep_donkey`+`lockstep-donkey-20.mjs` folded into `lockstep-donkey`; same engine call and 20 salts, union F pos/vel/yaw/pitch/headYaw/onGround, vel/pitch/headYaw/onGround faults added, 7 breaks caught; table row kept) | 509 |
| lockstep stage files after (8-pair merge: iron_golem, mooshroom, ravager, sheep, piglin, snow_golem, vex, wandering_trader; each `lockstep_X`+`lockstep-X-20.mjs` folded into `lockstep-X`: identical engine call and 20 salts, union F, a per-field tamper loop over every F field at tick 77, same-salt rerun on union F, mob-moves check; 11-14 breaks caught each; `lockstep_X` stage ids deleted, plain ids kept so table rows stay covered) | 501 |

## The 4 groups
- `lockstep-endermite` = `lockstep-endermitechase`: scripts differ in ONE message string (diff proved). **Merged**: deleted
  `lockstep-endermitechase` (stage, script, its row in `tools/golden/lockstep-table.tsv` and `docs/decisions/lockstep-report.md`).
  Grep: only those four places referenced it. lockstep-tablecheck, lockstep-rowcheck, lockstep-endermite pass (3/5 breaks caught).
- `lockstep-bat`/`lockstep_bat`, `lockstep-dolphin`/`lockstep_dolphin`, `lockstep-vindicator`/`lockstep_vindicator`: compareTraces is
  bit-exact (trace.mjs line 5, no tol), so tamper size (1e-9 vs 1e-6) and tick are not coverage. **Merged**: the plain stages' unique
  assertions (dolphin: row fields/never-moved/`air` tamper; vindicator: closes-in/strikes/idle<=2/pitch tamper) were folded into the
  `-20` scripts, the plain scripts+stages deleted, and the `-20` stages renamed to `lockstep-<mob>` so the lockstep table rows stay
  covered. Table regenerated; bat/dolphin/vindicator, lockstep-tablecheck, lockstep-rowcheck pass (5/7/7 breaks caught).

## Other families
Mob-name pairs (`lockstep-X` vs `lockstep_X`, ~40 groups) have the same mob and 20 salts but a different F list or different salts, so
they are not duplicates by this fingerprint. `-lane`/`-server`/`beelane` variants differ in engine call or in assertions (bee: referee
stings scenario vs chase lane; `lockstep-bee-lane` vs `lockstep_bee20` same call but F differs).

left: the ~36 (also: donkey/piglin/vex/snow_golem/wandering_trader pairs differ in F) `lockstep-X`/`lockstep_X` pairs with different F (a union script per mob); scripts without an `engineZombieTrace` call
(~370 stages) were not fingerprinted.

## Standing check (this run)
`tools/audit-dupescan.mjs` (stage `audit-dupescan`) fingerprints every lockstep stage script from its text (engineZombieTrace opts + F + SALTS)
and fails on any two sharing one; 118 scripts fingerprinted, 0 duplicate groups now, 2 breaks caught (injected copy reported, changed F not).
Checked by hand: `lockstep-glow_squid` vs `lockstep_glow_squid` differ in the engine call (`pool: true`) and F (`air`), so they are NOT merged
(unequal coverage). The same holds for axolotl (referee scenario script vs trace script).
left: ~35 `lockstep-X`/`lockstep_X` pairs with different F/opts (a union script per mob); ~185 scripts whose F/SALTS are not in the `const F =`/`SALTS =` form are not fingerprinted.

## Run 4 (#12874): 10 more pairs merged (501 -> 491 lockstep stages)
mule ocelot zombie_horse magma_cube silverfish spider strider polar_bear hoglin endermite: `lockstep_X` (script `lockstep-X-20.mjs`) folded into
`lockstep-X` (same `engineZombieTrace(s,{mob:'X'})`, same salts 0..19). Merged script uses the union of both F lists, checks every salt reproduces
itself and tampers every F field at tick 77 (11-13 breaks caught each). The `-20` scripts and `lockstep_X` stages are deleted (grep: no other reference).
NOT merged: fox, slime, phantom (their `lockstep-X` stage runs a referee script, not `lockstep-X.mjs`, so the coverage is not equal).
left: axolotl/glow_squid/guardian (pool opts), ender_dragon/illusioner/stray/shulker (onTick/extra), panda, witch, the minecart/tnt/item/player families, and fox/slime/phantom.

## Run 5 (#12874): trader_llama merged (491 -> 490 lockstep stages)
`lockstep_trader_llama` (`lockstep-trader-llama-20.mjs`) folded into `lockstep-trader_llama`: same `engineZombieTrace(s,{mob:'trader_llama'})`, same salts 0..19.
Union F (pos vel yaw pitch air target attackTicks health), per-field tamper loop at tick 77, 8 breaks caught. Grep: only `tools/stage-times.json` (timing cache) named the deleted ids.
Finding: `target` is null in every row of this lane and `compareTraces` skips null on either side, so a `target` entry in F is vacuous here; the loop skips null fields rather than faking a tamper.
NOT merged: tropical_fish (`lockstep_tropical_fish` omits `pool: true`, a different engine call, so unequal coverage); witch/horse/wither/zombified_piglin/enderman/villager/ghast/elder_guardian
plain stages run referee scripts (server-verdict checks), not the engine trace, so they are not equal coverage.
left: tropical_fish (its `-20` script lacks `pool:true`: fix or delete it), the pool/onTick/extra pairs, minecart/tnt/item/player families, unfingerprinted scripts (~185 non-`const F =` form, ~370 without engineZombieTrace).

## Run 6 (#12874): tropical_fish `-20` deleted (490 -> 489 lockstep stages)
`lockstep_tropical_fish` (`lockstep-tropical-fish-20.mjs`) traced the NON-pool engine call, which the pilot's tropical_fish lane never uses; `lockstep-tropical_fish` traces `{mob,pool:true}` (the real lane). Its unique faults (row shift, faults at ticks 12/40/55/90) were folded into the plain script (10 breaks caught). Grep: only `tools/stage-times.json` named the deleted id.
left: axolotl/glow_squid/guardian pool pairs, onTick/extra pairs, minecart/tnt/item/player families, unfingerprinted scripts.

## Run 7 (#12874): lockstep_guardian `-20` deleted (489 -> 488 lockstep stages)
`lockstep-guardian-20.mjs` called `engineGuardianTrace`, which traces `elder_guardian` (guardianlane.mjs), so `lockstep_guardian` never covered guardian: it duplicated `lockstep_elder_guardian` (same call, salts 0..19, same fields). `lockstep-guardian` traces `{mob:'guardian',pool:true}` (the real lane). Its unique faults (vel@40, air@90, yaw@12, pitch@55, row shift) were folded into `lockstep-guardian.mjs`. Grep: only `tools/stage-times.json` named the deleted id.
left: axolotl/glow_squid pool pairs, onTick/extra pairs, minecart/tnt/item/player families, unfingerprinted scripts.

## Run 8 (#12874): lockstep_panda `-20` deleted (488 -> 487 lockstep stages)
`lockstep-panda-20.mjs` called `engineZombieTrace(s,{mob:'panda'})` over salts 0..19, the same call and salts as `referee/locksteppandacheck.mjs` (its import path differs only because of where it lives). Its unique faults (pos@40, vel@90, bodyYaw@12, headYaw@55, row shift) were folded into the plain script (4 -> 9 breaks caught). Grep: only `tools/stage-times.json` named the deleted id.
left: axolotl/glow_squid pool pairs, witch, onTick/extra pairs, minecart/tnt/item/player families, unfingerprinted scripts.

## Run 9 (#12874): scan widened, nothing left provably duplicate (487 stages unchanged)
`audit-dupescan` now also covers `tools/referee/*lockstep*.mjs` (477 scripts, was 278), and fails on two stages pointing at one script or two scripts with
identical normalised text (4 breaks caught). Result: 0 same-file, 0 identical-text, 0 fingerprint duplicates. The remaining `lockstep-X`/`lockstep_X` pairs
(horse, ghast, enderman, villager, ...) run different scripts (referee scenario vs engine trace), so they are not merged.
left: axolotl/glow_squid pool pairs, onTick/extra pairs, unfingerprinted scripts (need per-pair manual proof).

## Run 10 (#12874): lockstep_glow_squid `-20` deleted (487 -> 486 lockstep stages)
`lockstep-glow_squid-20.mjs` traced `{mob:'glow_squid'}` without `pool:true`, the engine call the pilot's glow_squid lane never uses; `lockstep-glow_squid` traces the real pool lane (+ `air`). Its unique faults (vel@60, pos@5, yaw@12, pitch@55, row shift) were folded into `lockstep-glow_squid.mjs` (5 -> 10 breaks caught). Grep: only `tools/stage-times.json` named the deleted id.
Axolotl NOT merged: `lockstep-axolotl` runs the referee scenario script; `lockstep_axolotl` traces `{pool:true}` without the serverSeed/spawnDraws chain, a different engine call.
left: onTick/extra pairs, minecart/tnt/item/player families, unfingerprinted scripts.

## Run 11 (#12874): lockstep_axolotl `-20` deleted (lockstep stages -1)
`lockstep_axolotl` (`lockstep-axolotl-20.mjs`) traced `{mob:'axolotl',pool:true}` without `serverSeed`/`spawnDraws`, the call #7335 showed is salt-independent and not the pilot's lane; `lockstep-axolotl-lane` (`lockstep-axolotl.mjs`) traces the real call (serverSeed bjf, spawnDraws 4). Its unique faults (pos@40, vel@60, air@90, yaw@12, pitch@55, row shift) were folded into the lane script: 11 breaks caught. Grep: only `tools/stage-times.json` and this doc named the deleted id.
left: onTick/extra pairs, minecart/tnt/item/player families, unfingerprinted scripts.

## Run 12 (#12874): lockstep_stray `-20` deleted (lockstep stages -1)
`lockstep-stray-20.mjs` called `engineZombieTrace(s,{mob:'stray'})` over salts 0..19, the same call and salts as `referee/lockstepstraycheck.mjs` (stage `lockstep-stray`). Its unique coverage (the `vel` field; faults pos@40, vel@60, yaw@12, pitch@55) was folded into the referee script (5 -> 9 breaks caught). Grep: only `tools/stage-times.json` named the deleted id.
Note: `tools/lockstep-stray.mjs` (arrow-RNG lane) is referenced by no stage; it is not a duplicate (different fields), left untouched and owed as an orphan.
left: illusioner/shulker/ender_dragon `-20` pairs (onTick/extra), minecart/tnt/item/player families, unfingerprinted scripts, orphan `tools/lockstep-stray.mjs`.

## Run 13 (#12874): lockstep_illusioner `-20` deleted (lockstep stages -1)
`lockstep-illusioner-20.mjs` called `engineZombieTrace(s,{mob:'illusioner'})` over salts 0..19, the same engine call and salts as `lockstep-illusioner.mjs` (which only adds an `onTick` observer that records arrows, not changing the run). Its unique coverage (`vel` field, vel@90 fault, row shift) was folded into the lane script (5 -> 7 breaks caught). Grep: only `tools/stage-times.json` named the deleted id.
NOT merged: `lockstep_shulker` (lane script passes `extra`, a different engine call), `lockstep_shulker_bullet` (distinct mob, no other stage traces it).
left: ender_dragon pair, minecart/tnt/item/player families, unfingerprinted scripts, orphan `tools/lockstep-stray.mjs`.

## Run 14 (#12874): lockstep_villager `-20` folded into lockstep-villager-lane (483 -> 482 lockstep stage files)
`tools/lockstep-villager-20.mjs` called `engineZombieTrace(s,{mob:'villager'})` over salts 0..19 with the same fields as `lockstep-villager-lane.mjs` (the row that carries the server-rep0 oracle in `golden/lockstep-table.tsv`). Its extra `rng` field and per-field faults (health@77, pos@40, attackTicks@90, yaw@12, rng@55, row shift) were folded into the lane script (6 breaks caught). Grep: only `tools/stage-times.json` named the deleted id (entry removed).
left: onTick/extra pairs, minecart/tnt/item/player families, unfingerprinted scripts.

## Run 16 (#12874): minecart/tnt/item/player families checked, none merged (0 deleted)
Measured by reading the scripts and the pilot results, not the titles:
- `lockstep_minecart_lane20` (`tools/lockstep-minecart-20.mjs`) traces `engineZombieTrace(s,{mob:'minecart'})`, the generic chasescen/runchase call that the pilot's `minecart` lane (`pilot-results/*/minecart-N.json`) uses. `lockstep_minecart` (`referee/minecartraillockstepcheck.mjs`) is a rail-layout reference vs `engine()` over 4 lanes with pos+vel. Different scenario, no overlap; and no other stage covers the pilot lane, so deleting the -20 would drop coverage. Kept. Only reference to its id is its own stage file.
- `lockstep-tnt` (`referee/tntlockstepcheck.mjs`, 207 lines, server-row scenario) vs `lockstep_tnt` (`engineTntTrace` x20 salts): different engine entry, kept.
- `lockstep-item` (`referee/lockstepitemcheck.mjs`) vs `lockstep_item` (`engineItemTrace` x20): kept, same reason.
- `lockstep-player` (`validateInputs`/`heldInput`/`inputPackets` on one script) vs `lockstep_player` (`enginePlayerTrace` over seeded scripts): kept.
`audit-dupescan` still passes (4 breaks caught; 0 same-file, 0 identical-text, 0 fingerprint duplicates).
left: onTick/extra pairs (shulker, ender_dragon family folded earlier), unfingerprinted scripts.

## Run 17 (#12874): lockstep_player_slim merged into lockstep_player (lockstep stages 470 -> 469 scripts)
A text-level scan of the 368 scripts the zombie fingerprint cannot read (engine call + opts + salts) found one provable pair: `lockstep-player-slim-20.mjs` called `enginePlayerTrace(scriptOf(s),T)` over the same 20 seeds, T=60 and the same fault set as `lockstep-player-20.mjs`. Its only unique part (the `player_slim` alias assertion + wrong-alias break) was folded into `lockstep-player-20.mjs` (4 -> 6 breaks caught); stage and script deleted. Grep: only the 5524 decision doc named it (updated).
Not merged (different scenario/constants): spawnwater vs waterspawn (different biomes, TICKS 1000 vs 1200, different thresholds); villagerfarm vs villagergather; other pairs share only a salt expression.
left: onTick/extra pairs.

## Run 18 (#12874): lockstep_shulker `-20` folded into lockstep-shulker (lockstep stage files 469 -> 468)
`lockstep-shulker.mjs` runs `engineZombieTrace(s,{mob:'shulker',extra})` over salts 0..19; `extra` only appends a `bullet` field to each row (observer, no change to the run). `lockstep-shulker-20.mjs` called the same engine call without `extra` over the same salts, so it was a subset. Its unique parts (`health`/row-field/summon-x asserts, health + target faults) were folded into `lockstep-shulker.mjs` (5 -> 7 breaks caught). Grep: only `tools/stage-times.json` (entry removed) named the deleted id.
Checked and NOT merged: `lockstep_shulker_bullet` vs `lockstep-shulkerbullet` (generic chasescen call vs referee wall/open scenario with levitation); ender_dragon has only one lockstep stage (no pair).
left: unfingerprinted scripts beyond the text scan of Run 17.
