// hitboxnonmob.mjs — #13081: the non-mob roster for the real-server hitbox Probe walk (same 12 probes as hitboxscen.mjs).
// Each row: summon NBT (NoGravity so nothing falls; Motion 0 so projectiles hold still). `dims` overrides the jar row where the NBT fixes the size.
export const ROWS = {
  boat: '', minecart: '', chest_minecart: '', furnace_minecart: '', hopper_minecart: '', tnt_minecart: '', spawner_minecart: '', command_block_minecart: '',
  arrow: '', spectral_arrow: '', trident: '', snowball: '', egg: '', ender_pearl: '', potion: '', fireball: '', small_fireball: '', dragon_fireball: '', wither_skull: '', shulker_bullet: '', firework_rocket: '', llama_spit: '', eye_of_ender: '',
  armor_stand: '', experience_orb: '', falling_block: ',BlockState:{Name:"minecraft:sand"},Time:1', area_effect_cloud: ',Radius:3f,Duration:100000', item: ',Item:{id:"minecraft:stone",Count:1b}',
  tnt: ',Fuse:32000s', end_crystal: '', evoker_fangs: '', lightning_bolt: '',
};
// the real server's box differs from the jar row (size set from NBT, or the entity is not a box at all); engine must match THIS instead
export const DIMS = { area_effect_cloud: [6, 0.5] };   // Radius 3 -> width 6 (height 0.5); jar row already 6x0.5 at default Radius 3
export const NO_BOX = new Set(['lightning_bolt']);        // 0x0: selector cannot hit it
export const MOVING = new Set(['fireball', 'small_fireball', 'dragon_fireball', 'wither_skull', 'shulker_bullet', 'firework_rocket', 'arrow', 'spectral_arrow', 'trident', 'snowball', 'egg', 'ender_pearl', 'potion', 'llama_spit', 'eye_of_ender', 'evoker_fangs', 'experience_orb', 'item', 'falling_block']);   // drift/expire: spawn probes only, read immediately
export const names = () => Object.keys(ROWS).filter((n) => !NO_BOX.has(n)).sort();
