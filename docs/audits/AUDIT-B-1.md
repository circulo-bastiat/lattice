# AUDIT-B-1 — src/00_ns.js .. 02q_serverconfig.js (slice 1 of 14, #12857)

## OWED rows (whole slice)
- `Sound.OWED_SOURCES.record` (02j_sounds.js) was STALE: jukebox discs (14l_use.js:621) and note blocks (07fn_noteblock.js:171) already play with `source:'record'`. Row struck; list now empty (optionscheck + stagecheck pass).
- `Text.JSON_OWED = []` (02i_text.js) and `SV.OWED_GROUND = []` (02k_survive.js) are empty by assertion (supportcheck / scan); kept.
- No TODO/FIXME/HACK in the 27 files (grep).

## 01_util.js: unreferenced exports (grep over src/ and tools/, 0 hits outside the file or inside it)
- `U.clamp`, `U.lerp`, `U.smooth`, `U.spline`: no caller anywhere (the noise module has its own `N.smooth`, 03b_noise.js:270; MathHelper ports live in 02q_utilmath.js). Dead-code candidates.
- `U.mat4.identity`, `U.mat4.copy`: no caller (camera uses create/perspective/fpsView/multiply only). 02q_utilmath.js `M4.identity` is a separate, used implementation -> duplicate matrix helper family (two Mat4s).
- FIXED: deleted these plus `U.fbm2`/`U.fbm3` (also no caller); `tools/utildeadcheck.mjs` fails on any unreferenced U.* export (3 breaks caught).

## Unreferenced members, scan of 13 files (exported/object members with exactly 1 hit in src+tools+json = the definition)
Files scanned: 00_ns, 01b_inflate, 02m_jrandom, 02n_nbt, 02o_net, 02o_netlistener, 02p_particle, 02q_profiling, 02q_screen, 02q_serverconfig, 02i_text, 02j_sounds, 02k_survive. Only 6 hits:
- 02n_nbt.js:621-630 `createNumeric`, `createBoolean`, `getNumberValue`, `getMapValues` (NbtOps DynamicOps surface, ported 1:1 from vanilla; no caller). Kept as parity API surface, not dead logic; delete only with the rest of the unused DynamicOps methods if ever wanted.
- 02q_profiling.js:16 `onPacketReceived`/`onPacketSent` no-op stubs (vanilla ServerMetricsSamplersProvider hooks); 02q_serverconfig.js:348 `areCommandBlocksEnabled` constant true (vanilla server.properties enable-command-block default is false in a dedicated server, true here by single-player ruling). No caller.
- Nothing else in those 13 files is unreferenced.

## Unreferenced members, scan of 11 more files (1 hit in src+tools+json = the definition; candidates only, none deleted)
- 02f_tags.js `T.blockIds`, `T.blockTagCount`; 02g_items.js `IT.NO_TAB`, `IT.forBlockName`, `IT.isHandheld`, `IT.isTinted`; 02l_advancements.js `Adv.frameForName`, `M.setListener`.
- 02q_biomeclasses.js `P.get{Continentalness,Erosion,Humidity,Temperature,Weirdness}Parameters`, `P.getHumidityDescription`, `P.method_40015`, `M.method_38666` (vanilla MultiNoiseUtil surface, worldgen is a ruled deviation); 02q_recipeclasses.js `MP.isErrored`; 02q_registry.js `R.RegistryEntryType`.
- No hit in 02_blocks, 02b_registry, 02e_templates, 02h_recipes, 02l_dimension.
- Not deleted: need a per-member decision (parity surface vs dead); the 02g_items helpers (`isHandheld`/`isTinted`/`forBlockName`) are the likeliest real dead code.

## Not reached
left: per-file comparison against .decomp for all 27 files; duplicate-helper/copied-constant scan beyond 01_util.js.

## FIXED (run 3)
- Deleted `IT.isTinted`, `IT.isHandheld`, `IT.forBlockName` (02g_items.js; grep: no caller in src/tools). `tools/itemsdeadcheck.mjs` fails on any unreferenced `IT.<fn>` (3 breaks caught).

## FIXED (run 4)
- Deleted `T.blockIds`, `T.blockTagCount` (02f_tags.js), `Adv.frameForName` (02l_advancements.js), `IT.NO_TAB` (02g_items.js): 1 hit each in src+tools. `tools/membersdeadcheck.mjs` fails if any returns or gains a caller (4 breaks caught).
- Kept (candidates, parity surface): `M.setListener`, `MP.isErrored`, `R.RegistryEntryType`, MultiNoise getters, NbtOps methods.

