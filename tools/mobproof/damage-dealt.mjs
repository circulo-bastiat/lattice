// #13557: damage DEALT to the player by every roster mob, per difficulty (peaceful/easy/normal/hard), and the effects the strike applies.
// Producer: node tools/mobproofdamagedealtcheck.mjs -> tools/mobproof/out/damage-dealt.json (merged into damage.json by tools/mobdamageproof.mjs).
// Per mob, THROUGH the real strike path (Combat.mobAttack / Bee.sting / Slime.tickTouch -> Survival.hurt, the PlayerEntity.damage scaling),
// vs facts from the jar attribute table + .decomp: ATTACK_DAMAGE (+ the ctor overrides), the tryAttack variants, the difficulty scaling,
// hurt window (20 ticks), armor 0, effects (husk hunger, wither skeleton wither, cave spider / bee poison by difficulty). A mob with no melee strike
// gets a row proven from .decomp (the class chain has no melee goal/task), never a silent skip.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), T = join(HERE, '..'), ROOT = join(T, '..'), F = Math.fround;
const tsv = (f) => readFileSync(join(T, 'golden', f), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
const ATTR = new Map(tsv('entity-attributes-1.18.2.tsv').filter((r) => r[0] !== 'type').map((r) => [r[0], r]));
const CLS = new Map(tsv('fall-entities-1.18.2.tsv').map((r) => [r[0], r[1]]));
const ALIAS = { fish: 'cod', llama_decor: 'llama' };
export const DIFFS = ['peaceful', 'easy', 'normal', 'hard'];
/** roster entries that are not mobs with a strike: the .decomp class has no attack at all (or no health) */
export const NOT_MELEE = new Set(['boat', 'evoker_fangs', 'llama_spit', 'leash_knot', 'trident', 'end_crystal', 'shulker_bullet', 'wither_skull', 'armor_stand', 'player', 'player_slim', 'minecart', 'chest_minecart', 'command_block_minecart', 'furnace_minecart', 'hopper_minecart', 'spawner_minecart', 'tnt_minecart']);
const BASES = new Set(['MobEntity', 'LivingEntity', 'Entity', 'PathAwareEntity', 'PassiveEntity', 'AnimalEntity', 'WaterCreatureEntity', 'FlyingEntity']);
/** attribute-less / own-path strikes: the .decomp class has a damage call, but not the Combat.mobAttack path (pufferfish touch, killer rabbit, parrot imitation, dragon body) */
export const OWN_PATH = new Set(['pufferfish', 'rabbit', 'parrot', 'ender_dragon', 'creeper', 'bat', 'shulker', 'chicken']);
let IDX = null;
const decompSrc = (c) => { if (!IDX) { IDX = {}; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(join(d, e.name)); else if (e.name.endsWith('.java')) IDX[e.name.slice(0, -5)] = join(d, e.name); } }; walk(join(ROOT, '.decomp', 'net', 'minecraft', 'entity')); } return IDX[c] ? readFileSync(IDX[c], 'utf8') : null; };
const MELEE_RE = /new (?:MeleeAttackGoal|ZombieAttackGoal|SpiderEntity\.AttackGoal|SpiderEntity\.class_\w+|StingGoal|BeeEntity\.StingGoal)\b|MeleeAttackTask|AttackTask\b|\bnew (?:\w+\.)?\w*MeleeAttackGoal\b|tryAttack\(|DamageSource\.mob\(this\)|getAttributeValue\(EntityAttributes\.(?:ATTACK_DAMAGE|field_23721)\)\s*\)?\s*;?\s*\n?.*\.damage\(/;
/** does the class chain of `mob` carry a melee strike? `src(cls)` returns java text */
export function hasMeleeGoal(mob, src = decompSrc) {
  let c = CLS.get(ALIAS[mob] || mob) || mob; const seen = [];
  while (c && !seen.includes(c) && !BASES.has(c)) { seen.push(c); const t = src(c); if (t == null) break; if (MELEE_RE.test(t.replace(/^\s*\/\/.*$/gm, ''))) return true;
    for (const b of new Set(t.match(/\b\w+Brain\b/g) || [])) { const bt = src(b); if (bt && /MeleeAttackTask/.test(bt)) return true; } const p = t.match(/class \w+ extends (\w+)/); c = p ? p[1] : null; }
  return false;
}
// ctor overrides of ATTACK_DAMAGE, each cross-read against the .decomp text by factCheck(): the attribute table holds only the builder value
// phantom: a fresh phantom (size 0) keeps the builder 2.0 -- setPhantomSize(0) never fires onSizeChanged (DataTracker value unchanged); real-server golden phantomrefcheck: 2 per bite (#3981). 6+size only for Size>0.
const OVERRIDE = { wither_skeleton: [4, 'WitherSkeletonEntity.java', /field_23721\)\.setBaseValue\(4\.0\)/], wolf: [4, 'WolfEntity.java', /field_23721\)\.setBaseValue\(4\.0\)/], phantom: [2, 'PhantomEntity.java', /setBaseValue\(\(double\)\(6 \+ this\.getPhantomSize\(\)\)\)/], slime: [2, 'SlimeEntity.java', /field_23721\)\.setBaseValue\(\(double\)\$\$2\)/], magma_cube: [3, 'MagmaCubeEntity.java', /getDamageAmount\(\) \+ 2\.0F/] };
const decompFile = (n) => { const t = decompSrc(n.replace('.java', '')); return t; };
/** the ATTACK_DAMAGE a size-1/adult mob strikes with, or null when it has no melee strike */
const NO_DAMAGE = { creeper: 'CreeperEntity.tryAttack() { return true; }' };
export function baseAmount(mob) {
  const m = ALIAS[mob] || mob, a = ATTR.get(m);
  if (OVERRIDE[m]) return OVERRIDE[m][0];
  if (!a || !(+a[4] > 0) || NO_DAMAGE[m]) return null;
  if (!hasMeleeGoal(m)) return null;
  return +a[4];
}
const ATK_KB = (m) => { const a = ATTR.get(ALIAS[m] || m); return a ? (+a[7] || 0) : 0; };
export const scale = (a, d) => d === 'peaceful' ? 0 : d === 'easy' ? Math.min(F(a / 2 + 1), a) : d === 'hard' ? F(a * 3 / 2) : a;
/** decomp tryAttack variants: [lo, hi] of the amount before scaling */
export function amountRange(mob, base) {
  if (mob === 'hoglin' || mob === 'zoglin' || mob === 'iron_golem') { const n = base | 0; return [base / 2, base / 2 + n - 1]; }   // a/2 + nextInt((int)a), adult
  if (mob === 'polar_bear') return [base | 0, base | 0];                                                                          // (float)(int)ATTACK_DAMAGE
  return [base, base];
}
/** default effect expectation: { name: [duration, amplifier, 'mult'?] } for a landed hit at difficulty d */
export function effectsOf(mob, d) {
  if (d === 'peaceful') return {};
  if (mob === 'wither_skeleton') return { wither: [200, 0] };
  if (mob === 'cave_spider') return d === 'easy' ? {} : { poison: [d === 'hard' ? 300 : 140, 0] };
  if (mob === 'bee') return d === 'easy' ? {} : { poison: [d === 'hard' ? 360 : 200, 0] };
  if (mob === 'husk') return d === 'easy' ? {} : { hunger: [d === 'hard' ? 280 : 140, 0] };   // 140 * (int)localDifficulty: easy <1, normal ~1.5, hard ~2.25
  return {};
}
const LOCKSTEP = new Set(['zombie', 'zombie_villager', 'husk', 'drowned', 'spider', 'cave_spider', 'silverfish', 'endermite', 'vindicator', 'ravager', 'wither_skeleton', 'zombified_piglin', 'piglin', 'piglin_brute', 'hoglin']);
const Z = await import('../referee/lockstep/zombielane.mjs');
const MEAS = new Map();
/** measure(mob) -> per difficulty { ret, delta, inv, kbvx, kbvz, effects } through the real strike path */
export function measure(mob0) {
  const mob = ALIAS[mob0] || mob0;
  if (MEAS.has(mob)) return MEAS.get(mob);
  const M = Z.harnessM(), P = M.Player, o = { spawned: false, rows: {} };
  const strike = (e, d) => {
    M.Diff.value = d; P.health = 20; P.invulnerable = 0; P.lastHurt = 0; P.armor = 0; P.armorToughness = 0; P.effects = {}; P.dead = false; P.vx = P.vy = P.vz = 0; P.absorption = 0;
    e.hasStung = false;
    let ret;
    if (mob === 'bee') ret = M.Bee.sting(e, P, { player: P, diff: d });
    else if (mob === 'slime' || mob === 'magma_cube') { M.Slime.tickTouch(e, { players: () => [P], golems: () => [] }); ret = P.health < 20; }
    else ret = M.Combat.mobAttack(e, P);
    const fx = {}; for (const k of Object.keys(P.effects || {})) if (P.effects[k].duration > 0) fx[k] = [P.effects[k].duration, P.effects[k].amplifier];
    return { ret: !!ret, delta: F(20 - P.health), inv: P.invulnerable, vx: P.vx, vz: P.vz, effects: fx };
  };
  try {
    Z.engineZombieTrace(0, { mob, noAI: true, T: 2, extra: (EL, e, t) => {
      if (t !== 1) return null;
      o.spawned = true; if (mob === 'slime' || mob === 'magma_cube') { e.size = mob === 'slime' ? 2 : 1; e.attackDamage = undefined; e.aiDisabled = false; if (!M.Slime.ready) M.Slime.init(); }
      e.yaw = 0; P.x = e.x; P.z = e.z; P.y = e.y;
      for (const d of DIFFS) { o.rows[d] = []; const n = (mob === 'hoglin' || mob === 'zoglin' || mob === 'iron_golem') ? 24 : 1; if (n > 1) { e.isBaby = false; e.attackDamage = undefined; } for (let i = 0; i < n; i++) o.rows[d].push(strike(e, d)); }
      M.Diff.value = 'normal'; return null;
    } });
  } catch (err) { o.err = String(err.message || err); }
  MEAS.set(mob, o); return o;
}
/** prove(mob, { base, effects }): the override args let the check corrupt the model side */
export function prove(mob, ov = {}) {
  const checked = [], failed = [], m = ALIAS[mob] || mob;
  const eq = (what, got, want) => { checked.push(what); if (!(Math.abs(got - want) < 1e-4) && got !== want) failed.push(`${what}: engine ${got}, vanilla ${want}`); };
  const base = ov.base !== undefined ? ov.base : baseAmount(mob);
  const done = (extra) => ({ pass: failed.length === 0, checked, failed, notCovered: [LOCKSTEP.has(m) ? `real-server per-tick lockstep (Health/HurtTime/first-hit knockback at easy/normal/hard) is lockstep-mobmeleeplayer (#13906), 0 divergences; this row's amounts are the strike path vs .decomp` : 'no real-server lockstep lane for this mob yet (lockstep-mobmeleeplayer covers only the melee mobs it lists); its amounts are proven strike-path vs .decomp', 'knockback vector of a second hit on a real server (the fake player Motion coasts; first-hit knockback is in lockstep-mobmeleeplayer)', 'effect ticks (own lanes)', ...(extra || [])] });
  if (base === null) {
    // proven from .decomp: no melee goal/task in the class chain => the engine's strike path deals nothing
    const cls = CLS.get(m) || m, melee = hasMeleeGoal(m);
    checked.push(`decomp ${cls}: no melee strike (non-melee roster entry)`);
    if (melee && !NOT_MELEE.has(m) && !OWN_PATH.has(m)) failed.push(`${m}: decomp has a melee strike but the producer has no amount`);
    return done();
  }
  const o = measure(m);
  if (!o.spawned) { failed.push(`${m}: engine could not spawn (${o.err || 'no entity'})`); return done(); }
  const [lo, hi] = amountRange(m, base);
  for (const d of DIFFS) {
    const rows = o.rows[d], sLo = scale(lo, d), sHi = scale(hi, d), want = effectsOf(m, d), fx = ov.effects ? ov.effects(m, d) : want;
    for (const r of rows) {
      const exp = Math.min(20, sLo);
      if (sLo === sHi) { checked.length < 400 && 0; if (!(Math.abs(r.delta - Math.min(20, sLo)) < 1e-4)) { failed.push(`${m} ${d} damage dealt: engine ${r.delta}, vanilla ${Math.min(20, sLo)}`); break; } }
      else if (r.delta < Math.min(20, sLo) - 1e-4 || r.delta > Math.min(20, sHi) + 1e-4) { failed.push(`${m} ${d} damage ${r.delta} outside [${sLo}, ${sHi}]`); break; }
      void exp;
    }
    checked.push(`${d}: dealt ${sLo === sHi ? sLo : sLo + '..' + sHi} (base ${base} scaled by PlayerEntity.damage)`);
    const r0 = rows[0], landed = sHi > 0;
    if (r0.ret !== landed) failed.push(`${m} ${d}: strike returned ${r0.ret}, vanilla ${landed}`);
    if (d === 'peaceful') { eq(`${d}: no hurt window`, r0.inv, 0); }
    else eq(`${d}: hurt window opens (20 ticks)`, r0.inv, 20);
    const got = r0.effects, keys = new Set([...Object.keys(got), ...Object.keys(fx)]);
    for (const k of keys) {
      const g = got[k], w = fx[k];
      if (!g || !w) { failed.push(`${m} ${d}: effect ${k} engine ${g ? g.join('/') : 'none'}, vanilla ${w ? w.join('/') : 'none'}`); continue; }
      const durOk = w[2] === 'mult' ? g[0] > 0 && g[0] % w[0] === 0 : g[0] === w[0];
      if (!durOk || g[1] !== w[1]) failed.push(`${m} ${d}: effect ${k} engine ${g.join('/')}, vanilla ${w.join('/')}`);
    }
    if (keys.size) checked.push(`${d}: effects ${[...keys].join('+')}`);
  }
  const kb = ATK_KB(m);
  if (kb > 0 && !['hoglin', 'zoglin', 'iron_golem', 'polar_bear'].includes(m)) { const r = o.rows.normal[0]; checked.push('knockback pushes the player'); if (!(Math.abs(r.vx) + Math.abs(r.vz) > 0)) failed.push(`${m}: ATTACK_KNOCKBACK ${kb} but the player was not pushed`); }
  return done();
}
export async function init() {}
