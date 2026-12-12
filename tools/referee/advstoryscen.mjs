// advstoryscen.mjs - #13578: the story/nether/end advancement SAMPLE the real 1.18.2 server and the engine both run.
// Shared by runadvstory.mjs (real server + a growbot player, events by /give and /execute ... run tp) and advstoryrefcheck.mjs (engine).
// Each scenario starts from `advancement revoke bot everything` + `clear bot`; `events` run in order; then every id in PROBES is
// read back with `execute if entity bot[advancements={id=true}]`. The golden is the set of probes the SERVER reports granted.
// Probes include AND-requirement (nether/netherite_armor needs all four pieces in one criterion list), OR-requirement
// (story/obtain_armor: any iron piece; story/shiny_gear: any diamond piece) and near-miss controls (a stick grants nothing).
export const PROBES = [
  'story/root', 'story/mine_stone', 'story/upgrade_tools', 'story/smelt_iron', 'story/obtain_armor', 'story/lava_bucket',
  'story/iron_tools', 'story/mine_diamond', 'story/shiny_gear', 'story/enter_the_nether', 'story/enter_the_end',
  'nether/root', 'nether/obtain_crying_obsidian', 'nether/obtain_ancient_debris', 'nether/obtain_blaze_rod',
  'nether/netherite_armor', 'nether/get_wither_skull',
  'end/root', 'end/elytra', 'end/dragon_egg', 'end/dragon_breath',
];
const give = (...items) => items.map((i) => ({ give: i }));
export const SCENARIOS = [
  { id: 'give_stick_nothing', events: give('stick') },
  { id: 'give_crafting_table', events: give('crafting_table') },
  { id: 'give_cobblestone_no_root', events: give('cobblestone') },
  { id: 'give_table_then_cobblestone', events: give('crafting_table', 'cobblestone') },
  { id: 'give_stone_pickaxe', events: give('stone_pickaxe') },
  { id: 'give_iron_ingot', events: give('iron_ingot') },
  { id: 'give_iron_pickaxe', events: give('iron_pickaxe') },
  { id: 'give_lava_bucket', events: give('lava_bucket') },
  { id: 'give_diamond', events: give('diamond') },
  { id: 'give_iron_chestplate_or', events: give('iron_chestplate') },
  { id: 'give_iron_boots_or', events: give('iron_boots') },
  { id: 'give_diamond_leggings_or', events: give('diamond_leggings') },
  { id: 'give_crying_obsidian', events: give('crying_obsidian') },
  { id: 'give_ancient_debris', events: give('ancient_debris') },
  { id: 'give_blaze_rod', events: give('blaze_rod') },
  { id: 'give_wither_skull', events: give('wither_skeleton_skull') },
  { id: 'netherite_one_piece_and', events: give('netherite_helmet') },
  { id: 'netherite_full_set_and', events: give('netherite_helmet', 'netherite_chestplate', 'netherite_leggings', 'netherite_boots') },
  { id: 'give_elytra', events: give('elytra') },
  { id: 'give_dragon_egg', events: give('dragon_egg') },
  { id: 'give_dragon_breath', events: give('dragon_breath') },
  { id: 'dimension_nether', events: [{ dim: 'the_nether' }] },
  { id: 'dimension_end', events: [{ dim: 'the_end' }] },
];
