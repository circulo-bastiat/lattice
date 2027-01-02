// 07pq_mapblockcolor.js — #13616: block -> MapColor id for all 898 1.18.2 blocks (Blocks.java Settings/Material defaults,
// DATA parsed from .decomp by tools/blockmapcolor.mjs; tools/blockmapcolor13616check.mjs fails if this table drifts).
// Plus MapState.updateColors' brightness rule (MapState/FilledMapItem: water depth and height difference).
// Beds: this is the FOOT colour; the head part is WHITE_GRAY in vanilla (state dependent), not modelled here.
(function (NS) {
  'use strict';
  var MC = NS.MapContent;
  var T = {};
  (
    'air:0,stone:11,granite:10,polished_granite:10,diorite:14,polished_diorite:14,andesite:11,polished_andesite:11,grass_block:1,dirt:10,coarse_dirt:10,' +
    'podzol:34,cobblestone:11,oak_planks:13,spruce_planks:34,birch_planks:2,jungle_planks:10,acacia_planks:15,dark_oak_planks:26,oak_sapling:7,' +
    'spruce_sapling:7,birch_sapling:7,jungle_sapling:7,acacia_sapling:7,dark_oak_sapling:7,bedrock:11,water:12,lava:4,sand:2,red_sand:15,gravel:11,' +
    'gold_ore:11,deepslate_gold_ore:59,iron_ore:11,deepslate_iron_ore:59,coal_ore:11,deepslate_coal_ore:59,nether_gold_ore:35,oak_log:13,spruce_log:34,' +
    'birch_log:2,jungle_log:10,acacia_log:15,dark_oak_log:26,stripped_spruce_log:34,stripped_birch_log:2,stripped_jungle_log:10,stripped_acacia_log:15,' +
    'stripped_dark_oak_log:26,stripped_oak_log:13,oak_wood:13,spruce_wood:34,birch_wood:2,jungle_wood:10,acacia_wood:21,dark_oak_wood:26,' +
    'stripped_oak_wood:13,stripped_spruce_wood:34,stripped_birch_wood:2,stripped_jungle_wood:10,stripped_acacia_wood:15,stripped_dark_oak_wood:26,' +
    'oak_leaves:7,spruce_leaves:7,birch_leaves:7,jungle_leaves:7,acacia_leaves:7,dark_oak_leaves:7,azalea_leaves:7,flowering_azalea_leaves:7,sponge:18,' +
    'wet_sponge:18,glass:0,lapis_ore:11,deepslate_lapis_ore:59,lapis_block:32,dispenser:11,sandstone:2,chiseled_sandstone:2,cut_sandstone:2,note_block:13,' +
    'white_bed:8,orange_bed:15,magenta_bed:16,light_blue_bed:17,yellow_bed:18,lime_bed:19,pink_bed:20,gray_bed:21,light_gray_bed:22,cyan_bed:23,' +
    'purple_bed:24,blue_bed:25,brown_bed:26,green_bed:27,red_bed:28,black_bed:29,powered_rail:0,detector_rail:0,sticky_piston:11,cobweb:3,grass:7,fern:7,' +
    'dead_bush:13,seagrass:12,tall_seagrass:12,piston:11,piston_head:11,white_wool:8,orange_wool:15,magenta_wool:16,light_blue_wool:17,yellow_wool:18,' +
    'lime_wool:19,pink_wool:20,gray_wool:21,light_gray_wool:22,cyan_wool:23,purple_wool:24,blue_wool:25,brown_wool:26,green_wool:27,red_wool:28,' +
    'black_wool:29,moving_piston:11,dandelion:7,poppy:7,blue_orchid:7,allium:7,azure_bluet:7,red_tulip:7,orange_tulip:7,white_tulip:7,pink_tulip:7,' +
    'oxeye_daisy:7,cornflower:7,wither_rose:7,lily_of_the_valley:7,brown_mushroom:26,red_mushroom:28,gold_block:30,iron_block:6,bricks:28,tnt:4,' +
    'bookshelf:13,mossy_cobblestone:11,obsidian:29,torch:0,wall_torch:0,fire:4,soul_fire:17,spawner:11,oak_stairs:13,chest:13,redstone_wire:0,' +
    'diamond_ore:11,deepslate_diamond_ore:59,diamond_block:31,crafting_table:13,wheat:7,farmland:10,furnace:11,oak_sign:13,spruce_sign:34,birch_sign:2,' +
    'acacia_sign:15,jungle_sign:10,dark_oak_sign:26,oak_door:13,ladder:0,rail:0,cobblestone_stairs:11,oak_wall_sign:13,spruce_wall_sign:34,' +
    'birch_wall_sign:2,acacia_wall_sign:15,jungle_wall_sign:10,dark_oak_wall_sign:26,lever:0,stone_pressure_plate:11,iron_door:6,oak_pressure_plate:13,' +
    'spruce_pressure_plate:34,birch_pressure_plate:2,jungle_pressure_plate:10,acacia_pressure_plate:15,dark_oak_pressure_plate:26,redstone_ore:11,' +
    'deepslate_redstone_ore:59,redstone_torch:0,redstone_wall_torch:0,stone_button:0,snow:8,ice:5,snow_block:8,cactus:7,clay:9,sugar_cane:7,jukebox:10,' +
    'oak_fence:13,pumpkin:15,netherrack:35,soul_sand:26,soul_soil:26,basalt:29,polished_basalt:29,soul_torch:0,soul_wall_torch:0,glowstone:2,' +
    'nether_portal:0,carved_pumpkin:15,jack_o_lantern:15,cake:0,repeater:0,white_stained_glass:8,orange_stained_glass:15,magenta_stained_glass:16,' +
    'light_blue_stained_glass:17,yellow_stained_glass:18,lime_stained_glass:19,pink_stained_glass:20,gray_stained_glass:21,light_gray_stained_glass:22,' +
    'cyan_stained_glass:23,purple_stained_glass:24,blue_stained_glass:25,brown_stained_glass:26,green_stained_glass:27,red_stained_glass:28,' +
    'black_stained_glass:29,oak_trapdoor:13,spruce_trapdoor:34,birch_trapdoor:2,jungle_trapdoor:10,acacia_trapdoor:15,dark_oak_trapdoor:26,stone_bricks:11,' +
    'mossy_stone_bricks:11,cracked_stone_bricks:11,chiseled_stone_bricks:11,infested_stone:9,infested_cobblestone:9,infested_stone_bricks:9,' +
    'infested_mossy_stone_bricks:9,infested_cracked_stone_bricks:9,infested_chiseled_stone_bricks:9,brown_mushroom_block:10,red_mushroom_block:28,' +
    'mushroom_stem:3,iron_bars:0,chain:0,glass_pane:0,melon:19,attached_pumpkin_stem:7,attached_melon_stem:7,pumpkin_stem:7,melon_stem:7,vine:7,' +
    'glow_lichen:61,oak_fence_gate:13,brick_stairs:28,stone_brick_stairs:11,mycelium:24,lily_pad:7,nether_bricks:35,nether_brick_fence:35,' +
    'nether_brick_stairs:35,nether_wart:28,enchanting_table:28,brewing_stand:6,cauldron:11,water_cauldron:11,lava_cauldron:11,powder_snow_cauldron:11,' +
    'end_portal:29,end_portal_frame:27,end_stone:2,dragon_egg:29,redstone_lamp:0,cocoa:7,sandstone_stairs:2,emerald_ore:11,deepslate_emerald_ore:59,' +
    'ender_chest:11,tripwire_hook:0,tripwire:0,emerald_block:33,spruce_stairs:34,birch_stairs:2,jungle_stairs:10,command_block:26,beacon:31,' +
    'cobblestone_wall:11,mossy_cobblestone_wall:11,flower_pot:0,potted_oak_sapling:0,potted_spruce_sapling:0,potted_birch_sapling:0,' +
    'potted_jungle_sapling:0,potted_acacia_sapling:0,potted_dark_oak_sapling:0,potted_fern:0,potted_dandelion:0,potted_poppy:0,potted_blue_orchid:0,' +
    'potted_allium:0,potted_azure_bluet:0,potted_red_tulip:0,potted_orange_tulip:0,potted_white_tulip:0,potted_pink_tulip:0,potted_oxeye_daisy:0,' +
    'potted_cornflower:0,potted_lily_of_the_valley:0,potted_wither_rose:0,potted_red_mushroom:0,potted_brown_mushroom:0,potted_dead_bush:0,potted_cactus:0,' +
    'carrots:7,potatoes:7,oak_button:0,spruce_button:0,birch_button:0,jungle_button:0,acacia_button:0,dark_oak_button:0,skeleton_skull:0,' +
    'skeleton_wall_skull:0,wither_skeleton_skull:0,wither_skeleton_wall_skull:0,zombie_head:0,zombie_wall_head:0,player_head:0,player_wall_head:0,' +
    'creeper_head:0,creeper_wall_head:0,dragon_head:0,dragon_wall_head:0,anvil:6,chipped_anvil:6,damaged_anvil:6,trapped_chest:13,' +
    'light_weighted_pressure_plate:30,heavy_weighted_pressure_plate:6,comparator:0,daylight_detector:13,redstone_block:4,nether_quartz_ore:35,hopper:11,' +
    'quartz_block:14,chiseled_quartz_block:14,quartz_pillar:14,quartz_stairs:14,activator_rail:0,dropper:11,white_terracotta:36,orange_terracotta:37,' +
    'magenta_terracotta:38,light_blue_terracotta:39,yellow_terracotta:40,lime_terracotta:41,pink_terracotta:42,gray_terracotta:43,light_gray_terracotta:44,' +
    'cyan_terracotta:45,purple_terracotta:46,blue_terracotta:47,brown_terracotta:48,green_terracotta:49,red_terracotta:50,black_terracotta:51,' +
    'white_stained_glass_pane:0,orange_stained_glass_pane:0,magenta_stained_glass_pane:0,light_blue_stained_glass_pane:0,yellow_stained_glass_pane:0,' +
    'lime_stained_glass_pane:0,pink_stained_glass_pane:0,gray_stained_glass_pane:0,light_gray_stained_glass_pane:0,cyan_stained_glass_pane:0,' +
    'purple_stained_glass_pane:0,blue_stained_glass_pane:0,brown_stained_glass_pane:0,green_stained_glass_pane:0,red_stained_glass_pane:0,' +
    'black_stained_glass_pane:0,acacia_stairs:15,dark_oak_stairs:26,slime_block:1,barrier:0,light:0,iron_trapdoor:6,prismarine:23,prismarine_bricks:31,' +
    'dark_prismarine:31,prismarine_stairs:23,prismarine_brick_stairs:31,dark_prismarine_stairs:31,prismarine_slab:23,prismarine_brick_slab:31,' +
    'dark_prismarine_slab:31,sea_lantern:14,hay_block:18,white_carpet:8,orange_carpet:15,magenta_carpet:16,light_blue_carpet:17,yellow_carpet:18,' +
    'lime_carpet:19,pink_carpet:20,gray_carpet:21,light_gray_carpet:22,cyan_carpet:23,purple_carpet:24,blue_carpet:25,brown_carpet:26,green_carpet:27,' +
    'red_carpet:28,black_carpet:29,terracotta:15,coal_block:29,packed_ice:5,sunflower:7,lilac:7,rose_bush:7,peony:7,tall_grass:7,large_fern:7,' +
    'white_banner:13,orange_banner:13,magenta_banner:13,light_blue_banner:13,yellow_banner:13,lime_banner:13,pink_banner:13,gray_banner:13,' +
    'light_gray_banner:13,cyan_banner:13,purple_banner:13,blue_banner:13,brown_banner:13,green_banner:13,red_banner:13,black_banner:13,' +
    'white_wall_banner:13,orange_wall_banner:13,magenta_wall_banner:13,light_blue_wall_banner:13,yellow_wall_banner:13,lime_wall_banner:13,' +
    'pink_wall_banner:13,gray_wall_banner:13,light_gray_wall_banner:13,cyan_wall_banner:13,purple_wall_banner:13,blue_wall_banner:13,brown_wall_banner:13,' +
    'green_wall_banner:13,red_wall_banner:13,black_wall_banner:13,red_sandstone:15,chiseled_red_sandstone:15,cut_red_sandstone:15,red_sandstone_stairs:15,' +
    'oak_slab:13,spruce_slab:34,birch_slab:2,jungle_slab:10,acacia_slab:15,dark_oak_slab:26,stone_slab:11,smooth_stone_slab:11,sandstone_slab:2,' +
    'cut_sandstone_slab:2,petrified_oak_slab:13,cobblestone_slab:11,brick_slab:28,stone_brick_slab:11,nether_brick_slab:35,quartz_slab:14,' +
    'red_sandstone_slab:15,cut_red_sandstone_slab:15,purpur_slab:16,smooth_stone:11,smooth_sandstone:2,smooth_quartz:14,smooth_red_sandstone:15,' +
    'spruce_fence_gate:34,birch_fence_gate:2,jungle_fence_gate:10,acacia_fence_gate:15,dark_oak_fence_gate:26,spruce_fence:34,birch_fence:2,' +
    'jungle_fence:10,acacia_fence:15,dark_oak_fence:26,spruce_door:34,birch_door:2,jungle_door:10,acacia_door:15,dark_oak_door:26,end_rod:0,' +
    'chorus_plant:24,chorus_flower:24,purpur_block:16,purpur_pillar:16,purpur_stairs:16,end_stone_bricks:2,beetroots:7,dirt_path:10,end_gateway:29,' +
    'repeating_command_block:24,chain_command_block:27,frosted_ice:5,magma_block:35,nether_wart_block:28,red_nether_bricks:35,bone_block:2,' +
    'structure_void:0,observer:11,shulker_box:24,white_shulker_box:8,orange_shulker_box:15,magenta_shulker_box:16,light_blue_shulker_box:17,' +
    'yellow_shulker_box:18,lime_shulker_box:19,pink_shulker_box:20,gray_shulker_box:21,light_gray_shulker_box:22,cyan_shulker_box:23,purple_shulker_box:46,' +
    'blue_shulker_box:25,brown_shulker_box:26,green_shulker_box:27,red_shulker_box:28,black_shulker_box:29,white_glazed_terracotta:8,' +
    'orange_glazed_terracotta:15,magenta_glazed_terracotta:16,light_blue_glazed_terracotta:17,yellow_glazed_terracotta:18,lime_glazed_terracotta:19,' +
    'pink_glazed_terracotta:20,gray_glazed_terracotta:21,light_gray_glazed_terracotta:22,cyan_glazed_terracotta:23,purple_glazed_terracotta:24,' +
    'blue_glazed_terracotta:25,brown_glazed_terracotta:26,green_glazed_terracotta:27,red_glazed_terracotta:28,black_glazed_terracotta:29,white_concrete:8,' +
    'orange_concrete:15,magenta_concrete:16,light_blue_concrete:17,yellow_concrete:18,lime_concrete:19,pink_concrete:20,gray_concrete:21,' +
    'light_gray_concrete:22,cyan_concrete:23,purple_concrete:24,blue_concrete:25,brown_concrete:26,green_concrete:27,red_concrete:28,black_concrete:29,' +
    'white_concrete_powder:8,orange_concrete_powder:15,magenta_concrete_powder:16,light_blue_concrete_powder:17,yellow_concrete_powder:18,' +
    'lime_concrete_powder:19,pink_concrete_powder:20,gray_concrete_powder:21,light_gray_concrete_powder:22,cyan_concrete_powder:23,' +
    'purple_concrete_powder:24,blue_concrete_powder:25,brown_concrete_powder:26,green_concrete_powder:27,red_concrete_powder:28,black_concrete_powder:29,' +
    'kelp:12,kelp_plant:12,dried_kelp_block:27,turtle_egg:2,dead_tube_coral_block:21,dead_brain_coral_block:21,dead_bubble_coral_block:21,' +
    'dead_fire_coral_block:21,dead_horn_coral_block:21,tube_coral_block:25,brain_coral_block:20,bubble_coral_block:24,fire_coral_block:28,' +
    'horn_coral_block:18,dead_tube_coral:21,dead_brain_coral:21,dead_bubble_coral:21,dead_fire_coral:21,dead_horn_coral:21,tube_coral:25,brain_coral:20,' +
    'bubble_coral:24,fire_coral:28,horn_coral:18,dead_tube_coral_fan:21,dead_brain_coral_fan:21,dead_bubble_coral_fan:21,dead_fire_coral_fan:21,' +
    'dead_horn_coral_fan:21,tube_coral_fan:25,brain_coral_fan:20,bubble_coral_fan:24,fire_coral_fan:28,horn_coral_fan:18,dead_tube_coral_wall_fan:21,' +
    'dead_brain_coral_wall_fan:21,dead_bubble_coral_wall_fan:21,dead_fire_coral_wall_fan:21,dead_horn_coral_wall_fan:21,tube_coral_wall_fan:25,' +
    'brain_coral_wall_fan:20,bubble_coral_wall_fan:24,fire_coral_wall_fan:28,horn_coral_wall_fan:18,sea_pickle:27,blue_ice:5,conduit:31,bamboo_sapling:13,' +
    'bamboo:7,potted_bamboo:0,void_air:0,cave_air:0,bubble_column:12,polished_granite_stairs:10,smooth_red_sandstone_stairs:15,mossy_stone_brick_stairs:11,' +
    'polished_diorite_stairs:14,mossy_cobblestone_stairs:11,end_stone_brick_stairs:2,stone_stairs:11,smooth_sandstone_stairs:2,smooth_quartz_stairs:14,' +
    'granite_stairs:10,andesite_stairs:11,red_nether_brick_stairs:35,polished_andesite_stairs:11,diorite_stairs:14,polished_granite_slab:10,' +
    'smooth_red_sandstone_slab:15,mossy_stone_brick_slab:11,polished_diorite_slab:14,mossy_cobblestone_slab:11,end_stone_brick_slab:2,' +
    'smooth_sandstone_slab:2,smooth_quartz_slab:14,granite_slab:10,andesite_slab:11,red_nether_brick_slab:35,polished_andesite_slab:11,diorite_slab:14,' +
    'brick_wall:28,prismarine_wall:23,red_sandstone_wall:15,mossy_stone_brick_wall:11,granite_wall:10,stone_brick_wall:11,nether_brick_wall:35,' +
    'andesite_wall:11,red_nether_brick_wall:35,sandstone_wall:2,end_stone_brick_wall:2,diorite_wall:14,scaffolding:2,loom:13,barrel:13,smoker:11,' +
    'blast_furnace:11,cartography_table:13,fletching_table:13,grindstone:6,lectern:13,smithing_table:13,stonecutter:11,bell:30,lantern:6,soul_lantern:6,' +
    'campfire:34,soul_campfire:34,sweet_berry_bush:7,warped_stem:56,stripped_warped_stem:56,warped_hyphae:57,stripped_warped_hyphae:57,warped_nylium:55,' +
    'warped_fungus:23,warped_wart_block:58,warped_roots:23,nether_sprouts:23,crimson_stem:53,stripped_crimson_stem:53,crimson_hyphae:54,' +
    'stripped_crimson_hyphae:54,crimson_nylium:52,crimson_fungus:35,shroomlight:28,weeping_vines:35,weeping_vines_plant:35,twisting_vines:23,' +
    'twisting_vines_plant:23,crimson_roots:35,crimson_planks:53,warped_planks:56,crimson_slab:53,warped_slab:56,crimson_pressure_plate:53,' +
    'warped_pressure_plate:56,crimson_fence:53,warped_fence:56,crimson_trapdoor:53,warped_trapdoor:56,crimson_fence_gate:53,warped_fence_gate:56,' +
    'crimson_stairs:53,warped_stairs:56,crimson_button:0,warped_button:0,crimson_door:53,warped_door:56,crimson_sign:53,warped_sign:56,' +
    'crimson_wall_sign:53,warped_wall_sign:56,structure_block:22,jigsaw:22,composter:13,target:14,bee_nest:18,beehive:13,honey_block:15,honeycomb_block:15,' +
    'netherite_block:29,ancient_debris:29,crying_obsidian:29,respawn_anchor:29,potted_crimson_fungus:0,potted_warped_fungus:0,potted_crimson_roots:0,' +
    'potted_warped_roots:0,lodestone:6,blackstone:29,blackstone_stairs:29,blackstone_wall:29,blackstone_slab:29,polished_blackstone:29,' +
    'polished_blackstone_bricks:29,cracked_polished_blackstone_bricks:29,chiseled_polished_blackstone:29,polished_blackstone_brick_slab:29,' +
    'polished_blackstone_brick_stairs:29,polished_blackstone_brick_wall:29,gilded_blackstone:29,polished_blackstone_stairs:29,polished_blackstone_slab:29,' +
    'polished_blackstone_pressure_plate:29,polished_blackstone_button:0,polished_blackstone_wall:29,chiseled_nether_bricks:35,cracked_nether_bricks:35,' +
    'quartz_bricks:14,candle:2,white_candle:3,orange_candle:15,magenta_candle:16,light_blue_candle:17,yellow_candle:18,lime_candle:19,pink_candle:20,' +
    'gray_candle:21,light_gray_candle:22,cyan_candle:23,purple_candle:24,blue_candle:25,brown_candle:26,green_candle:27,red_candle:28,black_candle:29,' +
    'candle_cake:0,white_candle_cake:0,orange_candle_cake:0,magenta_candle_cake:0,light_blue_candle_cake:0,yellow_candle_cake:0,lime_candle_cake:0,' +
    'pink_candle_cake:0,gray_candle_cake:0,light_gray_candle_cake:0,cyan_candle_cake:0,purple_candle_cake:0,blue_candle_cake:0,brown_candle_cake:0,' +
    'green_candle_cake:0,red_candle_cake:0,black_candle_cake:0,amethyst_block:24,budding_amethyst:24,amethyst_cluster:24,large_amethyst_bud:24,' +
    'medium_amethyst_bud:24,small_amethyst_bud:24,tuff:43,calcite:36,tinted_glass:21,powder_snow:8,sculk_sensor:23,oxidized_copper:55,weathered_copper:56,' +
    'exposed_copper:44,copper_block:15,copper_ore:11,deepslate_copper_ore:59,oxidized_cut_copper:55,weathered_cut_copper:56,exposed_cut_copper:44,' +
    'cut_copper:15,oxidized_cut_copper_stairs:55,weathered_cut_copper_stairs:56,exposed_cut_copper_stairs:44,cut_copper_stairs:15,' +
    'oxidized_cut_copper_slab:55,weathered_cut_copper_slab:56,exposed_cut_copper_slab:44,cut_copper_slab:15,waxed_copper_block:15,' +
    'waxed_weathered_copper:56,waxed_exposed_copper:44,waxed_oxidized_copper:55,waxed_oxidized_cut_copper:55,waxed_weathered_cut_copper:56,' +
    'waxed_exposed_cut_copper:44,waxed_cut_copper:15,waxed_oxidized_cut_copper_stairs:55,waxed_weathered_cut_copper_stairs:56,' +
    'waxed_exposed_cut_copper_stairs:44,waxed_cut_copper_stairs:15,waxed_oxidized_cut_copper_slab:55,waxed_weathered_cut_copper_slab:56,' +
    'waxed_exposed_cut_copper_slab:44,waxed_cut_copper_slab:15,lightning_rod:15,pointed_dripstone:48,dripstone_block:48,cave_vines:7,cave_vines_plant:7,' +
    'spore_blossom:7,azalea:7,flowering_azalea:7,moss_carpet:27,moss_block:27,big_dripleaf:7,big_dripleaf_stem:7,small_dripleaf:7,hanging_roots:10,' +
    'rooted_dirt:10,deepslate:59,cobbled_deepslate:59,cobbled_deepslate_stairs:59,cobbled_deepslate_slab:59,cobbled_deepslate_wall:59,' +
    'polished_deepslate:59,polished_deepslate_stairs:59,polished_deepslate_slab:59,polished_deepslate_wall:59,deepslate_tiles:59,deepslate_tile_stairs:59,' +
    'deepslate_tile_slab:59,deepslate_tile_wall:59,deepslate_bricks:59,deepslate_brick_stairs:59,deepslate_brick_slab:59,deepslate_brick_wall:59,' +
    'chiseled_deepslate:59,cracked_deepslate_bricks:59,cracked_deepslate_tiles:59,infested_deepslate:59,smooth_basalt:29,raw_iron_block:60,' +
    'raw_copper_block:15,raw_gold_block:30,potted_azalea_bush:0,potted_flowering_azalea_bush:0,'
  ).split(',').forEach(function (p) { if (p) { var i = p.lastIndexOf(':'); T[p.slice(0, i)] = +p.slice(i + 1); } });
  MC.BLOCK_COLOR = T;
  /** Block.getDefaultMapColor by registry name ('minecraft:' optional); unknown -> CLEAR (0). */
  MC.blockColor = function (name) { name = String(name).replace(/^minecraft:/, ''); return T[name] | 0; };
  /** State-dependent MapColor (real 1.18.2 server, tools/referee/lockstep/MapDump.java, #13616): logs map their bark colour when axis != y
   *  (createLogBlock: axis==Y ? top : bark); beds map WHITE_GRAY (3) for the head half. `props` = "axis=x" / "facing=north,part=head,..." or an object. */
  var LOG_SIDE = { oak_log: 34, spruce_log: 26, birch_log: 14, jungle_log: 34, acacia_log: 11 };
  MC.stateColor = function (name, props) {
    name = String(name).replace(/^minecraft:/, '');
    var p = props || {};
    if (typeof p === 'string') { var o = {}; p.split(',').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) o[kv.slice(0, i)] = kv.slice(i + 1); }); p = o; }
    if (LOG_SIDE[name] !== undefined && p.axis && p.axis !== 'y') return LOG_SIDE[name];
    if (/_bed$/.test(name) && p.part === 'head') return 3;
    return T[name] | 0;
  };
  /** FilledMapItem.updateColors brightness id for a land/other cell: diff = height - previous-row height (0..), see
   *  MapState: d = (h - hPrev)*4/(scale+4)*0.1 + ((x+z&1)-0.5)*0.4 ; >0.6 -> HIGH(2), <-0.6 -> LOW(0), else NORMAL(1). */
  MC.landBrightness = function (hDiff, scale, x, z) {
    var d = hDiff * 4 / ((1 << scale) + 4) + (((x + z) & 1) - 0.5) * 0.4;
    return d > 0.6 ? 2 : d < -0.6 ? 0 : 1;
  };
  /** Water brightness by depth: d = depth; e = d*0.1 + ((x+z&1))*0.2 ; <0.5 HIGH(2), >0.9 LOW(0), else NORMAL(1). */
  MC.waterBrightness = function (depth, x, z) {
    var e = depth * 0.1 + (((x + z) & 1)) * 0.2;
    return e < 0.5 ? 2 : e > 0.9 ? 0 : 1;
  };
  /** MapColor id that wins a cell: Multisets.copyHighestCountFirst(...) first element (highest count, ties by first insertion); empty -> CLEAR. */
  MC.dominantColor = function (ids) {
    var order = [], cnt = {}, i, best = 0, bc = 0;
    for (i = 0; i < ids.length; i++) { var k = ids[i]; if (cnt[k] === undefined) { cnt[k] = 0; order.push(k); } cnt[k]++; }
    for (i = 0; i < order.length; i++) if (cnt[order[i]] > bc) { bc = cnt[order[i]]; best = order[i]; }
    return best;
  };
  /** FilledMapItem.updateColors cell byte. ids = the scale*scale sampled MapColor ids, waterDepth = summed fluid depth / (scale*scale),
   *  h/hPrev = average heights of this and the previous cell in the column walk, px/pz = map pixel coords. */
  MC.cellByte = function (ids, waterDepth, h, hPrev, px, pz, scale) {
    var id = MC.dominantColor(ids), bri;
    if (id === 12) bri = MC.waterBrightness(waterDepth, px, pz);
    else {
      var d = (h - hPrev) * 4 / ((1 << scale) + 4) + (((px + pz) & 1) - 0.5) * 0.4;
      bri = d > 0.6 ? 2 : d < -0.6 ? 0 : 1;
    }
    return MC.mapByte(id, bri);
  };
  /** MapColor base RGB (0xRRGGBB) by id, from MapColor.java. */
  MC.PALETTE = [0,8368696,16247203,13092807,16711680,10526975,10987431,31744,16777215,10791096,9923917,7368816,4210943,9402184,16776437,14188339,11685080,6724056,15066419,8375321,15892389,5000268,10066329,5013401,8339378,3361970,6704179,6717235,10040115,1644825,16445005,6085589,4882687,55610,8476209,7340544,13742497,10441252,9787244,7367818,12223780,6780213,10505550,3746083,8874850,5725276,8014168,4996700,4993571,5001770,9321518,2430480,12398641,9715553,6035741,1474182,3837580,5647422,1356933,6579300,14200723,8365974];
  var BRI = [180, 220, 255, 135];
  /** MapColor.getRenderColorByte: id<<2 | brightness id (0 LOW,1 NORMAL,2 HIGH,3 LOWEST). */
  MC.mapByte = function (id, bri) { return ((id << 2) | (bri & 3)) & 255; };
  /** MapColor.getRenderColor(int byte) -> 0xAABBGGRR as vanilla (ABGR int); CLEAR(0) -> 0. */
  MC.renderColor = function (b) {
    b &= 255; var id = b >> 2; if (id === 0 || id >= MC.PALETTE.length) return 0;
    var c = MC.PALETTE[id], k = BRI[b & 3];
    return (0xFF000000 | (((c & 255) * k / 255 | 0) << 16) | (((c >> 8 & 255) * k / 255 | 0) << 8) | ((c >> 16 & 255) * k / 255 | 0)) >>> 0;
  };

  /** FilledMapItem.updateColors (FilledMapItem.java:88-206), overworld/nether branches. A pure port: `env` supplies the world --
   *  bottomY, hasCeiling, chunkEmpty(x,z), topFree(x,z) (Heightmap WORLD_SURFACE sampleHeightmap: first free y), colorAt(x,y,z) (MapColor id),
   *  fluidAt(x,y,z) (bool), visibleFluidColor(x,y,z) (MapColor id of the fluid block when getFluidStateIfVisible swaps it, else -1).
   *  `map` = {scale, centerX, centerZ, colors:Uint8Array(16384)}; `tracker` = {n} (PlayerUpdateTracker.field_131, incremented here);
   *  (ex, ez) = the player's position. Returns true when any pixel changed (putColor). The caller skips locked maps (inventoryTick).
   *  Not ported: removeBanner (banner markers are handled by MapMarkers). */
  MC.updateColors = function (env, map, tracker, ex, ez) {
    var sc = 1 << map.scale, cx = map.centerX, cz = map.centerZ;
    var tr = function (a, b) { return Math.trunc(a / b); };
    var px = tr(Math.floor(ex - cx), sc) + 64, pz = tr(Math.floor(ez - cz), sc) + 64;
    var r = 128 / sc; if (env.hasCeiling) r = Math.trunc(r / 2);
    tracker.n++;
    var carry = false, changed = false;
    for (var x = px - r + 1; x < px + r; x++) {
      if ((x & 15) !== (tracker.n & 15) && !carry) continue;
      carry = false;
      var prevH = 0;
      for (var z = pz - r - 1; z < pz + r; z++) {
        if (!(x >= 0 && z >= -1 && x < 128 && z < 128)) continue;
        var dx = x - px, dz = z - pz, edge = dx * dx + dz * dz > (r - 2) * (r - 2);
        var wx = (tr(cx, sc) + x - 64) * sc, wz = (tr(cz, sc) + z - 64) * sc;
        var ids = [], depth = 0, hsum = 0;
        if (!env.chunkEmpty(wx, wz)) {
          var bx = wx & ~15, bz = wz & ~15, ox = wx & 15, oz = wz & 15;
          if (env.hasCeiling) {
            var q = (wx + Math.imul(wz, 231871)) | 0;
            q = (Math.imul(Math.imul(q, q), 31287121) + Math.imul(q, 11)) | 0;
            var dirt = ((q >> 20) & 1) === 0, n = dirt ? 10 : 100;
            for (var k = 0; k < n; k++) ids.push(dirt ? 10 : 11);
            hsum = 100;
          } else {
            for (var a = 0; a < sc; a++) for (var b = 0; b < sc; b++) {
              var X = bx + a + ox, Z = bz + b + oz, y = env.topFree(X, Z) + 1, id;
              if (y <= env.bottomY + 1) id = 11;
              else {
                do { y--; id = env.colorAt(X, y, Z); } while (id === 0 && y > env.bottomY);
                if (y > env.bottomY && env.fluidAt(X, y, Z)) {
                  var g = y - 1, fl;
                  do { fl = env.fluidAt(X, g, Z); g--; depth++; } while (g > env.bottomY && fl);
                  var v = env.visibleFluidColor(X, y, Z); if (v >= 0) id = v;
                }
              }
              hsum += y / (sc * sc);
              ids.push(id);
            }
          }
          depth = Math.trunc(depth / (sc * sc));
        }
        var cid = MC.dominantColor(ids), bri;
        if (cid === 12) { var e = depth * 0.1 + ((x + z) & 1) * 0.2; bri = e < 0.5 ? 2 : e > 0.9 ? 0 : 1; }
        else { var d = (hsum - prevH) * 4 / (sc + 4) + (((x + z) & 1) - 0.5) * 0.4; bri = d > 0.6 ? 2 : d < -0.6 ? 0 : 1; }
        prevH = hsum;
        if (z >= 0 && dx * dx + dz * dz < r * r && (!edge || ((x + z) & 1) !== 0)) {
          var bt = MC.mapByte(cid, bri), idx = x + z * 128;
          if (map.colors[idx] !== bt) { map.colors[idx] = bt; carry = true; changed = true; }
        }
      }
    }
    return changed;
  };

  /** Adapter: a live `env` for MC.updateColors over the real World (#14174). Every state -> MapColor id is resolved once per
   *  state (name + axis/part via MC.stateColor) and cached; fluid cells come from States.fluidKind (water block, waterlogged, kelp...). */
  MC.worldEnv = function (W, SR, R, hasCeiling) {
    var cache = new Int16Array(SR.count).fill(-1), minY = NS.CFG ? NS.CFG.WORLD_MIN_Y : -64;
    function pv(st, pn) { var pid = R.PROP && R.PROP[pn]; if (pid === undefined) return null; var v = SR.propValue(st, pid); return v < 0 ? null : R.valueNames[v]; }
    function col(st) {
      var c = cache[st]; if (c >= 0) return c;
      var o = {}, ax = pv(st, 'axis'), pt = pv(st, 'part'); if (ax) o.axis = ax; if (pt) o.part = pt;
      return (cache[st] = MC.stateColor(R.names[SR.block[st]], o));
    }
    function fl(st) { return SR.fluidKind[st]; }
    return {
      bottomY: minY, hasCeiling: !!hasCeiling,
      chunkEmpty: function (x, z) { return W.heightAt(x, z) < minY; },
      topFree: function (x, z) { var y = W.heightAt(x, z) + 1; while (y < 320 && W.getBlock(x, y, z) !== 0) y++; return y; },
      colorAt: function (x, y, z) { var st = W.getBlock(x, y, z); return fl(st) === 1 && R.names[SR.block[st]] === 'water' ? 12 : col(st); },
      fluidAt: function (x, y, z) { return fl(W.getBlock(x, y, z)) > 0; },
      visibleFluidColor: function (x, y, z) { var k = fl(W.getBlock(x, y, z)); return k === 1 ? 12 : k === 2 ? 4 : -1; }
    };
  };
})(MCL);
