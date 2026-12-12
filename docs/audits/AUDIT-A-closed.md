# AUDIT-A1: closed "already fixed" / "false positive" issues re-verified (#12871, 30 Nov 2026)

Method: GitHub search API for closed issues whose text says "already fixed", "false positive" or
"not confirmed in a real browser", then re-driven against the real data in this checkout (not titles/comments).

## Classes found
| class | count | verdict |
|---|---|---|
| `PROOF <mob> step: absent from step.json` closed "already fixed" | 100 issues / 75 distinct mobs | TRUE. `node tools/mobstepproof.mjs` regenerates `tools/mobproof/out/step.json` from recorded pilot results: 91 rows, every one `pass:true, checked:20`, all 75 mobs present and green. None reopened. |
| `perf-regression: <sha>` closed "false positive" | ~40 (11-23 Nov) | Bot-filed, closed by the noise-floor rule; not re-measured (needs bench-data). |
| `Message bus` | many | Bus issue, matches are incidental. |
| #11400 text underlines, "not confirmed in a real browser" | 1 | Fix (glyph quads snapped to whole device pixels) is covered by `textsnapcheck`: 96 assertions, 2 breaks caught (re-run now). It only drives a stub canvas, so the claim of no underline at GUI scale 1-4 in Title/Options/Select World is still not proven in a real browser. |
| #12888 fullStale false alarm | 1 | not re-driven (infra). |

## Second pass: other wordings ("not a bug", "cannot reproduce")
Search: 59 closed issues say "not a bug", 9 "cannot reproduce", 0 "works as intended". Sampled the newest "not a bug" worker closures and re-checked the claim against data/code:
| issue | claim | re-drive | verdict |
|---|---|---|---|
| #4822 armor_stand fire-death drops | vanilla loot table empty | `.mcdata/pc/entityLoot.json` has `{"entity":"armor_stand","drops":[]}` | TRUE |
| #4323 dolphin `dolMoveTo` unread | matches jar | `src/07zj2_dolphin.js:127` sets it; `dolphincheck`/`dolphin11671check` assert it, no `dolPath` | TRUE (pinned by checks) |
| #4431 llama step sound ignores vertical | vanilla Entity.move zeroes dy | cited .decomp lines, not re-read | not re-driven |
| #7656 evoker/sheep | Dan retracted | Dan's own comment | TRUE |
None reopened.

## Third pass: "cannot reproduce" / GPU reds closed as fixed
| issue | claim | re-drive | verdict |
|---|---|---|---|
| #10603 giant/goat mobsweepcheck | fixed by 1bf038aae / 30641a330 | all four cited commits are ancestors of HEAD; GPU-only stage, pixels not re-run here | commits TRUE |
| #11256 flashcheck/palettecheck red | readiness race (`null.meshed`, rethrown at cdp.mjs:129), not a game failure | flashcheck probe is null-safe; **palettecheck `quiet()` still dereferenced a null probe result** | PARTLY FALSE: fixed now (`if (!s)` guard with budget exit) in `tools/palettecheck.mjs` |

