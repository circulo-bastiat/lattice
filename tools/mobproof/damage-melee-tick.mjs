// #13556: engine per-tick sword blow (damage-melee-taken.mjs measure().trace) vs the REAL 1.18.2 server's per-tick Health/HurtTime/Motion
// (tools/referee/lockstep/golden/player-melee-tick.json, written by tools/referee/runpmeleetick.mjs). Rep 0 of each mob; aligned on the first server tick
// whose HurtTime is 10 (the hit tick) = engine trace t=1. Health lost and the knockback speed are direction-free (the engine blow comes from -x, the bot's from -z).
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
export const TICK_GOLDEN = join(HERE, '..', 'referee', 'lockstep', 'golden', 'player-melee-tick.json');
const HP0 = 100, ENG_HP0 = 1000, EPS = 2e-3;   // the server summon sets Health 100; the engine scene sets 1000 (damage-melee-taken.mjs swing)
// ZombieEntity.initialize adds a random 0..0.05 knockback_resistance 'Random spawn bonus'; a /summon with NBT (the golden's) skips initialize, the engine scene does not: the engine may be up to 5% slower for these
const ZOMBIE_KIN = new Set(['zombie', 'husk', 'drowned', 'zombie_villager', 'zombified_piglin', 'giant']);
export function loadTickGolden(f = TICK_GOLDEN) { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { cases: {} }; }
/** compare the engine trace with one golden case {hp:[rep][tick], ht:[rep][tick], mv:[rep][3*tick]}; returns { ticks, failed } */
export function compareMob(mob, trace, g) {
  if (!g || !g.hp || !g.hp[0] || !g.ht || !g.ht[0]) return { ticks: 0, failed: [`${mob}: no real-server per-tick golden`] };
  if (!trace || !trace.length) return { ticks: 0, failed: [`${mob}: no engine tick trace`] };
  // #13983: the first rep whose victim sat still before the blow (a panda's random roll / a push moves it in some reps)
  const still = (r) => { const t = g.ht[r] || [], k = t.findIndex((x) => x === 10), m = (g.mv && g.mv[r]) || []; for (let i = 0; i < 3 * Math.max(k, 0); i++) if (Math.abs(m[i]) > 1e-9) return false; return k >= 0; };
  const rep = [0, 1].find((r) => g.hp[r] && still(r)) || 0;
  const hp = g.hp[rep], ht = g.ht[rep], mv = (g.mv && g.mv[rep]) || [], f = [], h = ht.findIndex((x) => x === 10);
  if (h < 0) return { ticks: 0, failed: [`${mob}: real server never shows hurtTime 10 (no hit)`] };
  const lostS = HP0 - hp[h], lostE = ENG_HP0 - trace[0].health;
  if (!(lostS > 0)) f.push(`${mob}: real server lost no health on the hit tick`);
  if (Math.abs(lostS - lostE) > EPS) f.push(`${mob}: health lost on the hit: engine ${lostE}, real server ${lostS}`);
  let n = 0;
  for (let i = 0; i < trace.length && h + i < ht.length; i++) {
    const e = trace[i], s = h + i;
    if (e.removed || e.dead) break;
    n++;
    if (e.hurtTime !== ht[s]) { f.push(`${mob}: hurtTime tick +${i}: engine ${e.hurtTime}, real server ${ht[s]}`); break; }
    if (Math.abs((ENG_HP0 - e.health) - (HP0 - hp[s])) > EPS) { f.push(`${mob}: health tick +${i}: engine lost ${ENG_HP0 - e.health}, real server lost ${HP0 - hp[s]}`); break; }
    if (mv.length >= 3 * (s + 1)) {
      const se = Math.hypot(e.vel[0], e.vel[2]), ss = Math.hypot(mv[3 * s], mv[3 * s + 2]);
      const kin = ZOMBIE_KIN.has(mob) ? ss * 0.05 : 0;
      if (se > ss + EPS || se < ss - kin - EPS) { f.push(`${mob}: knockback speed tick +${i}: engine ${se.toFixed(4)}, real server ${ss.toFixed(4)}`); break; }
    }
  }
  return { ticks: n, failed: f };
}
