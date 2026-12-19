// lockstep/snowballdamagelane.mjs -- #12328 (MOBPROOF-DAMAGE-B): the ENGINE side of the snowballdamage lane. A NoAI zombie stands at START; a
// thrown snowball (motion 2.5) is spawned 8 blocks behind it at the same tick. Rows: pos + hp of the zombie after t world ticks.
import { harness, buildLane } from './zombielane.mjs';
import { T, startX } from '../chasescen.mjs';

export const SNOWBALLDAMAGE_FIELDS = ['pos', 'hp'];
const stream = (salt) => { let s = (salt * 2654435761 + 12345) >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
export function engineSnowballDamageTrace(salt, { mob = 'zombie', speed = 2.5 } = {}) {
  const h = harness(), { M } = h, EL = M.EntityList, r = stream(salt);
  EL.random = r; Math.random = r;
  buildLane(h); EL.list.length = 0;
  M.Player.x = 1e3; M.Player.y = 0; M.Player.z = 1e3;
  if (M.Slime && M.Slime.init) M.Slime.init();   // main-boot step the lane harness skips
  const z = EL.spawn(mob, startX(), 0, 0.5, { noAI: true, ...(mob === 'slime' || mob === 'magma_cube' ? { size: 1, mobNbtRestore: true } : {}) });   // NBT /summon: size 1, Health untouched
  if (!z) throw new Error('EL.spawn gives no ' + mob);
  const a = EL.spawn('snowball', 3.5, 1.2, 0.5, { vx: speed, vy: 0, vz: 0 });
  if (!a) throw new Error('EL.spawn gives no snowball');
  const rows = [];
  for (let t = 0; t < T; t++) { rows.push({ tick: t, pos: [z.x, z.y, z.z], hp: z.health }); EL.tick(); }
  return rows;
}
