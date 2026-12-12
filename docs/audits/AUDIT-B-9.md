# AUDIT-B-9 — src/07zu_poi.js .. 07zzf_piglin.js (24 files) — #12865

Method: script (every `X.name = function|(|=>` export and private `function x`, whole-word count over src/ + tools/; 1 = definition only); grep OWED/TODO/FIXME/HACK.

## TODO/FIXME/HACK
None in the 24 files.

## Dead code — DELETED (grep proof: count 1)
- `sameKey` (07zv_villagerbrain) — private, only its definition. No other dead exports in the slice.

## OWED rows
Live OWED arrays: Poi, VBP, VB(idle/brain), Particle, Composter, Ph, XpOrb, Lgt, Throw, Ox, Piglin. Prose rows remain, not yet each a filed issue.

## Sweep — stale tombstones in OWED arrays (class fix)
8 `STRUCK`/`CLOSED` comment blocks inside OWED arrays (07zu_poi, 07zv_villagerbrain, 07zx_particle, 07zz1_phantom) deleted by `tools/owedcommentcheck.mjs --fix`. The check's slice now covers these 24 files too (46 files, "5 breaks caught").

## left
Line-by-line .decomp 1.18.2 comparison of the 24 files; per-row truth check of remaining OWED strings and conversion into issues; duplicate-constant sweep.

## Duplicate helpers (pass 2)
Private names defined in more than one of the 24 files (each file is its own IIFE, so none collide): `rnd` x14, `dist` x7, `RNDFB` x5, `nextInt` x5, `alive` x4, `stateAt` x4, `clamp` x3, `key` x3, `ruleDrops` x3, plus 2x: blockAt, blockName, blockPosOf, gaussian, nearest, shapeOf, solidAt, wrapDegrees, validFloorUnder, explodeAndDiscard, hasPenalty, heightInvalid, maxDamage, nearRail. Not merged in this pass: merging needs a shared helper module and a behaviour-equal check per site (RNG fallbacks differ in seeding). Candidate class fix: one `NS.Util` helper for rnd/nextInt/dist/clamp/wrapDegrees with a check that fails if a slice file redefines it.
Remaining work filed as #12958.

## #13622 — 07zv2_vbplay.js / 07zv7_vbbell.js / RingBellTask / HideInHome (.decomp compare)
- PlayWithVillagerBabiesTask: shouldRun `nextInt(10)==0 && babies` — match. **BUG fixed**: mutual-play branch (`findVisibleVillagerBaby`) calls `setGroundTarget` (10× FuzzyTargeting 20/8, near occupied POI, WalkTarget(pos,0.6,0), no INTERACTION_TARGET), engine chased the partner. Also WALK_TARGET must be ABSENT (constructor map) — now gated. Check: `vbplaymutualcheck` (3 breaks caught; fails when reverted).
- least-popular / any-visible / setPlayTarget range 1: match (ties = HashMap order, ruled benign). LOOK_TARGET(EntityLookTarget true) not written: benign (look only).
- RingBellTask (VB.ringBellTask): shouldRun nextFloat()>0.95, MEETING_POINT within 3.0 (squared<9), bell check, ring — match.
- 07zv7_vbbell.js (Hide/ForgetBellRing, BellBlockEntity 32 range): not re-audited line by line this run; HideInHome lives in 07zv8_vbhidehome.js — owed.

## #13621 — 07zv_villagerbrain.js 1031-2057 vs .decomp (meet / work / goTo gates)
- MeetVillagerTask, GoToIfNearbyTask, GoToNearbyPositionTask, GoToSecondaryPositionTask, VillagerWorkTask distance gates: BUG — BlockPos.isWithinDistance is strict `<` (Vec3i.java:192); engine used `<=`. Fixed (meet 4.0 / ifNearby 40, 4 / nearby 10 / secondary 6 / work 1.73); check `vbboundcheck`.
- WorkStationCompetitionTask reduce/keep-more-experienced: match.
- Benign deviation: MeetVillager shouldRun uses any villager in 32 sq rather than VISIBLE_MOBS.
- FarmerVillagerTask (shouldRun / keepRunning / run / finish, 200-tick cap, +20/+40 delays, mature-harvest vs replant from the OLD state): match.
- BoneMealTask: BUG fixed — keepRunning re-searched the target and set the +40 retry only when useOnFertilizable succeeded; engine re-searched on every in-range tick. Check `vbbonemealkeepcheck` (fails with the fix reverted; 2 breaks caught).
- Not yet compared: tickWorkRandom tail / villagerInterest / findWalkTarget / schedule transitions (lines ~1746-2057).

## B9-R2 (#13620) — 07zv_villagerbrain.js, SleepTask / WalkHomeTask / WanderIndoorsTask / ForgetCompleted(HOME) slice (lines ~730-1030)
- SleepTask.shouldRun: BUG fixed — `isWithinDistance(pos, 2.0)` is centre-based (+0.5 y) and strict `<` (code used the 0.6875 bed offset and `<=`); LAST_WOKEN window is `0 < delta < 100` (code had `>= 0`); bed-tag check (`isIn(BEDS)`) added as `isBedAt`. Check: `sleepsleeptask13620check` (3 assertions fail with the fix reverted; 4 breaks caught).
- WalkHomeTask (shouldRun/run, tries, expiry map): match. WanderIndoorsTask: match (Collections.shuffle uses java Random, benign). 
- VB.findPoiTick vs FindPointOfInterestTask (run-gate order, 0->nextInt(20) first-call timer, expiry 20+nextInt(20), RetryMarker draw order/min(delay,400)/isAttempting 400, nearest-first limit 5, clear on success): match. VB.activityForTime vs Schedule: match.
- Not yet compared: lines 1-730 remainder (sensors, memories, walkTowards, wander, jobAcquire).

## 07zu_poi.js vs .decomp world/poi (#13619) — all match, no bug
- PointOfInterestType: home (bed HEAD states, 1/1), meeting (bell, 32/6), beehive/bee_nest (0/1), lightning_rod (0/1) match the register(...) rows; job_site = union of the 13 workstation blocks (leatherworker = all 4 cauldrons, as CAULDRON_STATES). Deviation (benign, ruled): professions share one `job_site` type; nether_portal/lodestone rows are not tracked here (no reader in this file).
- PointOfInterest: vanilla counts FREE tickets, here USED tickets (inverse). reserve (free<=0 -> false), release (free>=count -> false), hasSpace (free>0), isOccupied (free!=count) are equivalent incl. ticketCount 0 (never space, never occupied). Fresh entry = full free tickets = ticket 0.
- PointOfInterestStorage: getInCircle = squared-distance <= r^2 (the getInSquare prefilter is subsumed); getPosition(random) = collect, shuffle (same i..1 swap shape), first passing predicate, no ticket reserve — matches; add/remove on block change keeps tickets when type unchanged, fresh on type change — matches. Deviations (benign): iteration order is insertion not section order; shuffle draws floor(rand*(i+1)) not Java nextInt(bound); full-store scan; tickets not persisted on unload (already in Poi.OWED).