## Fourth pass: closed issues whose "fixed" claim left a quarantine behind (#12871)
Re-ran every stage in `tools/quarantine.json` and the closed issues behind them (#586, #3870, #10592, #11462).
| issue / check | claim | re-drive | verdict |
|---|---|---|---|
| #11462 bench.yml | review false positive | `benchymlcheck`: 8 breaks caught | TRUE |
| #3870 kbrefcheck | fixed, referee 38/38 | 45 assertions, 0 failures | TRUE |
| #586 seamcheck | "RED ON PURPOSE" until #578 | now 18 assertions, 0 failures, 3 breaks caught | fix landed, quarantine stale: REMOVED |
| mobcmdkillcheck, timeweathercheck, texrostercheck, sheepgrassrefcheck | quarantined red | all green now (108 / 24 / 13 / 84 assertions; 2 / 2 / 8 breaks caught, last has none) | stale: REMOVED |
| dupcheck, tickcheck, tpcheck, worldcheck, soakcheck | quarantined red | still red (26 / 2 / 5 / 9 / 1 failures) | quarantine TRUE, kept |

## Fifth pass: the two unwalked "cannot reproduce" issues
| issue | claim | re-drive | verdict |
|---|---|---|---|
| #1890 /ss screenshot + dump | built, `sscheck` | `tools/sscheck.mjs`, `tools/ssread.mjs` exist; browser stage, not run here | present, picture not re-run |
| #373 Sound.play attenuation/panner | PannerNode + attenuation_distance | both in `src/02j_sounds.js`; `tools/soundcheck.mjs` section 7 drives S.play on a fake context and asserts the panner is made only for positioned sounds (25 breaks caught). Its 6 failures here are the missing ffmpeg (50 raw .ogg), not section 7 | TRUE. (An earlier pass said "no check"; that was wrong.) |

## Sixth pass: AUDIT-MAP "unwired" issues closed as classmap false positives (#11468-#11477, #11556)
| issue | claim | re-drive | verdict |
|---|---|---|---|
| #11477 village, #11556 seagrass, #11469 trees | module is wired, classmap was blind to string-key registration | `structvillagewirecheck`, `waterfeatwirecheck`, `treewirecheck` re-run: all pass, 28 assertions counted, 9 breaks caught (two of the three report no assertion count, they still pass) | TRUE |
| #11468..#11476 (coral, nether, fortress, rest, mineshaft, cold, water, terrain) | same | each has its own `*wirecheck.mjs`; all 18 `*wirecheck` stages run via suite --fast: 18/18 pass, every one prints "<n> breaks caught" (tree 3, underwater 7, coral 3, cold 8, fortress 3, mineshaft 1, nether 6, rest 4, terrain 4, water 7, village 2) | TRUE: none reopened. Slowest: terrainfeatwirecheck 526 s, dimwirecheck 138 s (core-gate cost, not a failure) |

## Seventh pass: #4431 "not a bug" re-driven (#12871)
| issue | claim | re-drive | verdict |
|---|---|---|---|
| #4431 mob step distance ignores vertical | Entity.move zeroes dy unless landing block is climbable/powder snow | Entity.java:622-628 confirms the rule, **but the engine never kept dy at all**: `07i_entitylist.js` read `e.inPowder` (set nowhere), and the player path (`14_player.js`) indexed `Reg.names` by a real STATE instead of `States.block[state]`, so ladder/vine never matched either | PARTLY FALSE: fixed both (`EL.keepsDy`), new check `mobstepdycheck` (12 assertions, 2 breaks caught) |

## Eighth pass: more "not a bug" / RED-closed issues re-driven (#12871)
| issue | claim | re-drive | verdict |
|---|---|---|---|
| #4323 dolphin `dolMoveTo` never read | vanilla beached dolphin does nothing either | `.decomp/.../AquaticMoveControl.java:29` acts only when `!getNavigation().isIdle()`; `MoveIntoWaterGoal.java` starts no navigation; `src/07zj2_dolphin.js:127` matches | TRUE |
| #4822 armor_stand drops | loot table empty | `.mcdata/pc/entityLoot.json` armor_stand `drops: []` | TRUE |
| #7656 evoker/white sheep | Dan corrected: white sheep, no blue nearby, vanilla behaviour | `SP.wololoCandidates` filters on blue (per the thread) | TRUE |
| #3190 arrowphysics, #3309 lightning, #1673 shulker, #5936 entlist, #4006 fallref | RED fixed | all re-run green (59 / 81 / - / 212 / 31 assertions) | TRUE |
| arrowphysicscheck | (#12873 class) has 6 anti-vacuity probes but printed them only under --verbose, so the suite showed no "breaks caught" | probes now always print their ✓ line | FIXED: suite row says "6 breaks caught" |
| fallrefcheck | green but no breaks caught | not changed (golden referee check, compares against server data) | noted |

## Ninth pass: perf-regression "false positive" issues re-driven (#12871)
| issue | PR | files changed (gh pr view) | src/ or build.mjs touched | verdict |
|---|---|---|---|---|
| #12160 | #12154 | 3 | 0 | TRUE: cannot move gen/remesh/entity timings |
| #11850 | #11843 | 4 | 0 | TRUE |
| #11847 | #11842 | 4 | 0 | TRUE |
| #11461 | #11438 | 2 | 0 | TRUE |
| #12147 | #12140 | 4 | 0 | TRUE |
| #12184 | #12180 | 2 | 0 | TRUE |
| #11938 | #11934 | 1 | 0 | TRUE |
| #11982 | #11977 | 6 | 0 | TRUE |
| #11844 | #11838 | 4 | 0 | TRUE |

Measured from the PR file lists, not the issue comments. Not walked: #11457/#11460 (the PR number is a gh error message, no PR to check).

## Tenth pass: remaining "not a bug" re-driven (#12871)
| issue | claim | re-drive | verdict |
|---|---|---|---|
| #7988 lightning_bolt no NBT | vanilla read/writeCustomDataToNbt empty | `.decomp/net/minecraft/entity/LightningEntity.java:256-257` empty body; mobnbtcheck 1058 assertions green | TRUE |
| #8083 end_crystal 128x64 sheet | vanilla 2x sampling | mobtexproofcheck 91 mobs, 13 breaks caught; ruling 8083-end-crystal-sheet.md exists | TRUE |
| #2036 strider uvl2check | filter by design | uvl2check 65 assertions, 9 breaks caught | TRUE |
| #9856 golemwander red | pilot-credit lag | left open by the worker, structural fix #10519 | n/a (open) |
| mobnbtcheck | green but suite row showed its header, no "breaks caught" | probes now print their checkmark; suite assertion regex accepts "N assertions, M failures" | FIXED: row says "1058 assertions, 0 failures, 32 breaks caught" |

## Eleventh pass: #10781 MOBPROOF-STEP-4k (closed COMPLETED, reviewer said "mismatch") re-driven (#12871)
| claim | re-drive | verdict |
|---|---|---|
| strider_step + turtle_step lanes exist | `tools/referee/steplanes.d/strider_step.json`, `turtle_step.json` present | TRUE |
| both mobs covered by the step proof | `node tools/mobstepproof.mjs`: "1 breaks caught; 91 mobs recorded, 91 green" (no MISSING) | TRUE |
| strider salts 16/19 diverged | server-vs-server disagreement (unstable, replaced by salts 20/21 per #7474), not an engine bug | TRUE |

## Twelfth pass: newest RED closures re-driven (#12871)
| issue | re-drive | verdict |
|---|---|---|
| #13066 selectionmisscheck | suite: 5 assertions, 0 failures, 4 breaks caught | TRUE |
| #13039 witherdrawcheck | green (16 assertions) but the suite row had no count and no "breaks caught" (#12873 class): probes printed only under --verbose, summary line was a different shape | FIXED: row says "16 assertions, 0 failures, 4 breaks caught" |

## Thirteenth pass: remaining "not a bug" closures (#12871)
| issue | re-drive | verdict |
|---|---|---|
| #52 KW-48 invisible blocks | invisibleblockcheck 64 assertions green, but its row had no "breaks caught"; new `markdirtyvischeck` drives the real `W.markDirty` (07_world.js) and mutates its own source: 5 assertions, 4 breaks caught | TRUE; guard added |
| #9006 RED drops proof missing | `mobdropsproofcheck` writes drops.json (91 mobs, 17 breaks caught) but the suite row said "no assertion count" (#12873 class) | FIXED: row says "91 assertions, 0 failures, 17 breaks caught" |
| #14 KW-18 stale assets RangeError | closed by infra v2 switch-over (machinery gone); not re-driven | n/a |
| #8996 mirrorCap double charge | ruling by commander: deliberate reservation; infra, not re-driven | n/a |

## Fourteenth pass: suite rows understated anti-vacuity (#12871)
Ran the `*check` stages a-c (--fast): 47 of ~320 passing rows showed no "breaks caught". Cause for a class of them: `tools/suite.mjs` counted only `✓` glyphs, so checks printing the text "N breaks caught" (attrefftracecheck, acctfaultcheck, ...) showed none. Fixed: the row now takes the larger of the glyph count and the printed "N breaks caught". attrefftracecheck now says 3 breaks caught, acctfaultcheck 4. Rows that still show none (e.g. aicheck, babycheck, batcheck) genuinely print no proof: not retrofitted.

## Fifteenth pass: closed-not-planned RED lockstep issues re-driven (#12871)
Listed the 67 closed "not_planned" issues; the ones no earlier pass named were 15 perf-regression PR-pointer issues (#12096..#12233, same class as the ninth pass), infra/env/tracking issues (not re-driven) and 14 closed RED lockstep issues. Re-ran their checks with `suite.mjs --fast --only`: lockstep-tablecheck (3 breaks caught), explosiondamage (5), cactusprick (2), blockdamage (4), and cave_spider-server, elder_guardian, magma_cube-server, parrot-server, slime, wither_skeleton-server (each 3 breaks caught, 0 divergences over 20 salts). The closures hold: nothing to reopen. Also lockstep-fish (#8627: 5 breaks caught) and lockstep_zombified_piglin (#8481: 20/20 seeds, 0 divergences, 5 breaks caught) hold.

## Sixteenth pass: closed-unmerged PRs walked (#12871)
Listed the 141 closed, unmerged PRs. 130+ are "pilot farm: N lockstep result file(s)" data PRs (not code, not re-driven). The code ones:
| PR | claim | re-drive | verdict |
|---|---|---|---|
| #13067 endermanrefcheck water-zone entity typed enderman | "issue closed while in progress, not landed" | same fix landed as e235b1719 / e3bee886d / ad939e43e (#13040); `suite --fast --only endermanrefcheck` green | TRUE, nothing lost |
| #12675 axolotl_step self-disagreement root cause | not landed | landed as 913f0a5e0 / 77d4c6aeb (#12421: 20 salts, 0 divergences, 0 unstable) | TRUE |
| #11385 ACCTSCOPE, #11383 CAPQUIET | red core (corestagecheck: not in core.json) | superseded by #11388 (dfed889c3); both stages in tools/core.json; `suite --fast --only acctscopecheck,capquietcheck` pass | TRUE |
Note: acctscopecheck and capquietcheck rows report no assertion count (#12873 class); not retrofitted.

## Seventeenth pass: "duplicate" closures (#12871)
Listed all closed issues (ghAll, sorted by updated): none has state_reason `duplicate` and none carries a `duplicate` label, so there is no duplicate class to walk. Closures that merely say "duplicate of #N" in a comment fall under the earlier "not a bug" passes.

## Eighteenth pass: #11400 / #12881 re-driven headless (#12871)
menutextcheck, textsnapcheck, determinismcheck pass (--fast). guiscalecheck (the GUI-scale math behind #11400) printed no assertion count: now prints 78 assertions, 0 failures, 3 breaks caught.

## Nineteenth pass: no-count rows retrofitted (#12871)
acctscopecheck and capquietcheck (named in the sixteenth pass) printed no assertion count: now "9 assertions, 0 failures, 10 breaks caught" and "16 assertions, 0 failures, 16 breaks caught".

## Twentieth pass: suite parser missed two proof formats (#12871)
The fourteenth pass named aicheck, babycheck, batcheck as printing no proof. They do print it, in formats suite.mjs did not parse ("breaks caught ...... N", "N anti-vacuity breaks caught"). The parser now reads both: rows show aicheck 10, babycheck 5, batcheck 6 breaks caught (previously none). Not a check retrofit: the checks were right, the reader was wrong.

## Twenty-first pass: #11400 re-driven in a real browser (#12871)
The browser stage already exists (tools/menutextcheck.mjs, not a missing check). Run un-`--fast` against the rebuilt dist/mclite.html: 39 labels on Title/Options/Select World/Create New World, 1248 renders (GUI scale 1-4 x dpr 1/1.25/1.5/2 x 2 origins), 0 stray device pixels; "5 assertions, 0 failed, 4 breaks caught". The #11400 closure holds.

## Twenty-second pass: #12881 determinism re-run (#12871)
`node tools/determinismcheck.mjs` run directly: 12 assertions, 0 failures, 6 breaks caught. The #12881 closure holds.

## Twenty-third pass: perf-regression bench data re-measured (#12871)
Pulled origin/bench-data store.json (200 entries) and ran `regressions()` on the landing of each ninth-pass PR. Entries exist for #12154, #12140, #12180, #11934, #11977; none for #11843, #11842, #11438, #11838 (not re-measurable). All five show a flag, yet none touched src/: #12154/#11934/#11977 move every bench +20..35% at once (runner load; meanMs is bimodal, 57 vs 97 ms), and #12180 (tools/ only) shows worldMB +13.8% because worldMB follows meanMs (6.4 vs 7.4 MB). The "false positive" closures hold. Cause found: the store has `spread: {}`, so the noise floor is only 10% and 117 of 200 entries are flagged. Filed as #13111 with a full brief (not fixed here: it changes alert behaviour).

## left:
- perf-regression: 9 walked by PR file list (ninth pass); bench-data re-measured in the twenty-third pass (4 of 9 PRs have no store entry); #11457/#11460 have no PR.
- "not a bug" (59): all non-bus ones now walked except #8881-class infra/handoff (#7695, #12881 re-run in the twenty-second pass); "duplicate" walked (seventeenth pass: none exist); "cannot reproduce" all walked. AUDIT-MAP "unwired" false positives now walked (sixth pass).
- Closed PRs: code ones walked (sixteenth pass); the farm-data PRs were not re-driven.
