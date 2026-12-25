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

## .decomp comparison (#13661): 02i_text.js
- TextColor (parse/fromRgb/getName/toString/equals), OrderedText, StringVisitable, BaseText, TranslationException: match.
- BUG fixed: `T.colorOf('#fff')` was -1 (required 7 chars); vanilla `TextColor.parse` takes any `Integer.parseInt(.,16)`. Now routed through `TextColor.parse`, masked to 24 bits.
- BUG fixed: `fromJson` style booleans used `!!x`, so `"bold":"false"` was true; vanilla `getAsBoolean` = parseBoolean. `tools/text13661check.mjs` (2 breaks caught).
- Not ported (no consumer): Style `insertion`, `font`. Style colour is stored unvalidated (vanilla drops an unparsable name); benign since colorOf returns -1.
- BUG fixed: JSON `clickEvent` `open_file` (not userDefinable) is now dropped like Style.Serializer.getClickEvent; check extended (3 breaks caught).
- left: Texts/Serializer extras, HoverEvent.
## #13662 — 02j_sounds.js vs .decomp (SoundSystem/SoundManager/categories/attenuation)
All MATCH, no bug: SoundSystem.play reach `max(vol,1)*attenuation` (S.attenuate, 16 default); AbstractSoundInstance.getVolume/getPitch = instance*Sound (choice.v/p); getAdjustedPitch clamp 0.5..2 and volume clamp 0..1; WeightedSoundSet nextInt(totalWeight) pick; block mixes BlockItem/WorldRenderer `(v+1)/2,p*0.8`, hit `(v+1)/8,p*0.5` (ClientPlayerInteractionManager:209), fall `v*0.5,p*0.75` (LivingEntity:1496), step `v*0.15` (Entity:929). Local soundcheck reds are host-only (no ffmpeg: 50 clips unencoded).
## 02k_survive.js (#13663, partial)
- Compared with .decomp: rules 1-12, 20-23, 25, 37-40 (Rail/PressurePlate/Cactus/Button/Door/Carpet/Candle/Coral/Banner/Farm/Path/SugarCane/Cocoa/Chorus/Scaffolding/Fire) match.
- BUG fixed: rule 3 SnowBlock.canPlaceAt uses `getCollisionShape` (isFaceFullSquare); engine used the support shape, which is empty for leaves, so snow was refused on leaves. Fix in 02k_survive.js case 3; `snowleaves13663check` (2 breaks... 1 break caught).
- Slice 2 (same issue): rules 13-19, 24, 26-36 and every groundOk body (1-13) compared with .decomp 1.18.2: PlantBlock/CropBlock (light >=8 or sky), MushroomPlantBlock (tag, or light<13 and isOpaqueFullCube), DoublePlant/SmallDripleaf (upper needs lower half; fluid isEqualAndStill in own cell), Grindstone (true), SoulFire (tag), RedstoneWire (sideSolidFullSquare or hopper), Bamboo (tag), HangingRoots, SporeBlossom (small square above, not water), BigDripleaf/Stem, PointedDripstone.canPlaceAtWithDirection, Bell (3 attachments), PistonHead.isAttached/moving_piston, Lantern (sideCoversSmallSquare), AbstractPlantPart (behind cell, canAttachTo kelp/magma), Vine/MultifaceGrowth (collision-shape isFaceFullSquare, vine-over-vine fallback, vine UP special case), Fungus/Roots/WitherRose/Azalea/Lily/Seagrass/SeaPickle/DeadBush grounds: all match, no further bug.
- 02k_survive.js fully compared; only the snow/leaves bug was found.
## 02l_advancements.js 611-1220 (#13665, R5)
- Compared with .decomp 1.18.2: TravelCriterion (ride_entity_in_lava, fall_from_height), SlideDownBlock, ItemDurabilityChanged (durability = max - new, delta = old - new), ChangedDimension, Levitation, EffectsChanged + EntityEffectPredicate, TargetHit, AdvancementRewards.apply (xp, loot, recipes, function order), AdvancementProgress (init/isDone/obtain/reset/percentage/fraction/obtained lists/earliest date): all match.
- Benign: criteria held in an insertion-ordered Map, vanilla HashMap order; affects only the display order of unobtained/obtained lists.
- No bug found.
## #13664 AUDIT-B1-R4 — 02l_advancements.js 1-610 vs .decomp
- AdvancementProgress (init/isDone/obtain/reset/percentage/fraction/compare/Serializer), AdvancementRewards.apply order, DamageSourcePredicate.test, EntityPredicate.test order: match.
- BUG fixed: `stepping_on` used floor(y-0.2) at the entity's block; vanilla `Entity.getLandingPos` is floor(y-0.2F) and returns the block below when the landing block is air above a fence/wall/fence gate. Check `advlanding13664check` (4 breaks caught).
- Benign: criteria listings use insertion order, vanilla HashMap order (no observable output besides saved JSON key order).
- Lines 540-610 (EntityPredicate.test tail: effects, nbt, flags, equipment, lightning_bolt, vehicle, passenger, targeted_entity, team, catType; DamageSourcePredicate; P.extended) compared with .decomp EntityPredicate.test: match (all tests are pure conjunctions, so order is unobservable; team null/mismatch -> false, catType requires CatEntity texture). Unit 1-610 complete.
## B1-R6 (#13666): 02n_nbt.js StringNbtReader / NbtIo / NbtHelper
- StringNbtReader: match (parsePrimitive order and fall-to-string equivalent to the NumberFormatException catch; compound/list/array/comma/expect flow identical).
- NbtIo read/write/scan structure and size-tracker costs: match.
- BUG fixed: strings were written/read as standard UTF-8; vanilla DataOutput.writeUTF/readUTF is modified UTF-8 (NUL = C0 80, astral chars as two 3-byte units, 65535-byte cap). Check: nbtmutf8check.
- NbtHelper: not re-compared in this slice (only the text-form helper is ported; see NbtTextFormatter). left: NbtHelper per-method pass.
## .decomp comparison (#13667): src/02h_recipes.js + src/02q_recipeclasses.js
- RecipeManager (setRecipes/get/listAllOfType/getFirstMatch/values/keys), ShapedRecipe.matches/matchesPattern (mirror index, outside-box empty), ShapelessRecipe (bipartite = RecipeMatcher), Smithing, specials fits/isIgnoredInRecipeBook/getOutput: match.
- Benign: `getAllMatches` sorts by item name not translation key (only used for all-block stonecutting outputs, same prefix); `getRemainingStacks` not ported (no caller).
- BUG fixed: `repairitem` refused tagged (enchanted) items and dropped curses; vanilla has no tag test and keeps binding/vanishing curses at max level. Check: repairrecipe13667check (3 breaks caught).
- BUG fixed: `tippedarrow` cloned the whole potion tag (name, lore, enchants, colour); vanilla copies only Potion + CustomPotionEffects. Check: tippedarrow13667check.
- suspiciousstew matches/assemble: match.
- BUG fixed: `bookcloning` did not keep the written book in the grid (BookCloningRecipe.getRemainder: copy, count 1); `craftingTaken` (14g_menu.js) now keeps it. Check: bookclone13667check (3 breaks caught).
- bookcloning matches/assemble, mapcloning: match (count/generation guards are stricter-but-equivalent: vanilla matches gen>=2 then returns EMPTY output).
- Ruled deviation: `mapextending` returns scale+1 directly; vanilla sets `map_scale_direction`=1 and zooms in FilledMapItem.onCraft (no map-state model here; cartography uses the vanilla tag form).
- BUG fixed: `armordye` float blend and `firework_star_fade` empty-compound (armordye13667check, 2 breaks caught); firework_star/rocket compared.
- bannerduplicate (matches/assemble/remainder via craftingTaken), shielddecoration (matches/assemble, Base int), shulkerboxcoloring (matches/assemble keeps NBT): match. left: none for these two files.