## FIXED (run 5)
- `tools/owedrowscheck.mjs`: the three OWED tables in the slice (`S.OWED_SOURCES`, `T.JSON_OWED`, `SV.OWED_GROUND`) must stay empty; a new row has to be an issue (3 breaks caught).
- Scan: no commented-out code in the 27 files (only prose comments). Duplicate function names: `clamp` in 02p_particle.js:9 duplicates 02q_worldstate.js:24 and `MathHelper` in 02q_utilmath.js (load order makes sharing unsafe; trivial one-liner, kept). `U.mat4` (column-major, GPU) vs `M4` (row-major, vanilla Matrix4f port) differ in layout: not duplicates.
- Note outside slice: 02q_utilmath.js:310 `AffineTransformation` SVD "not ported (owed)" has no issue; belongs to the slice owning 02q_utilmath.

## FIXED (run 6)
- Deleted `MP.isErrored` (02q_recipeclasses.js) and `R.RegistryEntryType` (02q_registry.js): 1 hit each; added to membersdeadcheck (6 breaks caught). `M.setListener` kept (sets the field other code reads).

## FIXED (run 7)
- Stale "owed" prose removed (02j_sounds header + per-biome music, which `S.BIOME_MUSIC` implements; 02l_advancements matcher comment). `owedrowscheck` now also fails on any "owed" comment in the 27 files without an issue number (4 breaks caught).

## .decomp comparison (run 8): 02m_jrandom.js
- Compared line by line with JDK 17 `java.util.Random` / vanilla `LegacyRandomSource`: multiplier 0x5DEECE66D, addend 0xB, 48-bit mask, seed scramble `(seed ^ mult) & mask`; `next(bits)` (two 24-bit halves, every product < 2^53); `nextInt(bound)` (power-of-two shortcut `bound*next(31)>>31`, rejection loop with int overflow test); `nextLong` = `(next(32)<<32)+next(32)` signed; `nextFloat` = `next(24)/2^24`; `nextDouble` = `((next(26)<<27)+next(27)) * 2^-53` (1.1102230246251565e-16); `nextBoolean`; polar `nextGaussian` with the spare cached (`U.polarGaussian`). All match. No deviation, no dead member, no duplicate (the one Random in src). `tools/jrandomcheck.mjs` covers it against the real JVM.
- Only difference: `U.polarGaussian` uses `Math.log`/`Math.sqrt` where Java uses `StrictMath`; V8's `Math.log` is fdlibm-derived (ieee754::log), so results agree. The 256-iteration cap there is a test-stub guard, unreachable with a real Random.
- left: the other 26 files' .decomp comparison.

## .decomp comparison (run 9): 02n_nbt.js `N.escape`
- `NbtString.escape` compared line by line with .decomp NbtString.escape: leading-space sentinel, backslash doubling, quote char chosen as the opposite of the first quote seen (`'`->`"`, `"`->`'`, default `"`), escaping only of the chosen quote, same result. Match. Key quoting (`escapeName`, `[A-Za-z0-9._+-]+`) uses the same simple-key pattern as vanilla's SIMPLE_NAME.
- No deviation found. left: other 25 files' .decomp comparison (02n_nbt rest: StringNbtReader, NbtIo).

## .decomp comparison (run 10): 02q_profiling.js
- `ChunkGenerationSample.fromEvent` (chunkPosX read twice, vanilla bug kept), `ServerTickTimeEvent` (`(long)(1000000.0F * ms)`), NoopProfiler surface, Finishable.NOOP: match the decomp. Only difference: vanilla multiplies in float32, JS in double, so the nanosecond count can differ by under 1 ns for non-dyadic ms; nothing reads it (NoopProfiler is the only instance). Not worth a fix.
- left: the other 24 files' .decomp comparison (02n_nbt rest: StringNbtReader, NbtIo).

## Run 11: status
- Re-checked OWED rows: `S.OWED_SOURCES`, `T.JSON_OWED`, `SV.OWED_GROUND` still empty (owedrowscheck covers them). No new findings; no code change.
- left: .decomp comparison for the other 24 files (02n_nbt rest: StringNbtReader, NbtIo).
