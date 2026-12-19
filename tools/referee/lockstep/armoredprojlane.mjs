// lockstep/armoredprojlane.mjs -- #12344 (MOBPROOF-DAMAGE-B2): the ENGINE side of the armour lanes (tridentarmor10damage ... fireballblastprotdamage).
// Same scene as tridentdamagelane / fireballdamagelane, but the NoAI zombie wears armour (lanes.d ArmorItems), so the hit goes through
// applyArmorToDamage (armour + toughness) and the protection enchantments. Rows: pos + hp of the zombie after t world ticks.
import { harness, buildLane } from './zombielane.mjs';
import { T, startX } from '../chasescen.mjs';

export const ARMORED_FIELDS = ['pos', 'hp'];
const stream = (salt) => { let s = (salt * 2654435761 + 12345) >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
// gear: { iron_helmet: null, ... } item -> enchant id (level IV) or null; slot from the item name
const SLOT = { boots: 'FEET', leggings: 'LEGS', chestplate: 'CHEST', helmet: 'HEAD' };
export function engineArmoredTrace(salt, { shot, gear }) {
  const h = harness(), { M } = h, EL = M.EntityList, r = stream(salt);
  EL.random = r; Math.random = r;
  buildLane(h); EL.list.length = 0;
  M.Player.x = 1e3; M.Player.y = 0; M.Player.z = 1e3;
  const z = EL.spawn('zombie', startX(), 0, 0.5, { noAI: true });
  if (!z) throw new Error('EL.spawn gives no zombie');
  const IT = M.Items, Eq = M.Equip;
  for (const s of Object.values(SLOT)) Eq.setEquipped(z, IT[s], null);
  for (const [item, ench] of Object.entries(gear)) Eq.setEquipped(z, IT[SLOT[item.split('_')[1]]], { i: IT.of(item), n: 1, ...(ench ? { t: { Enchantments: [{ id: 'minecraft:' + ench, lvl: 4 }] } } : null) });
  const a = shot === 'trident' ? EL.spawn('trident', 3.5, 1.2, 0.5, { vx: 2.5, vy: 0, vz: 0 })
    : EL.spawn('fireball', 3.5, 1.2, 0.5, { power: [0.1, 0, 0], explosionPower: 1, vx: 0.1, vy: 0, vz: 0 });
  if (!a) throw new Error('EL.spawn gives no ' + shot);
  const rows = [];
  for (let t = 0; t < T; t++) { rows.push({ tick: t, pos: [z.x, z.y, z.z], hp: z.health }); EL.tick(); }
  return rows;
}
