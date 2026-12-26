// pmeleediffscen.mjs — #12340 (MOBPROOF-DAMAGE-A2, part of #12327): PLAYER melee DEALT to a ZOMBIE at easy/normal/hard, shared by runpmeleediff.mjs
// (real 1.18.2 server, a growbot survival player's own Attack packet) and pmeleediffcheck.mjs (the engine's Combat.attack).
// Target: an AI zombie with movement_speed 0 (so its AI runs and knockback applies, but it cannot walk: the settled displacement is the knockback alone),
// 100 max health (nothing dies) 2 blocks +z of the bot. Measured per blow: health lost, HurtTime read right after (0 < ht <= 10), SECOND blow at once
// (inside the hurt window: only an excess lands), settled displacement (x, z). Death scenes: 1-health zombie, one blow, gone + drops from the zombie table.
export const REPS = 3, DZ = 2, PITCH = 0;
const W = { hand: null, iron: 'iron_sword' };
const mk = (id, weapon, diff, extra) => ({ id: `zombie_${id}_${diff}`, target: 'zombie', weapon: W[weapon], wname: weapon, diff, ...extra });
export const SCEN = [];
for (const diff of ['easy', 'normal', 'hard']) {
  SCEN.push(mk('hand', 'hand', diff), mk('iron', 'iron', diff), mk('crit_iron', 'iron', diff, { crit: true }), mk('death_iron', 'iron', diff, { death: true }));
}
// the zombie's loot table (loot_tables/entities/zombie): rotten_flesh 0..2, and rare iron_ingot / carrot / potato
export const ZOMBIE_DROPS = ['rotten_flesh', 'iron_ingot', 'carrot', 'potato'];
