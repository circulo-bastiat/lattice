// pmeleescen.mjs — the PLAYER MELEE referee pack (infra I6, s143, 25 Sept 2026), shared by runpmelee.mjs (the real 1.18.2
// server: a growbot survival PLAYER's own Interact-Entity attack packet) and pmeleerefcheck.mjs (the engine's Combat.attack).
// What it measures: the health a NoAI target loses from ONE full-cooldown player blow — PlayerEntity.attack: the weapon's
// generic.attack_damage (hand 1), Strength/Weakness, EnchantmentHelper.getAttackDamage (Sharpness 0.5*lvl+0.5, Smite/Bane
// 2.5*lvl vs undead/arthropods), the crit x1.5 (falling, not on ground), the sweep (standing full-strength sword blow:
// 1 + Sweeping Edge ratio * damage to a neighbour), then the TARGET's armour (LivingEntity.applyArmorToDamage).
// Each target is summoned WITH NBT (no initialize: no random gear), NoAI, max health 100 so nothing dies, 2 blocks +z of the bot.
export const REPS = 3;
export const PITCH = 6;
const E = (item, ench) => ({ item, ench });
export const SCEN = [
  { id: 'zombie_hand', target: 'zombie', weapon: null },
  { id: 'zombie_wood_sword', target: 'zombie', weapon: E('wooden_sword') },
  { id: 'zombie_iron_sword', target: 'zombie', weapon: E('iron_sword') },
  { id: 'zombie_diamond_sword', target: 'zombie', weapon: E('diamond_sword') },
  { id: 'zombie_netherite_sword', target: 'zombie', weapon: E('netherite_sword') },
  { id: 'zombie_iron_axe', target: 'zombie', weapon: E('iron_axe') },
  { id: 'zombie_diamond_axe', target: 'zombie', weapon: E('diamond_axe') },
  { id: 'zombie_trident', target: 'zombie', weapon: E('trident') },
  { id: 'zombie_iron_pickaxe', target: 'zombie', weapon: E('iron_pickaxe') },
  { id: 'zombie_sharp5', target: 'zombie', weapon: E('diamond_sword', [['sharpness', 5]]) },
  { id: 'zombie_smite5', target: 'zombie', weapon: E('diamond_sword', [['smite', 5]]) },
  { id: 'pig_smite5', target: 'pig', weapon: E('diamond_sword', [['smite', 5]]) },
  { id: 'spider_bane5', target: 'spider', weapon: E('iron_sword', [['bane_of_arthropods', 5]]) },
  { id: 'zombie_bane5', target: 'zombie', weapon: E('iron_sword', [['bane_of_arthropods', 5]]) },
  { id: 'zombie_iron_armored', target: 'zombie', weapon: E('diamond_sword'), targetArmor: 'iron' },
  { id: 'zombie_strength2', target: 'zombie', weapon: E('iron_sword'), effect: ['strength', 1] },
  { id: 'zombie_weakness1', target: 'zombie', weapon: E('iron_sword'), effect: ['weakness', 0] },
  { id: 'zombie_crit_iron', target: 'zombie', weapon: E('iron_sword'), crit: true },
  { id: 'zombie_crit_sharp5', target: 'zombie', weapon: E('diamond_sword', [['sharpness', 5]]), crit: true },
  { id: 'pig_sweep_plain', target: 'pig', weapon: E('diamond_sword'), sweep: true },
  { id: 'pig_sweep_edge3', target: 'pig', weapon: E('diamond_sword', [['sweeping', 3]]), sweep: true },
  { id: 'pig_sweep_axe', target: 'pig', weapon: E('diamond_axe'), sweep: true },
];
// #13556: the per-mob rows: fist and iron sword blow on every mob whose armour / knockback resistance / hurt rules differ from the zombie's
export const MELEE_MOBS = ['iron_golem', 'ravager', 'wither_skeleton', 'skeleton', 'enderman', 'creeper', 'blaze', 'guardian', 'polar_bear', 'husk', 'cow', 'villager', 'shulker', 'turtle', 'wolf', 'phantom'];
// #13556 slice 2: the rest of the living roster (summonable, not already covered above)
// UNSTABLE on the real server (it disagreed with itself over reps: ghast fist 0/1/1, trader_llama sword 6/5/6) and armor_stand (not a health blow: judged by its own rule), so no golden row: ghast, trader_llama, armor_stand.
export const MELEE_MOBS2 = ['chicken', 'pufferfish', 'tropical_fish', 'sheep', 'squid', 'glow_squid', 'pig', 'panda', 'fox', 'cat', 'strider', 'mooshroom', 'rabbit', 'bee', 'ocelot', 'goat', 'axolotl', 'llama', 'parrot', 'bat', 'dolphin', 'elder_guardian', 'horse', 'donkey', 'mule', 'skeleton_horse', 'zombie_horse', 'zombie', 'giant', 'zombie_villager', 'drowned', 'stray', 'spider', 'cave_spider', 'silverfish', 'endermite', 'slime', 'magma_cube', 'hoglin', 'zoglin', 'piglin', 'piglin_brute', 'zombified_piglin', 'evoker', 'illusioner', 'pillager', 'vindicator', 'wandering_trader', 'snow_golem', 'vex', 'witch', 'cod', 'salmon', 'wither'];
// #13946: every roster entry with NO real-server melee row, and why (the accounting the check enforces: roster = MELEE_ALL + zombie + these)
export const MELEE_UNGOLDEN = {
  ghast: 'unstable: the real server disagreed with itself (fist 0/1/1)', trader_llama: 'unstable: the real server disagreed with itself (sword 6/5/6)',
  fish: 'alias, not a summonable type', llama_decor: 'alias, not a summonable type', ender_dragon: 'multipart: judged by its own rule', armor_stand: 'not a health blow: judged by its own rule',
  player: 'not a target of this scene', player_slim: 'not a target of this scene', zombie: 'own scene (the pilot base case)',
  ...Object.fromEntries(['boat', 'evoker_fangs', 'llama_spit', 'leash_knot', 'trident', 'end_crystal', 'shulker_bullet', 'wither_skull', 'minecart', 'chest_minecart', 'command_block_minecart', 'furnace_minecart', 'hopper_minecart', 'spawner_minecart', 'tnt_minecart'].map((m) => [m, 'non-living: ruled from .decomp'])),
};
function MELEE_ALL_PRE() { return [...new Set([...MELEE_MOBS, ...MELEE_MOBS2].filter((m) => m !== 'zombie'))]; }
const ONLY = (typeof process !== 'undefined' && process.env.MCLITE_PMELEE_ONLY) ? new Set(process.env.MCLITE_PMELEE_ONLY.split(',')) : null;
for (const m of MELEE_MOBS) SCEN.push({ id: m + '_hand', target: m, weapon: null }, { id: m + '_iron_sword', target: m, weapon: E('iron_sword') });
for (const m of MELEE_MOBS2) if (!SCEN.some((x) => x.id === m + '_hand')) SCEN.push({ id: m + '_hand', target: m, weapon: null }, { id: m + '_iron_sword', target: m, weapon: E('iron_sword') });
// #13556: per mob an iron axe blow and a critical iron sword blow (the weapon / crit paths of PlayerEntity.attack against that mob's armour)
for (const m of MELEE_ALL_PRE()) SCEN.push({ id: m + '_iron_axe', target: m, weapon: E('iron_axe') }, { id: m + '_crit_iron', target: m, weapon: E('iron_sword'), crit: true });
// #13556: per mob a standing iron sword SWEEP (primary + the same-kind neighbour 1 block +x)
// giant is left out: two overlapping NoAI giants (3.6 wide) push apart on the real server, the neighbour leaves the 3-block sweep range (0 lost) - a harness artefact, not a rule
export const SWEEP_MOBS = ['zombie', ...MELEE_ALL_PRE()].filter((m) => m !== 'giant');
for (const m of SWEEP_MOBS) SCEN.push({ id: m + '_sweep_iron', target: m, weapon: E('iron_sword'), sweep: true });
const KIND = (typeof process !== 'undefined' && process.env.MCLITE_PMELEE_KIND) || '';
if (ONLY) { const k = SCEN.filter((x) => ONLY.has(x.target) && (!KIND || KIND.split(',').some((q) => x.id.endsWith(q))) && x.id !== x.target + '_x'); SCEN.length = 0; SCEN.push(...k); }
export const MELEE_ALL = MELEE_ALL_PRE();
export const DZ = 2;          // target 2 blocks +z of the bot's feet
export const SWEEP_DX = 1;    // the neighbour sits 1 block +x of the primary target (inside the 1.0/0.25/1.0 sweep box)
