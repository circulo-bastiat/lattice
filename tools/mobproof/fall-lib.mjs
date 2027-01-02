// Shared fall scene + judge (#13963): used by lockstep-fallsurfaces and mobproofdamage-fall. Vanilla rule from .decomp (see lockstep-fallsurfaces header).
import { engineZombieTrace } from '../referee/lockstep/zombielane.mjs';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export const TD = join(dirname(fileURLToPath(import.meta.url)), '..');
export const roster = Object.keys(JSON.parse(readFileSync(join(TD, 'mobl3-mobs.json'), 'utf8')).mobs);
const tsv = (f) => readFileSync(join(TD, 'golden', f), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
export const attrs = new Set(tsv('entity-attributes-1.18.2.tsv').map((r) => r[0]));
export const fallRows = new Map(tsv('fall-entities-1.18.2.tsv').map((r) => [r[0], r]));
const HORSE = new Set('horse donkey mule skeleton_horse zombie_horse llama trader_llama'.split(' '));
export const NEVER = { vex: 'VexEntity.setNoGravity(true) every tick', ender_dragon: 'EnderDragonEntity noClip, no gravity', armor_stand: 'ArmorStandEntity.damage rejects a source without a player attacker' };
export const IMMUNE = (m) => NEVER[m] || m === 'goat' || (fallRows.get(m) || [])[2] === 'false';
export const SURF = { stone: 1, slime_block: 0, hay_block: 0.2, honey_block: 0.2, red_bed: 1, water: 0 };   // landing multiplier
const DISTF = { red_bed: 0.5 };
export const T = 40, DROP = 10; const WIDE = new Set(['giant', 'slime']);
export const expected = (m, s) => {
  if (IMMUNE(m) || s === 'water') return 0;
  const d = DROP * (DISTF[s] || 1), base = HORSE.has(m) ? d * 0.5 - 3 : d - (m === 'fox' ? 5 : 3);   // fox: FoxEntity.computeFallDamage subtracts 2 more
  return Math.max(0, Math.ceil(Math.fround(base * SURF[s]) - 1e-6));
};
const build = (mob, surf) => (h) => {
  const { w, M } = h, st = (n) => M.States.stateOf(n) | 0, wide = WIDE.has(mob);
  if (wide) for (let x = -4; x <= 26; x++) for (let y = 0; y <= 1; y++) for (const z of [-2, 2]) w.set(x, y, z, 0);
  if (surf === 'water') return;
  const id = st(surf); if (!id) throw new Error('no state ' + surf);
  for (let x = -4; x <= 26; x++) for (let z = wide ? -4 : -1; z <= (wide ? 4 : 1); z++) w.set(x, -1, z, id);
};
// full per-tick rows (health, hurtTime, invulnerableTime, pos)
export const runRows = (mob, surf, patch) => engineZombieTrace(0, { mob, up: DROP, T, pool: surf === 'water', build: build(mob, surf), onTick: (t, EL) => { if (t === 1) { const e = EL.list.find((x) => x.type === mob); if (e) { e.maxHealth = 100; e.health = 100; if (patch) patch(e); } } } });
export const run = (mob, surf, patch) => runRows(mob, surf, patch).map((r) => ({ health: r.health, hurtTime: r.hurtTime }));
const WATER_HURT = new Set(['strider', 'snow_golem', 'enderman']);   // hurt by standing in water: damage that is not the fall; control = same mob in the pool with no drop
export const judge = (m, s, r) => {
  const f = [], rr = r.slice(1), lost = 100 - Math.min(...rr.map((x) => x.health));
  let want = expected(m, s);
  if (s === 'water' && WATER_HURT.has(m)) {
    const step = (q) => Math.max(...q.slice(1).map((x, i) => q[i].health - x.health)), c = run(m, s, (e) => { e.y -= 9; }).slice(1);
    if (step(c) <= 0) f.push('water-hurt mob took no water damage in the control');
    if (step(rr) > step(c)) f.push(`water: one-tick drop ${step(rr)} vs the in-pool control ${step(c)} (a fall must add nothing)`);
    return f;
  }
  if (lost !== want) f.push(`${s}: fall damage ${lost}, vanilla ${want}`);
  const maxHurt = Math.max(...rr.map((x) => x.hurtTime));
  if ((want > 0) !== (maxHurt > 0)) f.push(`${s}: hurtTime peak ${maxHurt} with damage ${want}`);
  if (want > 0) { const i = rr.findIndex((x) => x.health < 100); if (i >= 0 && rr[i].hurtTime !== 10) f.push(`${s}: hurtTime on the damage tick ${rr[i].hurtTime}, vanilla 10`); }
  return f;
};
