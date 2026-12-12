// lockstep/arrowkbdamagelane.mjs -- #12343 (MOBPROOF-DAMAGE-B1): the ENGINE side of the arrowkbdamage lane. A zombie WITH AI (it moves) stands at
// START, the survival player at the chase end; a plain arrow (motion 2.5, no crit) is spawned 8 blocks behind it at the same tick. Rows: pos, hp
// and hurtTime of the zombie after t world ticks (row t = runchase log[t]).
import { engineZombieTrace } from './zombielane.mjs';

export const ARROWKB_FIELDS = ['pos', 'hp', 'hurtTime'];
export function engineArrowKbTrace(salt, { mob = 'zombie', speed = 2.5, dy = 1.2 } = {}) {
  return engineZombieTrace(salt, { mob, javaSeed: false,
    onStart: (EL) => { for (const z of EL.list) if (z.type === mob) { z.knockbackResistance = 0; if (z.type === 'drowned') z.equip = []; }   // drowned: the finalizeSpawn trident roll is skipped too. /summon with NBT skips finalizeSpawn: no "Random spawn bonus" (Zombie.applyAttributeModifiers); the engine spawn rolled one
      if (!EL.spawn('arrow', 3.5, dy, 0.5, { vx: speed, vy: 0, vz: 0, crit: false })) throw new Error('EL.spawn gives no arrow'); },
  }).map((r) => ({ tick: r.tick, pos: r.pos, hp: r.health, hurtTime: r.hurtTime }));
}
