# 14028 — classmap `missing` triage

Cited at the real implementation (comments in src, #14028): ExperienceCommand, GameRuleCommand, SummonCommand, TellRawCommand,
TitleCommand, DefaultGameModeCommand, MeCommand, SayCommand, LocateBiomeCommand (15g_commands), DataCommand*/Block/EntityDataObject,
FloatRangeArgument, CommandException/Source, RecipeBookGhostSlots (15n), PowderSnowBucketItem, Bed/Tall/WallStanding/Aliased/LilyPad
block items, FluidModificationItem, SpectralArrow/ItemFrame items, jigsaw pool elements and structure processors (04t), loot number
providers (07e), ScoreboardState/SaveProperties (16b), player/crafting/3x3 screen handlers (14g). `tools/classmap.mjs` now links
3-letter names too (Arm, Tag, Box, Npc were false-missing: the identifier regex needed 4+ chars).

Ruled OUT (no vanilla behaviour to add in a single-player one-file build):
- BundleItem / BundleTooltipData: 1.18.2 registers the bundle behind the experimental flag with no creative group, so it is not
  obtainable in play (AUDIT-B-12 DEVIATION, ruled benign). Absent on purpose; revisit only if experimental items are enabled.
- Client plumbing: ClientBrandRetriever, ClientGameSession, MinecraftClientGame, RunArgs, WindowEventHandler, WindowSettings.
- Network/command-serialisation: Integer/Long/StringArgumentSerializer (no packets), TagManagerLoader (tags are packed at build).
- Debug/test commands: ChaseCommand (multiplayer), ResetChunksCommand, TestCommand (gametest).
- Java annotations and JSON plumbing: util/annotation/*, JsonSerializableType, JsonSerializing.
- Interfaces folded into one JS world object (NS.World/Section): BlockRenderView, ChunkRegion, ChunkSectionCache, EmptyBlockView,
  HeightLimitView, ModifiableWorld, ModifiableTestableWorld, TestableWorld, RegistryWorldView, StructureHolder, FeatureUpdater.
- Registry-state items/fluids with no behaviour of their own here: AirBlockItem, PickaxeItem (mining table), EmptyFluid (state 0 / fluid
  tables), BlockSoundGroup (sound tables in 02j), ParticleFactory / ParticleTextureData / BlockColorProvider / ItemColorProvider
  (tables in 07zx_particle, 06b_tintmap), AggressiveBeeSoundInstance (bee loop law, 07zo_bee), SaveVersion (SaveVersionInfo, 02q_worldstate),
  AdvancementObtainedStatus (tab icon state, 15m_advscreen).