## #13668 — 02c_states.js lines 1-780 vs .decomp (Blocks.java luminance, AbstractBlock.getOpacity)
All MATCH, no bug: `fillEmission` rules vs Blocks lambdas (createLightLevelFromLitBlockState 13/9/7/15/10, CandleBlock 3*candles if lit, candle_cake 3, SeaPickle waterlogged ? 3+3*pickles : 0, RespawnAnchor floor(charges/4*15), LightBlock level, CaveVines berries 14, GlowLichen any-direction 7); `fillLightOpacity` vs AbstractBlock.getOpacity (opaque full cube 15, else translucent(!fullcube && no fluid) 0 : 1; double slab, snow layers 8); fillFluids/fillWaterlogged (FlowableFluid level>=8 falling, amount 8-level). Remaining lines are render-only (translucent/selfcull lists, classifyPart), out of scope.

## #13669 — 02c_states.js 781-1552 vs .decomp
All MATCH, no bug: fillLuminance rules (CaveVines berries, GlowLichen hasAnyDirection, SeaPickle isDry, RespawnAnchor floor(c/4*15), CandleBlock 3*candles when lit); canBeReplacedBy (SlabBlock.canReplace incl. hit-half rule, snow/pickle/egg/candle/vine); modelOffset (AbstractBlock getModelOffset: hash bits 0/4/8, clamp, vertical multiplier; 32-bit imul is exact for bits 16-27). left: shape/face-covers tables (faceCovers, faceSturdy) not line-compared.

