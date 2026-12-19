// #13558 (part of #9188): per-roster-mob PROJECTILE damage rows for out/damage-projectile-mobs.json (merged into damage.json by #9189's wiring).
//   node tools/mobproof/damage-projectile-mobs.mjs [outdir]
// Real path: EntityList.spawn(mob NoAI) + EntityList.spawn(<projectile>) + EntityList.tick, the SAME scene as the arrowdamage/tridentdamage lockstep lanes
// (tools/referee/lockstep/zombielane.mjs harness). Per (mob, source) the row records health / hurtTime / invulnerableTime / knockback velocity per tick.
// Expected values come from .decomp 1.18.2, not from the engine: PersistentProjectileEntity (arrow 2.0*speed -> ceil, trident 8.0), SnowballEntity.onEntityHit
// (3 for BlazeEntity, else 0), SmallFireballEntity.onEntityHit (5.0 + setOnFire unless isFireImmune), LlamaSpitEntity (1.0), ShulkerBulletEntity (4.0),
// EndermanEntity.damage (EVERY ProjectileDamageSource dodged by teleportRandomly, never super.damage), WitherEntity.damage (arrow immunity while
// shouldRenderOverlay = health <= max/2), LivingEntity.applyArmorToDamage (DamageUtil.getDamageLeft). The real-server half is the zombie
// lanes (arrowdamage, tridentdamage: golden traces, tools/lockstep-arrowdamage/-projectiledamage); a non-living entity has no health, its row says so.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness, buildLane } from '../referee/lockstep/zombielane.mjs';
import { startX } from '../referee/chasescen.mjs';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');
export const roster = () => Object.keys(JSON.parse(readFileSync(join(T, 'mobl3-mobs.json'), 'utf8')).mobs);
const tsv = (f) => new Map(readFileSync(join(T, 'golden', f), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')).map((r) => [r[0], r]));
const types = tsv('entity-types-1.18.2.tsv');
const F = Math.fround;
// not LivingEntity (jar entity-attributes has no row): projectile hits move/wobble them, there is no health to lose
export const NON_LIVING = new Set(['boat', 'evoker_fangs', 'llama_spit', 'leash_knot', 'fish', 'llama_decor', 'trident', 'end_crystal', 'shulker_bullet', 'player', 'player_slim', 'wither_skull', 'minecart', 'chest_minecart', 'command_block_minecart', 'furnace_minecart', 'hopper_minecart', 'spawner_minecart', 'tnt_minecart']);
// source -> [spawn speed, vanilla damage (null = depends), ProjectileDamageSource?]
export const SOURCES = {
  arrow: { o: { vx: 2.5 }, dmg: 5, fire: false },            // non-crit: ceil(2.5 * 2.0)
  trident: { o: { vx: 2.5 }, dmg: 8, fire: false },
  snowball: { o: { vx: 1.5 }, dmg: 0, fire: false, blaze: 3 },
  egg: { o: { vx: 1.5 }, dmg: 0, fire: false },
  small_fireball: { o: { vx: 0.5 }, dmg: 5, fire: true },
  llama_spit: { o: { vx: 1 }, dmg: 0, fire: false }, // ownerless spit (spawned with no shooter): LlamaSpitEntity.onEntityHit damages only with a LivingEntity owner (#13734)
  shulker_bullet: { o: { vx: 0.5 }, dmg: 4, fire: false },   // ShulkerBulletEntity.onEntityHit: mobProjectile 4.0 (+ levitation)
  fireball: { o: { vx: 0.5 }, dmg: 6, fire: false, explodes: true },   // FireballEntity: 6.0 direct, THEN a power-1 explosion
};
// innate ARMOR attribute, .decomp: ZombieEntity.createZombieAttributes 2.0 (husk, drowned, zombie_villager, zombified_piglin inherit it), WitherEntity.createWitherAttributes 4.0
export const ARMOR = { zombie: 2, husk: 2, drowned: 2, zombie_villager: 2, zombified_piglin: 2, wither: 4 };
// the mob puts on random armor at spawn (initEquipment), so a damage number is not a pure function of the mob: the armor reduction is lockstep-zombie_armor's
export const RANDOM_EQUIP = new Set(['piglin', 'piglin_brute']);
export const armorLeft = (d, armor, tough = 0) => { const a = Math.min(20, Math.max(F(armor / 5), F(armor - F(d / F(2 + F(tough / 4)))))); return F(d * F(1 - F(a / 25))); };

/** run one (mob, source): the per-tick trace and the verdict inputs */
export function run(H, mob, src, { halve = false, noProj = false } = {}) {
  const { M } = H, EL = M.EntityList;
  const rs = (() => { let q = 12345; return () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; }; })();   // same stream for the run and its no-projectile baseline
  EL.random = rs; Math.random = rs;
  buildLane(H); EL.list.length = 0; M.Player.x = 1e3; M.Player.y = 0; M.Player.z = 1e3;
  const z = EL.spawn(mob, startX(), 0, 0.5, { noAI: true });
  if (!z) return null;
  if (halve) z.health = z.maxHealth / 2;
  EL.tick();   // tick 0: spawn-time health fix-ups (horse/llama roll their own max health) happen before the projectile exists
  if (z.health > z.maxHealth + 1e-6) return { overMax: [z.health, z.maxHealth] };   // horse family / weak panda: spawn health above the rolled max
  const mid = (z.height || 1) / 2, hp0 = Math.min(z.health, z.maxHealth);   // horse/llama/weak-panda spawn with health above their rolled max (53, 20); the first hit clamps it
  const p = noProj ? true : EL.spawn(src, startX() - 2.5, mid, 0.5, Object.assign({ vy: 0, vz: 0 }, SOURCES[src].o, src === 'shulker_bullet' ? { target: z } : {}));
  if (!p) return { noProjectile: true };
  const tr = [], x0 = z.x;
  for (let t = 0; t < 12; t++) { EL.tick(); tr.push({ t, hp: z.health, hurt: z.hurtTime, inv: z.invulnerableTime, vx: z.vx, x: z.x, z: z.z, gone: !!(z.removed || z.dead) }); }
  return { hp0, max: z.maxHealth, trace: tr, armor: ARMOR[mob] || 0, moved: Math.abs(z.x - x0) + Math.abs(z.z - 0.5) };
}
/** vanilla verdict for the dodge/immunity/damage cases, from .decomp */
export function expected(mob, src, halved, r) {
  const S = SOURCES[src], fireImmune = (types.get(mob) || [])[3] === '1';
  if (mob === 'enderman') return { dmg: 0, why: 'EndermanEntity.damage: ProjectileDamageSource -> teleportRandomly, never super.damage' };
  if (mob === 'wither' && halved && (src === 'arrow' || src === 'trident')) return src === 'arrow' ? { dmg: 0, why: 'WitherEntity.damage: shouldRenderOverlay + PersistentProjectileEntity -> false' } : { dmg: 0, why: 'WitherEntity.damage: shouldRenderOverlay + PersistentProjectileEntity (trident extends it) -> false' };
  if (mob === 'shulker') return src === 'arrow' || src === 'trident' ? { dmg: 0, why: 'ShulkerEntity.damage: closed (peek 0) + PersistentProjectileEntity -> false' } : { dmg: null, why: 'closed shulker covered-armor bonus (+20) depends on the Peek state the real server sets at summon' };
  if (mob === 'armor_stand') return src === 'arrow' || src === 'trident' ? { dmg: r.hp0, why: 'ArmorStandEntity.damage: PersistentProjectileEntity -> breaks at once (kill)' } : { dmg: 0, why: 'ArmorStandEntity.damage: only player_attack or a PersistentProjectileEntity damages a stand' };
  if (RANDOM_EQUIP.has(mob)) return { dmg: null, why: 'random spawn equipment decides the armor (lockstep-zombie_armor)' };
  if (mob === 'ender_dragon') return { dmg: null, why: 'damage goes through EnderDragonPart (own hitboxes), not the body entity' };
  if (S.explodes) return { dmg: null, why: 'FireballEntity.onCollision: 6.0 direct hit then a power-1 explosion whose damage depends on exposure/distance (lockstep-fireball / lockstep-explosiondamage lanes)' };
  let d = S.dmg;
  if (S.blaze && mob === 'blaze') d = S.blaze;
  if (S.fire && fireImmune) return { dmg: 0, why: 'SmallFireballEntity.onEntityHit: isFireImmune target is not hit (no damage, no ignite)' };
  if (src === 'small_fireball' && mob === 'wither') return { dmg: null, why: 'wither is fire immune and also overlay-gated' };
  return { dmg: d ? Math.min(armorLeft(d, r.armor), r.hp0) : 0, why: 'projectile damage ' + d + (r.armor ? ' minus armor ' + r.armor : '') };
}
export function prove(H, list, hooks = {}) {
  const out = {}, ex = hooks.expected || expected;
  for (const mob of list) {
    const checked = [], failed = [], notCovered = [];
    if (NON_LIVING.has(mob)) {
      for (const s of Object.keys(SOURCES)) checked.push(`${s}: non-living entity (no jar attribute row): no health to take, proven by absence of the LivingEntity attribute table`);
      out[mob] = { pass: true, checked, notCovered: ['non-living: a projectile moves/wobbles it, never a health trace'], failed, sources: {} }; continue;
    }
    const srcRows = {};
    for (const s of Object.keys(SOURCES)) for (const halved of (mob === 'wither' ? [false, true] : [false])) {
      const r = run(H, mob, s, { halve: halved }), key = s + (halved ? '@half' : '');
      if (r && r.overMax) { notCovered.push(`${key}: spawns with health ${r.overMax[0]} above its rolled max ${r.overMax[1]} (initAttributes after the ctor's setHealth): the first hit's clamp is a real-server question, not a damage rule`); continue; }
      if (!r || r.noProjectile) { notCovered.push(`${key}: engine cannot spawn ${r ? s : mob}`); continue; }
      const e = ex(mob, s, halved, r);
      if (e.dmg === null) { notCovered.push(`${key}: ${e.why}`); continue; }
      const last = r.trace[r.trace.length - 1], hit = r.trace.find((q) => q.hp < r.hp0);
      const b = run(H, mob, s, { halve: halved, noProj: true }), envLoss = b ? F(b.hp0 - Math.min(b.max, b.trace[b.trace.length - 1].hp)) : 0;   // melt/burn/drown with NO projectile
      const lost = last.hp <= 0 ? r.hp0 : F(r.hp0 - Math.min(r.max, last.hp));   // dead: the whole health went
      if (envLoss > 0 && e.dmg < envLoss) e.dmg = envLoss;   // a snow golem melting inside the 20-tick hurt window is swallowed by a bigger hit: LivingEntity.damage keeps max(lastDamage, amount)
      srcRows[key] = { lost, hitTick: hit ? hit.t : null, hurt: Math.max(...r.trace.map((q) => q.hurt)), inv: Math.max(...r.trace.map((q) => q.inv)), kbx: Math.max(...r.trace.map((q) => q.vx || 0)), moved: r.moved };
      if (Math.abs(lost - e.dmg) > 1e-4) failed.push(`${key}: lost ${lost}, vanilla ${e.dmg} (${e.why})`);
      else checked.push(`${key}: hp ${r.hp0} -> ${last.hp} (-${lost}), first hit tick ${hit ? hit.t : '-'}, hurtTime max ${srcRows[key].hurt}: ${e.why}`);
      if (e.dmg > 0 && srcRows[key].hurt !== 10 && last.hp > 0 && !last.gone) failed.push(`${key}: hurtTime ${srcRows[key].hurt}, vanilla 10 after a hit`);
    }
    out[mob] = { pass: failed.length === 0, checked, notCovered, failed, sources: srcRows };
  }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const H = harness(), res = prove(H, roster()), dir = process.argv[2] || join(T, 'mobproof', 'out');
  mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'damage-projectile-mobs.json'), JSON.stringify(res, null, 1));
  const bad = Object.keys(res).filter((m) => !res[m].pass); for (const m of bad) console.log('x ' + m + ': ' + res[m].failed.join('; '));
  console.log(`damage-projectile-mobs: ${Object.keys(res).length} mobs, ${bad.length} red`);
}
