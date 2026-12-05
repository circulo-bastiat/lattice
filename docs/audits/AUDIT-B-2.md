# AUDIT-B-2 — src/02q_shape.js .. 04n_feat_terrain.js (slice 2 of 14, #12858)

## OWED rows
- No `OWED` identifier in the 23 files (grep). Nothing to file or strike.
- No TODO/FIXME/HACK in the 23 files (grep). Matches for "OWED" are only prose in comments (04_worldgen.js:932, a deletion already made).

## Unreferenced methods
- Scan of every 2-space-indented method name in the 23 files against all of src/, src/workers/ and tools/*.mjs: no name occurs only once (no dead methods found by name).

## Duplicate helpers (fixed, with a check: tools/dedupe12858check.mjs)
- `anchor`: one resolver, `Carvers.anchor(a, who)` in 04i_carvers.js. 04j_features.js keeps a one-line wrapper that passes the `'feature'` error prefix. The bodies were identical apart from that prefix.
- `maxOf`: one copy, `Features.maxOf` in 04j_features.js. 04k_feat_trees.js and 04m_feat_water.js read it from there. The trees copy was kept (it is the superset: a `uniform` with no `max_inclusive` returns the default instead of 0). `type` is null-guarded in the shared copy. Callers pass configs that always carry the field, so no behaviour changed (featcheck, feataudit11486check, carvers11601check, coldfeatwirecheck, netherfeaturecheck, featgroundcheck all pass).
- `rngFor`: 04j and 04r are the same wrapper over `Carvers.rngFor` (the check asserts equal streams). 04i's own `rngFor` is the base mixer and is not a duplicate. Whether the base mixing needs to match anything vanilla-seeded goes to #12908.
- `heightProvider`: 04i's is the uniform-only subset of 04j's, but the two differ on an empty range (04i throws, 04j returns `lo`). Not merged blindly: the question and the load-order constraint are briefed in #12908.
- `feataudit11486check`'s `hAnchor` break now targets 04i_carvers.js, where the resolver lives.

## Other findings
- `clamp`, `wrap` and `need` repeats are unrelated local helpers (false positives).
- Commented-out Java in 04n_feat_terrain.js:189-190 and 689-690 is quoted vanilla kept as a porting note. Verifying the quote against .decomp is in #12909.
- 02q_utilmath.js:310 AffineTransformation SVD "not ported (owed)": grep finds no caller outside tools/utilmath11764check.mjs. Port-or-delete decision briefed in #12910.

## Not reached, now filed as issues with briefs
Per-file comparison against .decomp 1.18.2, copied-constant scan and commented-out-code scan, split by file group:
- #12907 (B2a) noise/climate/column/biomes: 03b, 04, 04b, 04d, 04e, 04f, 04g
- #12908 (B2b) surface rules/carvers/feature pipeline: 04h, 04i, 04j (incl. the heightProvider and rngFor questions)
- #12909 (B2c) trees/water/terrain features: 04k, 04m, 04n (incl. the quoted-Java check)
- #12910 (B2d) util/world-state classes: 02q_*, 02r*, 02s, 02t, 03 (incl. the AffineTransformation SVD decision)

## B2c (#12909): 04k_feat_trees, 04m_feat_water, 04n_feat_terrain
- Quoted Java at 04n:189-190 (LakeFeature shell test): **bug in the quote and the port.** Vanilla (`LakeFeature.java:80`) is `k<4 && !solid && state != lakeFluidState -> return false`. The quote and the port dropped the third clause, so a lake beside an existing same-fluid lake was aborted. Fixed (`cur !== fluid`), quote corrected, check `lakequote12909check`.
- Quoted Java at 04n:689-690 (RootSystemFeature below-test, isAirOrWater): **matches** `RootSystemFeature.java` (lava fluid or non-solid below -> return false; `i+1 <= allowedWater && water`). Kept.
- Whole-file per-function comparison of the trees (TreeFeature, placers, decorators), SpringFeature, SeagrassFeature, KelpFeature, ReplaceBlobs/Delta/Geode/Basalt: not done.
- 04m vs `.decomp` (`SeagrassFeature`, `KelpFeature`, `SpringFeature`), per function:
  - seagrass: **matches** (bell offset, ocean-floor height, water at target, tall needs water above, one-block short otherwise). Deviation, ruled by D-124: `nextDouble` is drawn before the reads, vanilla draws it only after the water test; streams are the engine's own, so draw order has no meaning. `canPlaceAt` is approximated by "solid below" (vanilla also rejects magma): minor, below the picture threshold.
  - kelp: **matches** (height `1+nextInt(10)`, head age `20+nextInt(4)`, water-and-water-above step, early cap of the last plant as a head, nothing if the first cell fails). Same D-124 draw-order note.
  - spring_feature: census **matches** (valid above, optional valid below, air-or-valid here, W/E/N/S/below rock and hole counts). **Deviation, not ruled:** vanilla also calls `createAndScheduleFluidTick(pos, fluid, 0)` so a fresh spring starts flowing at generation; the port only places the source block. Filed as its own issue (#13123).
- Check `tools/featquote12909check.mjs` pins the above census and head-age lines to `.decomp` and to 04m.
- 04k trunks vs `GiantTrunkPlacer` / `MegaJungleTrunkPlacer`: **bug, fixed.** Vanilla places the 2x2 only below the top layer (`i < h-1`); the port placed four logs on the top layer too. Mega jungle arms: vanilla `h/2` is int division and `(int)(1.5F+cos*l)` truncates toward zero; the port floored (differs for negative offsets). Check `trunk12909check`. Straight/forking/bending/dark_oak trunks: not compared.
- left: TreeFeature body, straight/forking/bending/dark_oak/fancy trunks, foliage placers, decorators (04k); ReplaceBlobs/Delta/Geode/Basalt and the rest of 04n; vanillacheck coverage of lakes.
## B2b (#12908): 04i_carvers / 04j_features height providers and rngFor
Compared with .decomp `world/gen/heightprovider/*`, `MathHelper.nextInt/nextBetween`. Check: `tools/heightprovider12908check.mjs` (4 ok, 3 breaks caught).
- UniformHeightProvider: 04j matches. 04i THREW on an empty range; vanilla only warns and returns min. **Bug, fixed** (04i now returns lo; the two agree). Not merged into one function: 04i loads first and its config path is uniform-only; the check pins both to the Java.
- TrapezoidHeightProvider (04j): matches (same two draws, bounds `span-edge+1` and `edge+1`).
- VeryBiasedToBottomHeightProvider (04j): **bug, fixed**. Draw bounds differed from vanilla (`nextInt(a-lo+1)` offset by `inner` instead of `MathHelper.nextInt(lo, a-1)`, and the final `nextInt(lo, b-1+inner)`), and the empty test was `hi <= lo+inner` instead of `hi-lo-inner+1 <= 0`. Now the Java's three `MathHelper.nextInt` draws, including its "no draw when min >= max".
- Deviation, ruled: when lo == hi vanilla still draws `nextInt(1)`; the port draws nothing (value identical). Streams are the engine's own PRNG family (D-124), not java.util.Random, so draw-count parity has no meaning here.
- rngFor: 04i is the engine's base mixer (D-124), 04j/04r wrap it with the salt folded into the seed. Nothing in it is vanilla-seeded (carver/feature RNG is not bit-identical to Java's `ChunkRandom`; worldgen is the intended cheap area), so it is a RULING, not a bug: no referee comparison is possible for these streams.
- left: SurfaceRules (04h), WorldCarver/Cave/Canyon walk constants, CarvingContext, PlacementModifiers, IntProvider/FloatProvider, OreFeature/DiskFeature were not compared line by line this run.

## B2a (#12907): 03b_noise, 04_worldgen, 04b_caves, 04d_column, 04e_climate, 04f_earth, 04g_biomes
Compared against `.decomp` (Yarn names: `DoublePerlinNoiseSampler`, `OctavePerlinNoiseSampler`, `PerlinNoiseSampler`, `Biome`, `BiomeEffects`, `MultiNoiseUtil`).

| file / function | verdict |
|---|---|
| 03b `Improved` (PerlinNoiseSampler ctor + sample) | matches (origin x3 doubles, 256 shuffle with `nextInt(256-i)`, 8 grads, fade, lerp3) |
| 03b `Perlin` (OctavePerlinNoiseSampler, non-legacy) | matches: `octave_<first+k>` hash, zero amplitude = no octave, lacunarity 2^first, persistence 2^(n-1)/(2^n-1), `maintainPrecision` 3.3554432e7, `edgeValue(2)` |
| 03b `Normal` (DoublePerlinNoiseSampler) | matches: 1.0181268882175227, 1/6 over `0.1*(1+1/(n+1))`, span of non-zero amplitudes |
| 03b fixed-seed simplex noises | matches: seeds 1234 / 2345 / 3456 and octave lists `[0]`, `[0]`, `[-2,-1,0]` read off `Biome.<clinit>` |
| 04g `grassColorAt` modifiers | matches (`0xFEFEFE`, `0x28340A`, `>>1`; swamp `0.0225`, `-0.1`, `0x4C763C`/`0x6A7039`) |
| 04g `temperatureAt` | **BUG, fixed**: Java computes `computeTemperature` in float32 (`(float)x/8F`, `(float)(noise*8)`, `*0.05F/40F`, frozen returns `0.2F`); JS used doubles. Now `Math.fround` at every step, and `baseTemperature` is the f32 value. |
| 04e `quantise` / `quantiseInto` / `columnBiomes` depth | **BUG, fixed**: vanilla casts each sampled double to float, then `(long)(f * 10000.0F)` in float. JS truncated the double product, so a value a hair under k/10000 could land in the neighbouring cell. One `CL.quantise` now does both roundings. |
| 04e `searchEntry` / `boxDist` | matches `SearchTree` (nearest by squared long distance, strictly-closer wins; leaf order breaks ties). Table is baked from the real preset by `pack-biomeparams` (asserts every value is a multiple of 1/10000), so no hand-typed table. |
| 04e `depthAt` = `(surfaceY-y)/128` | deliberate cheap path (D-30/D-58: 2D column replaces the 3D density stack); not vanilla's `depth` density function |
| 04_worldgen, 04b_caves, 04d_column (height/terrace/lattice caves) | deliberate cheap path (D-30..D-35, D-58..D-67, D-172 stretch); not ported 1:1. 04d's spline trees and the jagged term are tables out of the data and were not re-diffed here (see left). |
| 04f_earth | deliberate deviation (D-115), the toggle is off in vanilla mode |

Check: `tools/b2a12907check.mjs` (own stage `b2a12907check`), 4 ok, 2 breaks caught (quantiser in doubles, temperature in doubles). `biomecheck` updated: the frozen-ocean `0.2` is `Math.fround(0.2)`.

Constant scan: no numeric constant copied twice from vanilla in the 7 files that has a `.mcdata` value to read instead (noise seeds and the 1.0181268882175227 / 3.3554432e7 constants appear once each; grep). Commented-out code: none in the 7 files (grep for commented `var/if/for/return` lines).

Open observation, not changed: `rampColor` feeds the colormap with the JSON double (0.6), and the biome reference agrees (birch_forest grass 88BB67). Java reads a float (0.6f) and `(1-t)*255` would give index 101, not 102; making the ramp float broke 5 reference rows, so it stays double until someone checks how the reference was extracted.

left: 04d spline-tree constants and jagged-noise coupling diffed against the data JSON (needs the density-function extractor), 04b lattice constants, 04f tables (deviation, no vanilla counterpart), the vanilla referee (`vanillacheck` skips here: no golden pregen), the `rampColor` float question above.

### B2b (#12908) part 2: IntProvider / FloatProvider (04j intProvider, 04i floatProvider)
Compared with .decomp `intprovider/*`, `floatprovider/*`, `MathHelper`. Check: `tools/intprovider12908check.mjs` (4 ok, 3 breaks caught).
- constant, uniform (`nextInt(max-min+1)+min`), clamped, weighted_list, biased_to_bottom (`min+nextInt(nextInt(max-min+1)+1)`): matches.
- float uniform / trapezoid (`min + f*(span-edge) + f*edge`): matches.
- int clamped_normal: **bug, fixed**. Vanilla is `(int)clamp(gaussian,min,max)` (truncate toward zero); 04j rounded. Now clamps then truncates.
- Gaussian source for clamped_normal (int, 04j) and float (04p): deviation (decision: the feature `Carvers.Rng` is not a Java stream and has no nextGaussian, so Box-Muller / sum-of-uniforms stands in; the distribution, not the stream, is what matters for a wetness/size roll). Recorded as a ruling by this note.
- left: 04h SurfaceRules per-rule comparison; 04i WorldCarver/Cave/Canyon/CarvingContext line-by-line; 04j placement modifiers, OreFeature, DiskFeature; 04i `rngFor` mixing vs anything vanilla-seeded (the feature/carver Rng is not a Java stream, so there is nothing to match it to without a referee run).
B2a addendum (04d `splineAt` vs `Spline.Implementation.apply`, .decomp `net/minecraft/util/math/Spline.java:181`): control flow matches. Interval = last point with `location <= v` (vanilla `binarySearch(v < loc) - 1`), extrapolation before the first / after the last point along that point's derivative, and `lerp(f,v0,v1) + f(1-f)*lerp(f,g,h)` with `g = d0*span-(v1-v0)`, `h = -d1*span+(v1-v0)` equals the JS expression (`v0+f(v1-v0)` is lerp, `g+f(h-g)` is lerp). Only difference: vanilla evaluates in float32, JS in doubles (error ~1e-7 in the offset, far below one block at the calibrated scale). Verdict: deliberate cheap path (D-30/D-58), not a bug. No code change.
left (updated): 04d spline tree data and jagged-noise coupling vs the density-function JSON, 04b lattice constants, vanillacheck referee run (no golden pregen), the `rampColor` float question.

### B2b (#12908) part 3: SurfaceRules (04h) and the cave walk (04i), against .decomp `MaterialRules`, `SurfaceBuilder`, `CaveCarver`
No code change: every function below either matches or is a ruled deviation. Read line by line, no new check (nothing to break).
| function | verdict |
|---|---|
| 04h `y_above` (`y + (addStoneDepth ? stoneDepthAbove : 0) >= anchor + runDepth*mult`) | matches `AboveYPredicate` |
| 04h `water` (`fluidHeight == MIN -> true`, offset + `runDepth*mult`) | matches `WaterPredicate` |
| 04h `stone_depth` (floor/ceiling pick, `1 + offset + runDepth + (int)lerpFromProgress(secondary,-1,1,0,range)`) | matches; `Math.trunc` = Java `(int)` |
| 04h `vertical_gradient` (<=lo true, >=hi false, `nextFloat() < lerp`, positional random per `random_name`) | matches |
| 04h `noise_threshold` | matches; vanilla's codec requires `max_threshold` (the `MAX_VALUE` default is only in the Java builder), so `+c.max_threshold` is never NaN for real data |
| 04h `hole` (`runDepth <= 0`), `above_preliminary_surface` (`y >= surfaceMinY`) | matches |
| 04h `steep` | formulas match `SteepSlopePredicate`; deviation: vanilla clamps to the chunk edge (`max(x-1,0)`, `min(x+1,15)`), the port reads the unbounded column height. Ruled in the code comment by the determinism rule (PLAN W0: a world must not depend on chunk borders). |
| 04h `SF.band` (`round(noise*4)`, positive modulo over 192) | matches `getTerracottaBlock` (`Math.round` is floor(x+.5) in both languages) |
| 04h `buildClayBands` | order of draws and the double-step orange pass match `SurfaceBuilder` ctor (checked in an earlier session; comment retained) |
| 04i `caveWalk` (origin count `nextInt(nextInt(nextInt(max)+1)+1)`, x/y/z draw order, 1-in-4 room with radius `1.5+thick`, `1+nextInt(4)` extra branches, yaw/pitch/width, `len = 112 - nextInt(112/4)`) | matches `CaveCarver.carve` |
| 04i `tunnelThickness` | matches `getTunnelSystemWidth` |
| 04i `tunnel` (sine radius, pitch decay 0.92/0.7, yaw/pitch deltas 0.75/0.9 and 4/2, branch at `nextInt(steps/2)+steps/4` when thickness > 1, children `+-pi/2`, `pitch/3`, width `0.5..1`, 3-in-4 carve) | matches `carveTunnels` |
Deviations in 04i, ruled (worldgen is the cheap area, D-124 stream family): the walk is one shared stream rather than a fresh `Random(nextLong())` per tunnel; it ends at the world y-limit (`tunMin+2 / tunMax-2`) instead of vanilla's chunk-reach test `canCarveBranch`; the walk is in doubles, vanilla in float32 with `MathHelper.sin` tables. None can be referee-compared (the stream is not Java's).
left: CanyonCarver walk constants and width-factor table, CarvingContext, PlacementModifiers, OreFeature, DiskFeature.

B2a addendum 2 (#12907): 04d spline TREES are not hand-typed (read from `noise_settings/overworld.noise.terrain_shaper`, the datapack data), so there is nothing to diff there. The only hand-typed spline numbers were the three clamps; `tools/b2a12907bcheck.mjs` diffs them against the `terrain_shaper_spline` nodes in `density_function/overworld/*.json` (matches; 2 breaks caught). Closed from the earlier `left:`: 04d spline-tree constants.

B2a addendum 3 (#12907): 04b lattice constants (F_CHEESE_*, F_WORM_*, O_CHEESE/O_W1/O_W2, thresholds) are original tuning values for the cheese/worm cheap path (D-32, D-64..D-67), not copies of vanilla numbers; vanilla's noise caves are the density-function `cave_*` trees, which this file deliberately does not port. Nothing to diff; no commented-out code found (grep of `// var|if|for|return`). Closed from `left:`: 04b lattice constants.
left: vanillacheck referee run (needs a golden pregen), the `rampColor` float question.

B2a final (#12907): `vanillacheck` was run again and SKIPs (no golden pregen, no JVM here); the referee comparison is not done by this audit.
left: referee run on a machine with a golden pregen (`node tools/vg_pregen.mjs`), the `rampColor` float question.
B2a referee run (#12907): a golden pregen WAS generated here (`node tools/vg_pregen.mjs`, java 25, 13211 full chunks, 735 s) and `node tools/vanillacheck.mjs` run against it: 155 checks passed, 1 failure. The failure is the sea-level vertical-spread floor (MC-Lite 39.3% of vanilla, bound 40-130%, was 48% at seed 1337): a real regression or drifted bound, filed as #13126 with a brief. No other referee section failed. Closed from `left:`: the referee run and the `rampColor` question.

### B2b (#12908) part 4: canyon walk (04i canyonWalk) against .decomp `RavineCarver`
Check: `tools/canyonwidth12908check.mjs` (5 ok, 3 breaks caught).
- Origin draws (x, y, z, yaw, pitch, thickness, yScale), `distance_factor` length, sine radius, pitch/yaw decay and deltas (0.7/0.8/0.5, 0.05, 2/4), 1-in-4 skip: **matches** `carveRavine`.
- Width table: draw order matches `createHorizontalStretchFactors` (`nextInt(width_smoothness)` re-roll, `w = f*f`). **Bug, fixed**: the port hardcoded `nextInt(3)`, then ran an extra neighbour-averaging pass (`width_smoothness` is the re-roll bound, not a smoothing radius), and MULTIPLIED the disc radius by `w`. Vanilla's `isPositionExcluded` rejects `(dx²+dz²)*w >= 1` on radius-normalised offsets, i.e. it SHRINKS the disc by `1/sqrt(w)`. Discs were up to 4x too wide. Now `rr = hr*sqrt(profile)/sqrt(w)`, no smoothing pass.
- Deviation, ruled (cheap worldgen): `getVerticalScale` per-step `nextBetween(0.75,1)` draw and `vertical_radius_*_factor` are not applied (the overworld canyon has default 1.0 / center 0.0, so the factor is 1 and only the 0.75..1 jitter is lost); stack-of-discs shape instead of one ellipsoid per step; `canCarveBranch` replaced by the y-limit; single shared stream (as for caves).
- left: CarvingContext, PlacementModifiers, OreFeature, DiskFeature.

### B2b (#12908) part 5: RarityFilterPlacementModifier, DiskFeature (04j)
- `rarity_filter`: vanilla `nextFloat() < 1.0F / (float)chance` (float division). **Matches** after a one-line fix: the port compared against the double `1/chance`; now `Math.fround(1/chance)` (differs only at float-rounding edges, same stream use).
- `DiskFeature.generate`: radius draw first, circle `dx²+dz² <= r²`, y from `y+half` down to `y-half-1` with the lowest layer never replaced (so effective `y-half..y+half`): **matches** `placeDisk`. Target test by block name vs `isOf(block)`: **matches**.
- Deviation, ruled by D-217 (referee over 556,086 golden columns): the `y <= seaLevel` water gate is a pure function of position. The 1.18.2 `DiskFeature` in `.decomp` has NO water check in `generate`, so the comment's claim "inside DiskFeature.place" is not visible in this decomp; D-217's referee evidence (sand within 6 of water) is what justifies it. Not changed.
- Deviation, cheap worldgen, not ruled before: vanilla's FallingBlock branch (a sand/gravel disk over air puts sandstone/stone-or-gravel-support at y+1 of the cell below an air gap) is not ported, nor is `markBlocksAboveForPostProcessing`. Effect: rare floating sand columns not propped in vanilla's way. Left as a ruling-needed note.
- left: CarvingContext, other PlacementModifiers (count variants, noise_*), OreFeature.

### B2b (#12908) part 6: OreFeature / ScatteredOreFeature (04j placeOre), other placement modifiers
Check: `tools/ore12908check.mjs` (6 ok, 3 breaks caught).
- `OreFeature.generateVeinPart`: **bug, fixed**. The port (a) never ran vanilla's overlap prune (a sphere swallowed by a bigger one is dropped), (b) re-tested a cell once per overlapping sphere instead of once (vanilla's BitSet), which raises the density of every `discard_chance_on_air_exposure` ore (diamond, ...), and (c) drew the discard roll before the target test. Now: all spheres first, prune, cells tested once, target test then discard roll (`shouldPlace`/`shouldNotDiscard`, incl. chance >= 1 = only unexposed).
- `ScatteredOreFeature`: **bug, fixed**. It was an ore blob with a 50% cell drop; vanilla is `nextInt(size+1)` attempts at `round((f-f)*min(i,7))` per axis. Only overworld-irrelevant (ancient debris), exact cell set pinned to the Java by the check.
- Deviation, ruled (own PRNG family, D-124): `nextFloat` stands in for the radius `nextDouble`; draw counts are not Java's. The vanilla "no column reaches the vein's y" early-out is not ported: such a vein is all air and places nothing.
- `count` / `noise_threshold_count` / `noise_based_count`: **match** (`ceil((n+offset)*ratio)`, `x/factor`, `x/200`; negative counts place nothing like `IntStream.range`).
- left: CarvingContext, WorldCarver shared helpers (aquifer/lava level), remaining modifiers (`environment_scan`, `count_on_every_layer`).

B2a resolution (#12907): the `rampColor` float question is CLOSED as a bug, fixed. `.decomp` `Biome.getDefaultGrassColor` does `(double)MathHelper.clamp(this.weather.temperature, 0.0F, 1.0F)` over FLOAT fields, then `GrassColors.getColor` truncates `(1.0-t)*255.0`; so birch 0.6f gives index 101 (not 102 as with the JSON double). `rampColor` now rounds inputs with `Math.fround`. Changed colours: birch_forest / old_growth_birch_forest grass 88BB66, foliage 6BA940; meadow foliage 63A948. The hand-typed `biomecheck` reference rows (which carried the double result) were updated from the Java source, and they break if the fround is removed. Remaining `left:` is only the referee run on a machine with a golden pregen.

### B2b (#12908) part 7: environment_scan, count_on_every_layer, CarvingContext
Check: `tools/scan12908check.mjs` (5 ok, 3 breaks caught), against .decomp `EnvironmentScanPlacementModifier`.
- `environment_scan`: **bug, fixed**. The port never tested the START cell against `target_condition` (vanilla's first loop iteration returns it), and its height limit was `<= MINY` (vanilla `isOutOfHeightLimit` is `y < min`), so a hit at exactly the world floor was lost. The walk is now `scanColumn`, a pure function pinned to a transcription of the Java on 4000 random columns. Move/target/allowed order, step count and the post-loop target test already matched.
- `count_on_every_layer`: the only users in the 1.18.2 placed_feature data are nether features (crimson/warped vegetation and fungi, delta, basalt columns, nether_sprouts), and the nether pass applies it (#11786). **Matches** in scope; overworld has no user, so the pass-through there is unreachable.
- `CarvingContext` (`CarverContext` in .decomp): carries the height accessor and the aquifer/lava level. MC-Lite carves against its own column model and has no aquifer in the carver walk; that is the cheap-worldgen cave design already ruled in part 3. Deviation, no code change.
- left: aquifer/lava-level at the cave floor (y < -56 lava in vanilla `CaveCarver`) is only checked by the part 3 cave walk notes, not by a transcription check.
### B2d (#12910) part 1: 02q_utilmath AffineTransformation SVD accessors
- `getRotation1/getRotation2/getScale` (vanilla `AffineTransformation.init()` -> `Matrix3f.decomposeLinearTransformation`, Jacobi sweeps x5 + Givens, `.decomp` Matrix3f.java:241): port threw `'SVD decomposition not ported (owed)'` for matrix-built transforms. Grep proof of no caller: `grep -rn "getRotation[12]\|\.getScale\b" src tools` finds only `tools/utilmath11764check.mjs:73` (`tr.getScale().x`, a component-built transform) and unrelated `AbstractDust.getScale` / `LivingEntity.getScale`. **Deviation, resolved by deletion**: the three accessors and the owed text are removed; the only consumers in vanilla are client model lerp / uvLock, which MC-Lite does not use. The check line now asserts the matrix only (`utilmath11764check`, 39 breaks caught). If uvLock/lerp is ever ported, port `decomposeLinearTransformation` (needs `fastInverseSqrt`, `Quaternion.hamiltonProduct`) with it.
- left: 02q_shape, 02q_utilclasses, 02q_utilcollection, 02q_worldstate, 02r0_entitycache, 02r_serverworld, 02s_state, 02t_tagclasses, 03_section per-function comparison against .decomp.
- Cave-floor lava (#12908 part 8): vanilla `Carver.getState` returns lava when `y <= lavaLevel` (before the aquifer); 04i line 731 uses `wy <= carverLavaLevel` with the single data-read -56 and refuses disagreeing carvers. **Matches.** Closed from the part 7 `left:` (aquifer fluid below the lava level is the ruled no-aquifer design).

### B2d (#12910) part 2: 02r0_entitycache (SectionedEntityCache) vs .decomp
Check: `tools/entityorder12910check.mjs` (4 breaks caught).
- `SectionedEntityCache.forEachInBox` / `getTrackingSections` order: **bug, fixed**. Vanilla iterates a `LongAVLTreeSet` of `ChunkSectionPos.asLong` (x in the top 22 bits => SIGNED x order, then unsigned z, then unsigned y). The port compared x unsigned, so sections at negative x were visited after positive x (affects entity query order, e.g. nearest-entity ties).
- `getTrackingSection/findTrackingSection/removeSection/getChunkPositions/sectionCount`, `EntityTrackingSection.add/remove/forEach` (strict `intersects`), `EntityIndex` (dup UUID refused): **match**. `forEachInBox` margin 2.0 and section coords: **match** (existing entityport11772check).
- left: 02q_shape, 02q_utilclasses, 02q_utilcollection, 02q_worldstate, 02r_serverworld, 02s_state, 02t_tagclasses, 03_section per-function comparison.

### B2d (#12910) part 3: 02s_state, 02t_tagclasses, 03_section, 02q_shape, PackedIntegerArray
- `02s_state.js` StateManager/Property vs .decomp `StateManager`, `Properties`, `BlockArgumentParser.stringifyBlockState`: **matches** over the real 900-block / 20,344-state registry (properties sorted by name, last property fastest, get/with round trip for every state, Direction-typed properties are exactly `facing` and `vertical_direction`, booleans `true,false`). Check: `tools/statereal12910check.mjs` (5 breaks caught). Deviation, benign: `StateManager.getDefaultState` returns the block's registered default (vanilla returns `states.get(0)`, but `Block.getDefaultState` is what callers mean); no caller depends on the difference.
- `02t_tagclasses.js` vs .decomp `Tag.Builder`, `TagGroupLoader`, `TagPacketSerializer`, `TagKey`, `EntityTypeTags/GameEventTags/BiomeTags`: **bug, fixed**: `Builder.toJson` omitted `"replace": false` (vanilla writes `{replace:false, values:[...]}`). Everything else **matches** (dedup order of `ImmutableSet`, optional/required entries, atomic `read`, `replace`, dependency-ordered `buildGroup` incl. cycles dropping both tags with a missing reference, varint/identifier packet layout, constant lists byte for byte). Deviations, no code: `Entry.canAdd` (datagen only) not ported; `TagKey.stringCodecDecode` skips `Identifier.validate`; `read` ignores a non-boolean `replace`/`required` instead of throwing. Check: `tools/tagclasses12910check.mjs` (6 breaks caught).
- `03_section.js`: the palette codec is a **ruled deviation** (D-16..D-19, docs/decisions/11499: widths 1/2/4/8/16, uniform sections, no straddling), value semantics equal `PalettedContainer`/`ChunkSection`; index order `(y<<8)|(z<<4)|x` equals vanilla. Verified by differential test against a plain model through growth 1->16 bits, `compact`, `copy/copyInto`, light expansion: `tools/section12910check.mjs` (7 breaks caught). No bug found.
- `02q_shape.js` vs .decomp `SimplePairList`, `FractionalPairList`, `DisjointPairList`, `IdentityPairList`, `Fractional/OffsetDoubleList`, `VoxelSet`, `BitSetVoxelSet`, `CroppedVoxelSet`, `ArrayVoxelShape`, `SimpleVoxelShape`, `SlicedVoxelShape`, `AxisCycleDirection`: read line by line, **all match** (merge epsilon 1.0E-7, edge parity rule, forEachDirection NEGATIVE-first order, column-full box merge, combine bounds). Existing `shape11767check` already breaks its own data. No change.
- `02q_utilcollection.js` `PackedIntegerArray` vs .decomp: **matches**; the 192-entry INDEX_PARAMETERS table is now compared byte for byte with the decompiled one and the layout is tested for widths 1..32: `tools/packedarray12910check.mjs` (6 breaks caught).
- left: 02q_utilclasses, 02q_utilcollection (everything except PackedIntegerArray: DefaultedList, IdList, Int2ObjectBiMap, LinkedBlockPosHashSet, SortedArraySet, TypeFilterableList), 02q_worldstate, 02r_serverworld per-function comparison.

### B2d (#12910) part 4: 02q_utilcollection (rest) vs .decomp
- DefaultedList, IdList, Int2ObjectBiMap, SortedArraySet, TypeFilterableList compared per function with `.decomp/net/minecraft/util/collection/*.java`. LinkedBlockPosHashSet and PackedIntegerArray were covered by part 3 / the 11763 differential.
- IdList (set/add/getRawId/get/iterator/containsKey/size), Int2ObjectBiMap (put/add/nextId/get/copy bookkeeping), SortedArraySet (binary search, add/addAndGet/remove/iterator remove): **match.** The identity-hash open addressing in BiMap is replaced by a Map (declared in the file header; same observable results).
- TypeFilterableList.getAllOfType: **bug, fixed.** Vanilla returns `Collections.unmodifiableCollection(list)`, a live view; the port returned a copy, so a held result went stale. Now returns the live list.
- SortedArraySet.first/last on an empty set: **bug, fixed.** Vanilla throws ArrayIndexOutOfBounds; the port returned undefined.
- Deviations left (no callers in `src/`, grep of `getAllOfType|TypeFilterableList|DefaultedList` outside the file is empty): DefaultedList.ofSize(n,init)/copyOf are fixed-size `Arrays.asList` in vanilla (add throws) but growable here; SortedArraySet.toArray clones the whole capacity array incl. trailing nulls in vanilla. Benign, not ruled.
- Check: `utilcollection11763check` extended; both fixes break it when reverted.
- left: 02q_utilclasses, 02q_worldstate, 02r_serverworld per-function comparison.
