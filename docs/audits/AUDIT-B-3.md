# AUDIT-B-3 — src/04p_feat_cold.js .. 07_world.js (21 files, 12.2k lines) — #12859

Method: grep every `X.name = function` export in the 21 files for references across src/ and tools/; grep OWED/TODO/FIXME/HACK.

## OWED / TODO rows
- `07_world.js:297 W.OWED_GROUND` — not a stale row: a live alias of `Survive.OWED_GROUND` (02k_survive.js:653), asserted by tools/supportcheck.mjs:935. Kept.
- `07_world.js:678`, `05_mesher.js:992` — stale OWED wording DELETED from the comments (Spawner.OWED is empty, D-503's tint channel is built); no open work. No TODO/FIXME/HACK in any of the 21 files.

## Dead code (zero references in src/ and tools/, grep -w) — DELETED
- `EndTerrain.generateSpikesInChunk` (04za_end.js) — the real End column (04_worldgen.js:684-690) iterates `ET.spikes` and calls `generateSpike` itself.
- `Atlas.tileUV` (debug/HUD only, no caller) and `Atlas.tileAvg` (hotbar fallback swatch never wired) in 06_atlas.js.
- `Jigsaw.rotatedPal` and `Jigsaw.resetReject` in 04t_jigsaw.js (`ROT_PAL` is now write-only; left in place, tiny).

## Wiring verified
End features (`generatePortal`, `generateGateway`, `generateSpike`, `generateChorus`) are all called from 04_worldgen.js and covered by endwirecheck (which breaks its own data).

## left
Not reached: line-by-line comparison of structure pools / jigsaw / village / mineshaft / stronghold / nether fortress against .decomp (the vanillacheck referee covers structure placement); duplicate-constant sweep across 04w3_structure_pools and 04w2_structure_classes; 05_mesher/07_world dead-private-function sweep (only exports were scanned).

## Sweep 3 (private code, constants)
- Private `function` declarations and `var/const/let` locals in 05_mesher, 07_world, 04w2, 04w3, 04p, 04q, 06b, 04za, 04t: every one is referenced at least twice (grep -w). No dead privates.
- No commented-out statements in any of the 21 files.
- 04u/04v/04w/04t: only repeated module aliases (`CFG`, `ST/JG/SU`, `MINY/H`); no copied numeric constants. Nothing to merge.
- left: line-by-line structure behaviour vs .decomp (referee tools/vanillacheck.mjs covers placement).

## Sweep 4 (#14008) — .decomp 1.18.2 line-by-line: 04q_feat_coral.js and the cold half of 04p_feat_cold.js
Pinned by tools/audit14008check.mjs (8 assertions, 4 breaks caught).

| function (vanilla class) | verdict |
|---|---|
| coral family pick (`CoralFeature.generate`, tag coral_blocks) | match: `nextInt(5)` over tube,brain,bubble,fire,horn |
| `CoralTreeFeature` shape / draw order | match (trunk 1..3, 2..4 shuffled branches, elbow rule `n==0 \|\| m>=2 && f<0.25`); direction order was a **BUG**, fixed (see below) |
| `CoralClawFeature` | match (arms, `Util.getRandom({dir,UP})`, k ranges); direction order **BUG**, fixed |
| `CoralMushroomFeature` | match (4-clause edge filter, `f<0.1` short-circuit, down shift) |
| `generateCoralPiece` top decoration | **BUG**, fixed: vanilla picks from tag `corals` = `#coral_plants` (5) then the 5 standing fans (jar tags/blocks/corals.json), i.e. `nextInt(10)`; the engine drew `nextInt(5)` and never placed a standing fan |
| `generateCoralPiece` wall fans (tag wall_corals) | match; fan facing index mapping now explicit (`FACE`) |
| `Direction.Type.HORIZONTAL` order | **BUG**, fixed: vanilla is N,E,S,W (Direction.java field_11062); the engine used the blockstate order N,S,W,E, permuting `Collections.shuffle`/`random`/fan-loop draws. CW/CCW/OPP re-derived |
| purity split (draws for every cell, trunk/branch not truncated at obstacles, dead coral in air) | ruled deviation, 04q header |
| `IceSpikeFeature` rng order | **BUG**, fixed: vanilla draws `up(nextInt(4))` first, then height, then radius; the engine drew height first |
| `IceSpikeFeature` shape, 0.75 edge roll, floating `nextInt(60)`, corner `nextInt(5)` | match |
| `IceSpikeFeature` root | deviation (unnumbered): vanilla walks down to y>50 with a `nextInt(5)+1` jump counter; the engine drives a fixed 5/`nextInt(5)` column. Also: vanilla's soft set is air/dirt tag/snow_block/ice; engine adds water + packed_ice and omits dirt tag; snow-block precondition dropped (documented) |
| `IcePatchFeature` / `DiskFeature` | match (single radius draw, y range, state-name targets); snow-block precondition dropped (documented) |
| `BlueIceFeature` | draw order and `dy/2` truncation match; **deviation**: vanilla requires water at/below origin, a packed-ice neighbour, and only places a blue ice cell next to an existing blue ice (a growing cluster); the engine drops all three and fills every drawn cell, so it over-generates. Not fixable purely (neighbour reads cross chunks) |
| `IcebergFeature` | **deviation**: engine is a jittered-ellipse stack, not vanilla's signum-noise berg (rng sequence entirely different). Cheap-worldgen deviation but has no decision number |
| `FreezeTopLayerFeature` | documented D-219/D-245 reading; vanilla also sets `snowy=true` on the block below the new snow layer — not verified in this feature (07b derives it on neighbour update) |
| `LargeDripstoneFeature` radius, wind angle | **BUG**, fixed (#14008) |
| `LargeDripstoneFeature` profile, draw order, height jitter, `canGenerateBase` search, wind on both cones | **BUG**, fixed (#14490): the engine used an exponent taper with pointed tips; now `scaleHeightFromRadius`, dripstone_block only |
| `DripstoneClusterFeature` edge chance, rectangle, `getHeight`, floor/ceiling rolls, merge height | **BUG**, fixed (#14490): the edge chance was read as a full-column chance |
| dripstone water pools, lava tests, rng sequence, heightmap cap, support check | ruled deviation, docs/decisions/14490-dripstone-deviations.md |
| `IceSpikeFeature` root, `BlueIceFeature` | ported by #14484 (rows above superseded) |
| `IcebergFeature` | ruled, docs/decisions/14484-blueice-iceberg-rulings.md |
| `FreezeTopLayerFeature` | documented D-219/D-245 reading; `snowy=true` under the new layer was **missing**, fixed (#14484, also 04jf flat presets) |
## 04za_end.js vs .decomp 1.18.2 (#14010)
- `spikes` (EndSpikeFeature.getSpikes/SpikeCache: nextLong&65535, Collections.shuffle, cos/sin floor, radius/height/guarded): MATCH.
- `generateSpike` (cylinder, y>65 air, iron-bars cage props, bedrock cap): MATCH. Benign: vanilla draws `nextFloat()` for the crystal yaw from the feature's own decoration Random, which is not shared with later features.
- `generatePortal`: MATCH. Benign: vanilla `isWithinDistance` is strict `<`, JS `<=`; squared int distances never equal 6.25/12.25.
- `generateGateway`: MATCH (block-entity exit data is the caller's).
- `chorusState`/`surroundedByAir`/`generateChorus`: MATCH. RNG order (height, branch count, direction) MATCH.
- `chorusGen` stem: BUG, FIXED. Vanilla checks and places step by step (ChorusFlowerBlock.java:181-189), so a blocked step keeps the earlier stem pieces; the port checked all steps first and placed nothing. Check: `endchorusdecompcheck`.
- Not compared here: density/slide terrain (covered by endterraincheck, the base_3d_noise drop is RULING #258).
## #14009 — .decomp 1.18.2 comparison: 04z_feat_nether, 04yn_nether_terrain, 04y_biome_dims
RNG draw SEQUENCE and BlockPos.iterateOutwards ring order are the ruled deviations in the 04z header; column iteration order in BasaltColumns is benign (each (x,z) column only reads/writes itself).

**04y_biome_dims.js** — `netherBiome`/NETHER table (5 points, offsets .375/.175, `(long)(f*10000)` quantise, offset² in the distance): match MultiNoiseBiomeSource.Preset.NETHER. `endNoiseAt` (float rounding, int `/` `%` truncation, 4096 radius, -0.9F, 3439/147/13/+9, clamp -100..80), `endSource` (skip 17292, `>>2` quarts, 40/0/-20 thresholds): match TheEndBiomeSource.

**04yn_nether_terrain.js** — match; covered bit-exactly by tools/netherterrainaudit11493check (noise goldens, bedrock vs nether-golden, shape/settings, ruled quart-cell biome read, #256).

**04z_feat_nether.js**
- basalt_pillar: match (draw order per side, 9-in-10 spread, 4×nextBoolean, 7×7 skirt, 3-deep fall). Returns n instead of `true` at the height limit: benign.
- basalt_columns: **BUG, fixed** — CANNOT_REPLACE_BLOCKS leads with lava; `noColumn` lacked it, so columns grew from lava and through lava. Rest (5/8 span, 50/15 tries, reach, moveDownToGround/moveUpToAir, airOrLavaOcean ≤ sea level): match.
- delta_feature: match (0.9 rim roll, rim size ×2, size ×2, max-distance cut-off, CANNOT_REPLACE list). Benign: contents compared as one state, vanilla compares block (flowing lava levels never exist at feature time).
- netherrack_replace_blobs, glowstone_blob, weeping_vines (200 wart tries 6/2·5/6, 100 vine tries 8/2·7/8, length 1..8 ×2 / =1, age 17..25), twisting_vines (sw², nextInt(-sw,sw), length, ages): match. Benign: twisting `canGenerate` stops one cell above y=MINY (never reached in the Nether, floor is bedrock at y=0..4).
- huge_fungus: **BUG, fixed** — height bound used the 256 column (`A.MAXY`); vanilla `getWorldHeight()` of the Nether is 128. Stem/hat radii, 0.06 big roll, 0.1 corner thin, hat probabilities, vine rules: match. Benign: planted variant skips `breakBlock` drops.
- nether_forest_vegetation: match (tag `nylium`, soil set = PlantBlock/Roots/Fungus/Sprouts canPlantOnTop). Benign: the y ≥ bottom+1 / y+1 < top guard is absent (the origin is never outside 1..126).
- Check: tools/netherfeataudit14009check.mjs (2 breaks caught).
## AUDIT-B3-R4 — src/04r_structures.js vs .decomp 1.18.2 (#14011)
Sources: RandomSpreadStructurePlacement, SpreadType, ChunkRandom.setRegionSeed/setCarverSeed, ChunkGenerator.{setStructureStarts, generateStrongholdPositions, locateStructure, method_40146, generateFeatures}.
- `randomSpread` candidate (vanilla-draw sets): **match** (regionSeed = rx*341873128712 + rz*132897987541 + seed + salt, x then z, triangular = (nextInt+nextInt)/2). The six land sets (desert_pyramids, igloos, jungle_temples, swamp_huts, pillager_outposts, woodland_mansions) still use `legacyCandidate` = **known deviation**, owned by #14022/#14023/#14024 (tracking #13601).
- `concentricRings` / `ringsCompute`: **match** (java.util.Random(world seed), angle, ring spread, `min(inRing, count-i)`, Math.round, locateBiome sweep from #13900).
- `buildStart` weighted pick: **match** for the shape (nextInt(total), subtract weights, remove and retry). The draw source is the carver-seed LegacyRandom only for ocean/nether sets; villages, mineshafts and ruined_portals use rngFor. **Benign**: their members' biome tags are pairwise disjoint (checked against the loaded tables), so the winner cannot depend on the draw. nether_complexes overlaps and does use the vanilla draw.
- `startsNear` / `writeUpTo` piece-vs-chunk test: **match** (piece box XZ vs the chunk box). Write order (step, start chunk z, x, name) vs vanilla (step, configured-structure registry order, start): **benign deviation**, only visible where two different structures overlap in one cell.
- `eligible*` biome probe positions: ruled by D-257 (chunk middle vs start-piece centre).
- `ringsNear` bounds: **match** (ring 0 minimum 4*d - 1.25*d, snap at most 7 chunks).
- `locateStructure`: ring/offset arithmetic **match**; 2D distance instead of vanilla's 3D is **benign** (buried treasure locate y is 0 and is the only random-spread tag with an offset; strongholds all share y=32). **BUG, fixed**: per ring vanilla scans X outer, Z inner and returns the FIRST start found per placement (method_40146); MC-Lite scanned Z outer and took the nearest of the ring. Now vanilla's order; `locatecheck` has a scan-order oracle and a swapped-order break (5 breaks caught).
| `LargeDripstoneFeature` radius | **BUG**, fixed: vanilla `radius = nextBetween(min, clamp((int)(height*ratio), min, max))`; the engine drew the full column_radius provider and capped it afterwards (different distribution and draw count) |
| `LargeDripstoneFeature` wind angle | **BUG**, fixed: `WindModifier` draws `nextBetween(0, PI)`; the engine drew `[0, 2PI)` |
| `LargeDripstoneFeature` shape | **deviation** (ruled in the 04p header: bluntness is an exponent, not `scaleHeightFromRadius`): no `canGenerateBase` downward search / `scale/=2`, no 0.2 `nextFloat` x `nextBetween(0.8,1)` height jitter per column, wind applied only to the stalactite by tip distance instead of both cones by `(originY - y)` and only when BOTH bluntnesses pass; no lava test, no stalagmite heightmap cap |
| `DripstoneClusterFeature` | **deviation** (pure-oracle design, header): vanilla draws radius twice (x and z), wetness water-pool roll, per-column `nextDouble`s against `dripstoneChance` (Chebyshev taper), `getHeight` via `ClampedNormalFloatProvider`, a merge-height `nextBetween` and `nextBoolean` for the tip_merge column; the engine draws a fixed six-roll set per column and uses a Euclidean taper, no water pools, no lava checks. Silhouette family only; rng sequence unrelated. RULED: docs/decisions/14484-blueice-iceberg-rulings.md |
| `SmallDripstoneFeature` / `DripstoneHelper` (type `pointed_dripstone`) | was **not implemented** (in `Features.unsupported`), ported #14484: draw order, spread, base check, 1-2 high spike match; direction and taller test ask the pure oracle. `smalldripstone14484check` |

## Sweep 5 (#14015) — .decomp 1.18.2 comparison of src/07_world.js lines 1-600
Pinned by tools/audit14015check.mjs (1 break caught). Engine plumbing with no vanilla counterpart (chunk map, keys, dimension stash, snapshots, spiral, streaming budgets, section/dirty bookkeeping) is out of scope; the behaviour functions are:

| function (vanilla class) | verdict |
|---|---|
| getBlock / setBlock bounds (World.getBlockState, y range -64..256) | match (out of range = air / refuse) |
| getLight / canSeeSky / rawBrightness (LevelReader.getRawBrightness, canSeeSky = SKY >= max) | match; above-world = sky 15, below = 0 |
| setBlock placement gate + cascadeFrom (getStateForNeighborUpdate on the six neighbours) | match; farmland/dirt path -> dirt (FarmlandBlock.setToDirt) |
| DEFERRED_NAMES vs every .decomp block with canPlaceAt + scheduleBlockTick | **bug, fixed**: BigDripleafStemBlock schedules a 1-tick break and was missing; added. SugarCane, Cactus, Bamboo, ChorusPlant/Flower, AbstractPlantPart (kelp, vines), Scaffolding match. BigDripleafBlock returns AIR immediately (match, stays immediate). PointedDripstone has its own tick path (Dripstone.neighborChanged) |
| W.canSurvive / surviveRule | rule tables are pinned by tools/golden/cansurvive-1.18.2.tsv (55 rules); not re-derived here |
## AUDIT-B3-R9 — src/07_world.js lines 601-end vs .decomp 1.18.2 (#14016)
Sources: WorldBorder (+StaticArea/MovingArea), DragonEggBlock.teleport, ServerChunkManager.tickChunks. Check: tools/audit14016check.mjs (4 breaks caught).
- `spawnStructureEntities`, `installChunk`, `stockChests`, `stockNests`, stream/evict/mesh plumbing, stats: engine plumbing (no vanilla counterpart; render/streaming) — **out of scope / benign**.
- `doesNotGenerateChunks`: **match** (spectator && !spectatorsGenerateChunks).
- `randomTick`: skip of uniform-air sections is a pure shortcut (**benign**); tickChunks gates only SPAWNING on `border.contains(ChunkPos)` (line 370), not random ticks, so no border test here is **match**.
- Border size default 59999968 (= (float)5.999997E7), maxRadius 29999984, damage 0.2, safe zone 5, warning 15/5, clamp of bounds: **match**. `lerpSize` (old==new → static, size lerp, stage growing/shrinking/stationary): **match**.
- `WB.contains` (BlockPos overload `x+1 > west && x < east`): **BUG, fixed** — it tested `x >= west`, so with a fractional west/north edge (odd size or odd centre) the straddling block cell was outside. No-margin call is now the BlockPos overload; a margin (0 too) is the strict double overload. The goat box test passes margin 0.
- `WB.clipAxis`: **BUG, fixed** — vanilla's collision shape is cuboid(floor(west)..ceil(east)), the engine clipped at the exact bound (differs for fractional edges).
- `dragonEggTeleport`: **match** (draw order x1,x2,y1,y2,z1,z2; 1000 tries; air + border.contains(BlockPos); setBlockState flag 2 then removeBlock). Benign: only state 0 counts as air (cave_air/void_air are never placed in this engine).
- `canCollide` 2x-distance gate: not modelled; only skips the clip for far entities, which is already outside the shape — **benign**.
## #14014 — .decomp 1.18.2 comparison: 04x_struct_stronghold.js (vs StrongholdGenerator.java, StrongholdFeature.java)
04x is the stronghold's BLOCK GRAMMAR (a reimplementation; header says so). Piece LAYOUT (pickPiece, weights/limits, boxes, draw order, retry loop) is ported draw-for-draw in 04x2_stronghold_pieces.js (#13900, golden-held) and is not this file's.
- `ST.WALL_MIX` / `wallName` (StoneBrickRandomizer 0.2/0.5/0.55 -> cracked/mossy/infested/plain): MATCH. Benign: position hash instead of the sequential `nextFloat` (chunk-order independence, header).
- `MAX_DEPTH = 50`, `MAX_SPAN = 112`: MATCH values (`pickPiece` `> 50`, `abs(x - start.minX) <= 112`). Deviation (ruled in header, D-124): the legacy `expand` walk applies span to the walk origin, not the start box min, and its own piece count; real layout is 04x2.
- Piece box sizes (11 kinds: Corridor 5x5x7, Turn 5x5x5, SquareRoom 11x7x11, FiveWay 10x9x11, Stairs 5x11x8, Spiral 5x11x5, Prison 9x5x11, ChestCorridor 5x5x7, Library 14x11x15, PortalRoom 11x8x16): MATCH.
- Piece weights in `WEIGHTED` (22/10/10/…) and the fixed-depth portal room: DEVIATION, not vanilla (vanilla 40/5/20/20/10/5/5/5/5/10/20 with limits and `generatedCount`, library only at depth>4, portal only >5); superseded by 04x2 for layout. Filler/plug kinds are engine inventions.
- Interiors (stairs, library shelves, prison cells, portal dais, frame eye rolls, spawner/chest block entities, loot): DEVIATION, header-declared ("exact interior of each room NOT CLAIMED"). Vanilla frame eyes (`nextFloat() > 0.9`) are not drawn. Mapping 04x2 boxes onto real interiors is the open work; no new finding invented here.
- Check: tools/strongholdaudit14014check.mjs (4 breaks caught). No BUG found in the compared numbers.
## 04t_jigsaw.js processors vs .decomp 1.18.2 (#14012)
Compared: RuleStructureProcessor, StructureProcessorRule, BlockRotStructureProcessor, ProtectedBlocksStructureProcessor, AxisAlignedLinearPosRuleTest, LinearPosRuleTest, PosRuleTest wiring. (Template-pool/jigsaw matching and village seed parity are #13941, not here.)
- `rule`: first matching rule wins and its output replaces the state; `input && location && position` conjunction; position_predicate optional (default always-true): MATCH.
- `random_block_match` / `random_blockstate_match` / `axis_aligned_linear_pos` / `linear_pos` / `block_rot` randomness: **ruled deviation (D-141/D-185 header of 04t)**: a pure position hash instead of vanilla's `new Random(MathHelper.hashCode(pos))` (Rule) / `getRandom(pos)` (BlockRot). The header's reason (sequential draw) is not vanilla's real shape, since both vanilla seeds are per block position; the distribution matches, the particular blocks do not. Comparators: `<` vs `<=` on nextFloat is benign.
- `block_rot`: keep iff `nextFloat() <= integrity` (integrity>=1 keeps all): MATCH in distribution.
- `axis_aligned_linear_pos` / `linear_pos`: **BUG, FIXED.** Vanilla distance is `|current - pivot|` per axis (Manhattan for linear), pivot = (centre x, minY, centre z) of the structure's first piece box (StructureStart.place). The engine used the absolute world coordinate, so `high_rampart`'s y-ramp (0..100 → 0..0.05) was already ~0.05 at world y>100 / saturated far from vanilla's 0..~0.02 near the start. Pivot is now stamped on every piece at assemble time. Check: `jigsawpivot14012check` (4 breaks caught).
- `AxisAligned` range check `min>=max` throws in vanilla; engine throws only for linear_pos and uses `f=0` when equal for axis-aligned: benign (no data file has equal bounds).
- `protected_blocks`: **deviation, unreached**: engine protects any non-air cell; vanilla protects only `#features_cannot_replace`. Only fossil_rot/coal/diamonds use it, and fossils are placed by 04n, never through jigsaw pools, so no output depends on it. Tag contents not in .mcdata, so not changed.
- Compare of unknown type: engine throws (kept; stricter than vanilla's codec error, same effect).

## Sweep 5 (#14013) — .decomp 1.18.2 comparison of 04u_struct_surface.js (piece contents, loot, mobs)
Pinned by tools/audit14013check.mjs (swamp hut, 4 breaks caught). Start/box positions are STRUCT-V-LAND's, not compared here.

| function (vanilla class) | verdict |
|---|---|
| `SU.writeBeard`, `survey`, `tooRough/tooLow` | engine-only terrain negotiation: ruled deviation (D-188, D-243), not vanilla code |
| `swamp_hut` (`SwampHutGenerator.generate`) | **BUG, fixed**: the engine built an invented hut (spruce fence stilts, hollow 5x4x7 shell, no roof stairs, no mushroom pot, beard under it). Now vanilla's fills/blocks in vanilla order from the 04w2 `SwampHutGenerator` table plus the 26 spruce-stair roof (corner shapes outer_right/left), oak-log stilts via `fillDownwards` (new `SU.writeDowns`: down through air/water), no beard (terrain_adaptation none). Witch/cat: spawned by the structure-spawn channel (07i/07x2/containsAt), match |
| `desert_pyramid` (`DesertTempleGenerator`) | **BUG, open**: hand-built stepped pyramid with 4 bare chests, not vanilla's ops (04w2 `DesertTempleGenerator.ops()` holds them; chests have no loot table, vanilla `chests/desert_pyramid`, and no trap-chamber layout match). Filed |
| `jungle_pyramid` (`JungleTempleGenerator`) | **BUG, open**: hand-built 12x15 shell with a position-hash mossy pick; vanilla uses the mossy-cobblestone random selector, a specific room layout, levers/tripwire/dispensers and 2 loot chests (`chests/jungle_temple`, `chests/jungle_temple_dispenser`). Filed |
| `igloo` (`IglooGenerator`) | not compared line by line: shaft offset (3,?,5) vs vanilla `OFFSETS_FROM_TOP` (2,-3,4) and depth draw `4+nextInt(4)` need a referee run. Filed |
| `ruined_portal` (`RuinedPortalStructurePiece`) | placement draw order (setup/mirror/rot/placement) checked against RuinedPortalFeature.addPieces in #13900/#13604; processors, lava/netherrack blob and chest loot not compared. Filed |