## #13671 AUDIT-B1-R11 — 02q_registry.js vs .decomp util/registry (DefaultedRegistry, SimpleRegistry)
- BUG fixed: DefaultedRegistry.get(RegistryKey) fell back to the default entry; vanilla overrides only get(Identifier)/get(int), so get(key) is null and getOrThrow(key) throws. Check: registry11766check.
- Match: SimpleRegistry set/replace/getRawId/getId/size/iteration, DefaultedRegistry getRawId/getId/getRandom/getDefaultId.
- 02b_registry.js is the generated-asset decoder (no vanilla class counterpart); out of scope.
- left: Codec classes (RegistryEntryListCodec, RegistryCodecs) line-by-line.
## #13670 AUDIT-B1-R10 — 02f_tags.js + 02t_tagclasses.js (+ tools/taglib.mjs, tools/pack-tags.mjs) vs .decomp net/minecraft/tag
Where the loading rules live: 02f_tags.js does NOT load tags, it decodes `tags.bin`, which `tools/pack-tags.mjs` + `tools/taglib.mjs` built from the jar at build time. So `TagGroupLoader`/`Tag.Builder` resolution is compared against taglib.mjs (the real path) and against 02t_tagclasses.js (the vanilla-shaped port).
**taglib.mjs `makeTagResolver`/`readRawTags` vs `TagGroupLoader.loadTags/buildGroup` + `Tag.Builder.read/build`** (per rule):
- `#ref` resolution: vanilla `TagEntry.resolve` adds the referenced tag's values; taglib expands recursively. MATCH (jar has 0 missing refs, asserted).
- Missing required reference: vanilla logs and DROPS that tag; taglib throws. DEVIATION, ruled benign (build-time, jar has none; `tagloader13670check` jar section fails if one appears).
- Cycle: vanilla does NOT throw — `method_32844` refuses the edge that closes a cycle, so both tags later fail with a missing reference and are dropped (the old pack-tags/taglib comments said "vanilla throws": wrong, comment only). taglib throws. DEVIATION, benign (jar has none; the packer proves its detector at build time).
- `replace:true`: vanilla clears earlier entries (across packs); taglib ignores it. BENIGN: one pack, and no jar tag has `replace` (asserted).
- `required:false` entries: vanilla drops absent ids silently; taglib treats the id as present. BENIGN: no jar tag has one (asserted); runtime `buildBlockBits` still counts any block id the registry lacks (`T.unresolved`, tagcheck §2).
- Namespaces: taglib strips `minecraft:`; all jar ids are `minecraft:` (asserted).
- Member order/duplicates: vanilla keeps first-seen order in an ImmutableSet; taglib sorts. BENIGN: every runtime question is membership (bitset / name Set); nothing indexes or iterates a tag for a random pick; no jar tag lists an id twice (asserted).
**02f_tags.js** (`key`, `init`, `buildBlockBits`, `names`, `members`, `blocks`, `items`, `blockTag`, `blockInCol`, `blockIn`, `stateIn`, `stateInCol`, `itemIn`): MATCH `BlockState.isIn(TagKey)` = `getBlock().getRegistryEntry().isIn` (AbstractBlock.java:682): `stateIn` goes through `States.block`. `key` strips `#` and `minecraft:`, so a foreign namespace finds nothing, as in vanilla with no datapack. tagcheck covers blob vs jar vs bitset (176 assertions, 5 breaks caught). No bug.
**02t_tagclasses.js** (TagKey, Tag, Entry kinds, Builder add/build/read/toJson/forEach*, TagGroupLoader loadTags/buildGroup (method_32836/32839/32844), TagPacketSerializer, BiomeTags/EntityTypeTags/GameEventTags): re-compared line by line this run. #12910 had fixed `toJson replace:false`. NEW this run, bugs in `Builder.read`/ids:
- BUG fixed: `JsonHelper.asString` is Gson `getAsString`, so a JSON number/boolean entry (`5`) is the id `minecraft:5`; the port threw. `JsonHelper.asBoolean` is `getAsBoolean` (non-boolean primitive = `Boolean.parseBoolean(text)`), so `"required":"false"` is optional and `"replace":"true"` replaces; the port used `=== false` / `=== true`. Null/array/object for these throw, as before. (`tagclasses12910check` had asserted the opposite for `5`; corrected.)
- BUG fixed: `new Identifier(String)` was `ident()` = prefix `minecraft:` only. Vanilla splits on the first `:`, `:x` is `minecraft:x`, and any char outside `[a-z0-9_.-]` (namespace) / `[a-z0-9/._-]` (path) throws InvalidIdentifierException, aborting the whole `read` before any entry is added. `ident` now does the same; the old serializer test used an `é` id vanilla could never hold.
- Check: `tools/tagloader13670check.mjs` (stage `tagloader13670check`, 13 breaks caught: 7 on the code, 6 on the jar data). Reverting the 02t change makes it crash/fail.
- Not ported / benign: `Tag.Builder.streamEntries`, `canAdd`, `TrackedEntry.toString` source text; `TagGroupLoader.loadTags` resource enumeration (the port takes the file list); HashMap iteration order of builders (affects only log order).
left: none for these two files.
- NbtHelper.matches: BUG fixed in the three JS ports (Commands.nbtSubset, /clear tagSubset, Advancements nbtSub): an empty standard list matched any list; vanilla requires an empty subject list. Check `nbtmatches13666check` (1 breaks caught). toUuid/fromUuid/toBlockState/fromBlockState/toFormattedString: not re-compared (callers port inline). toBlockState/fromBlockState (Mc.stateFromNbt/stateToNbt, 07zzr_minecart.js): match (missing Name or unknown block gives air, unknown property or value is skipped, all properties written). left: profile helpers (no JS port).
