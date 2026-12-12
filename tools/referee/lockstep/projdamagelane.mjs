// lockstep/projdamagelane.mjs -- #13734: the ENGINE side of the slice-3 per-mob projectile lanes (snowball/egg/small_fireball/llama_spit/arrow-vs-wither).
// A NoAI mob stands at START; the projectile is spawned 8 blocks behind it at the same tick. Rows: pos + hp of the mob after t world ticks.
import { harness, buildLane } from './zombielane.mjs';
import { T, startX } from '../chasescen.mjs';
const stream = (salt) => { let s = (salt * 2654435761 + 12345) >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
export function engineProjDamageTrace(salt, { mob, proj, opts = {}, health = null, y = 1.2, floor = false }) {
  const h = harness(), { M } = h, EL = M.EntityList, r = stream(salt);
  EL.random = r; Math.random = r;
  buildLane(h); EL.list.length = 0;
  if (floor) { const st = M.States.stateOf('stone'); for (let x = -40; x <= 70; x++) for (let zz = -40; zz <= 40; zz++) h.w.set(x, -1, zz, st); }   // #13558: the real server's lane is an open flat world; an enderman's dodge teleports up to 32 blocks away
  M.Player.x = 1e3; M.Player.y = 0; M.Player.z = 1e3;
  const z = EL.spawn(mob, startX(), 0, 0.5, { noAI: true, ...(mob === 'slime' || mob === 'magma_cube' ? { size: 1, mobNbtRestore: true } : {}) });   // NBT /summon: size 1, Health untouched
  if (!z) throw new Error('EL.spawn gives no ' + mob);
  if (health != null) z.health = health;
  const a = EL.spawn(proj, 3.5, y, 0.5, opts);
  if (!a) throw new Error('EL.spawn gives no ' + proj);
  const rows = [];
  for (let t = 0; t < T; t++) { rows.push({ tick: t, pos: [z.x, z.y, z.z], hp: z.health }); EL.tick(); }
  return rows;
}
