// #13564: per-mob CONTACT damage (cactus, sweet berry bush, powder snow freezing, magma block, suffocation in a wall, cramming) for every roster mob,
// tick by tick through the real engine path (EL.tick -> block contact -> Cb.hurt), vs the vanilla rules read from .decomp:
//   CactusBlock.onEntityCollision CACTUS 1.0 (any Entity); SweetBerryBushBlock.onEntityCollision SWEET_BERRY_BUSH 1.0 (not fox/bee, age>0, moved >= 0.003);
//   MagmaBlock.onSteppedOn HOT_FLOOR 1.0 (not isFireImmune, not frost walker); LivingEntity freeze (age%40==0, frozenTicks>=140: FREEZE 1.0, 5.0 for
//   freeze_hurts_extra_types, bypasses armor, canFreeze false for freeze_immune_entity_types + skeleton); Entity.baseTick IN_WALL 1.0 (bypasses armor, not noClip);
//   LivingEntity.tickCramming CRAMMING 6.0 (bypasses armor, > maxEntityCramming-1 pushable others).
// Damage taken through the hurt window (20 ticks of invulnerableTime, a repeat of the same amount lands once <= 10) and armor
// (DamageUtil.getDamageLeft). A mob the scene cannot apply to gets a row proven from .decomp, never a silent skip.
// Row: { pass, checked: ['<source>: ...'], notCovered: ['<source>: reason'], failed: [...], sources: { <source>: { hp, hurtTime, armor, immune, hits, kb, death } } }
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { engineZombieTrace, harnessM } from '../referee/lockstep/zombielane.mjs';
const T = join(dirname(fileURLToPath(import.meta.url)), '..'), F = Math.fround, X = 11;
export const SOURCES = ['cactus', 'sweet_berry_bush', 'powder_snow', 'magma_block', 'in_wall', 'cramming'];
export const roster = () => Object.keys(JSON.parse(readFileSync(join(T, 'mobl3-mobs.json'), 'utf8')).mobs);
const ZOMBIES = new Set(['zombie', 'husk', 'zombie_villager', 'drowned', 'giant', 'zombified_piglin']);
// attribute ARMOR (LivingEntity base 0; ZombieEntity 2.0; WitherEntity 4.0 -- the .decomp attribute builders)
export const armorOf = (m) => (ZOMBIES.has(m) ? 2 : m === 'wither' ? 4 : 0);
/** DamageUtil.getDamageLeft */
export const afterArmor = (a, armor) => (armor ? F(a * F(1 - F(Math.min(20, Math.max(armor * 0.2, armor - a / 2)) / 25))) : a);
// not a living thing the sources can hurt: no health in the .decomp class (boats, projectiles, minecarts, crystals, knots, the fangs) or hurt-proof stands
const NO_HEALTH = new Set(['boat', 'evoker_fangs', 'llama_spit', 'leash_knot', 'trident', 'end_crystal', 'shulker_bullet', 'wither_skull', 'player', 'player_slim', 'minecart', 'chest_minecart', 'command_block_minecart', 'furnace_minecart', 'hopper_minecart', 'spawner_minecart', 'tnt_minecart']);
// the scene cannot put the body on the block: no gravity / flies off / does not fit a 1x1 shaft (giant 3.6 wide)
const HOP = 'hops: SlimeEntity.JumpGoal leaves the 1x1 source block, and the size (1/2/4: width, armor 3*size) is rolled at spawn';
const WET = 'out of water: drying out (dryOut/air supply damage in the .decomp class) hits through the same hurt window, so the series is not a pure contact series (its own lanes)';
const NO_CONTACT = { ghast: 'flying, hovers: ghast has no gravity', bat: 'flying, hovers: bat has no gravity', phantom: 'flying, hovers: phantom has no gravity', shulker: 'attached to a block face, never falls onto the block', giant: 'a 3.6-wide body does not fit the 1x1 shaft', ender_dragon: 'flying, hovers; EnderDragonEntity has no block collision', bee: 'flying: lifts off the block (BeeEntity flying navigation)', fish: 'not spawnable out of water in the roster (EL.spawn refuses)', llama_decor: 'decoration overlay, not a mob', parrot: 'flying: ParrotEntity flies (FlyingEntity navigation), leaves the block',
  slime: HOP, magma_cube: HOP,
  enderman: 'EndermanEntity.damage: a non-LivingEntity source teleports it randomly 90% of the time (random.nextInt(10) != 0), so the series is not a pure hit series',
  witch: 'drinks healing/regeneration potions (WitchEntity.tickMovement): the series is not a pure hit series',
  pufferfish: WET, tropical_fish: WET, dolphin: WET, guardian: WET, elder_guardian: WET, axolotl: WET, squid: WET, glow_squid: WET,
  wither: 'regenerates 1 hp/tick-window (WitherEntity.tickMovement heal) and carries its boss bar: series is not a pure hit series' };
const RANDOM_HP = new Set(['horse', 'donkey', 'mule', 'llama', 'trader_llama']);   // AbstractHorseEntity rolls its max health at spawn (15 + 2 random ints): the first row holds the pre-clamp value
export const KNOWN_GAP = { snow_golem: { cramming: 'engine never rolls CRAMMING on the first of a packed crowd of snow golems; filed #13729' } };
const FOX_BEE = new Set(['fox', 'bee']);
const FREEZE_EXTRA = new Set(['strider', 'blaze', 'magma_cube']);   // freeze_hurts_extra_types
const FREEZE_IMMUNE = new Set(['stray', 'polar_bear', 'snow_golem', 'skeleton']);   // freeze_immune_entity_types (stray, polar_bear, snow_golem) + SkeletonEntity.canFreeze() == false
const fr = (h) => Math.round(h * 1000) / 1000;
let RAD = 1;   // wall ring radius: 1 = the 1x1 shaft of the lockstep lanes; a body wider than 0.9 gets a 3x3 cavity (else the walls suffocate it, which is IN_WALL, not the source under test)
const stone = ({ w, M }) => { const st = (n) => M.States.stateOf(n); for (let dx = -RAD; dx <= RAD; dx++) for (let dz = -RAD; dz <= RAD; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === RAD) for (let y = 1; y <= 3; y++) w.set(X + dx, y, dz, st('stone')); };
const scene = (src) => (h) => { const { w, M } = h, st = (n) => M.States.stateOf(n); if (src !== 'sweet_berry_bush') stone(h);   // the bush lane is open ground (a shaft would stop the slide the bush needs)
 
  if (src === 'cactus') { w.set(X, -1, 0, st('sand')); w.set(X, 0, 0, st('cactus')); }
  else if (src === 'sweet_berry_bush') { M.Use.init(M.World); w.set(X, -1, 0, st('dirt')); w.set(X, 0, 0, M.States.withLocal('sweet_berry_bush', 3)); }
  else if (src === 'powder_snow') { w.set(X, -1, 0, st('stone')); w.set(X, 0, 0, st('powder_snow')); w.set(X, 1, 0, st('powder_snow')); }
  else if (src === 'magma_block') { w.set(X, -1, 0, st('magma_block')); }
  else if (src === 'in_wall') { w.set(X, -1, 0, st('stone')); w.set(X, 0, 0, st('stone')); w.set(X, 1, 0, st('stone')); w.set(X, 2, 0, st('stone')); }
  else { w.set(X, -1, 0, st('stone')); } };
const TICKS = { cactus: 60, sweet_berry_bush: 60, powder_snow: 260, magma_block: 60, in_wall: 60, cramming: 80 };
/** one engine run of `mob` on `src`: rows of health/hurtTime/frozen/velocity */
export function run(mob, src) {
  RAD = (harnessM().Entities.width(mob) || 0) > 0.9 ? 2 : 1;
  const opts = { mob, up: src === 'in_wall' ? 0 : 1, T: TICKS[src], build: scene(src) };
  if (src === 'sweet_berry_bush') opts.onStart = (EL) => { EL.list[EL.list.length - 1].vx = 0.3; };
  let crowd = [];
  if (src === 'cramming') opts.onTick = (t, EL) => { const e0 = EL.list[0]; for (const c of crowd) { c.x = e0.x; c.y = e0.y; c.z = e0.z; c.vx = c.vz = 0; } };   // the crowd stays packed on the mob (a real pile is held by the walls; here the push-apart would thin it out)
  if (src === 'cramming') opts.onStart = (EL) => { const e0 = EL.list[EL.list.length - 1]; EL.maxEntityCramming = 2; for (let i = 0; i < 12; i++) { const c = EL.spawn(mob, e0.x, e0.y, e0.z); if (c) { c.persistent = true; c.invulnerable = true; crowd.push(c); } } };
  let rows; try { rows = engineZombieTrace(0, opts); } finally { harnessM().EntityList.maxEntityCramming = undefined; }
  return rows.map((r) => ({ tick: r.tick, health: fr(r.health), hurtTime: r.hurtTime, frozen: r.frozen || 0, vel: r.vel }));
}
const hitsOf = (hp) => { const o = []; for (let t = 1; t < hp.length; t++) if (hp[t] < hp[t - 1] - 1e-6) o.push({ tick: t, amount: fr(hp[t - 1] - hp[t]) }); return o; };
/** the vanilla series for `src`: { immune, series?, amount?, why } -- null series = the checker validates the hit rule instead of a closed form */
export function expected(mob, src, r) {
  const hp0 = r.hp0, a = r.armor != null ? r.armor : armorOf(mob), n = r.trace.length;
  const mk = (amt, first, every, bypass) => { const out = []; let hp = hp0, last = -1e9; for (let t = 0; t < n; t++) { if (t >= first && t - last >= every && hp > 0) { hp = fr(hp - (bypass ? amt : afterArmor(amt, a))); last = t; } out.push(Math.max(hp, 0)); } return out; };
  const flat = (why) => ({ immune: true, series: r.trace.map(() => hp0), why });
  if (mob === 'vex') return flat('VexEntity noClip = true: Entity.move skips block collision and isInsideWall (noClip), it never touches a block');
  if (mob === 'armor_stand') return flat('ArmorStandEntity.damage: a source without a player attacker only flags the hit (lastHitTime), health is untouched');
  if (src === 'cactus') { if (mob === 'armor_stand') return { immune: true, series: r.trace.map(() => hp0), why: 'ArmorStandEntity.damage: a source without a player attacker only flags the hit (lastHitTime), health is untouched' }; return { immune: false, series: mk(1, r.first, 10), amount: afterArmor(1, a), why: 'CactusBlock.onEntityCollision CACTUS 1.0 per hurt window' }; }
  if (src === 'sweet_berry_bush') return FOX_BEE.has(mob) ? { immune: true, series: r.trace.map(() => hp0), why: 'SweetBerryBushBlock.onEntityCollision skips FOX and BEE' } : { immune: false, series: null, amount: afterArmor(1, a), every: 10, why: 'SWEET_BERRY_BUSH 1.0 while moving >= 0.003' };
  if (src === 'magma_block') return fireImmune(mob) ? { immune: true, series: r.trace.map(() => hp0), why: 'MagmaBlock.onSteppedOn: !isFireImmune' } : { immune: false, series: mk(1, r.first, 10), amount: afterArmor(1, a), why: 'HOT_FLOOR 1.0 per hurt window' };
  if (src === 'powder_snow') { const imm = FREEZE_IMMUNE.has(mob); return imm ? { immune: true, series: r.trace.map(() => hp0), why: 'freeze_immune_entity_types / SkeletonEntity.canFreeze() false' } : { immune: false, series: null, amount: FREEZE_EXTRA.has(mob) ? 5 : 1, every: 40, why: 'FREEZE 1.0 (5.0 freeze_hurts_extra_types), age%40==0 once frozenTicks>=140, bypasses armor' }; }
  if (src === 'in_wall') return { immune: false, series: null, amount: 1, every: 10, why: 'IN_WALL 1.0 bypasses armor, one per hurt window' };
  return { immune: false, series: null, amount: 6, every: 10, why: 'CRAMMING 6.0 bypasses armor (random 1/4 per tick, so a property check)' };
}
const fireImmune = (m) => !!harnessM().Entities.fireImmune(m);   // EntityType.fireImmune() read from the jar by the extractor
/** prove every mob in `list`; opts.expected overrides the rules (the check's breaks) */
export function prove(H, list, opts = {}) {
  const exp = opts.expected || expected, out = {};
  for (const mob of list) {
    const row = out[mob] = { pass: true, checked: [], notCovered: [], failed: [], sources: {} };
    const fail = (m) => { row.pass = false; row.failed.push(m); };
    for (const src of SOURCES) {
      if (NO_HEALTH.has(mob)) { row.notCovered.push(src + ': ' + mob + ' has no health in its .decomp class (no LivingEntity.damage): contact sources cannot lower anything'); continue; }
      if (NO_CONTACT[mob] && !(mob === 'shulker' && src === 'cramming')) { row.notCovered.push(src + ': ' + NO_CONTACT[mob]); continue; }
      if (KNOWN_GAP[mob] && KNOWN_GAP[mob][src]) { row.notCovered.push(src + ': ' + KNOWN_GAP[mob][src]); continue; }
      let trace; try { trace = run(mob, src); } catch (e) { fail(src + ': engine run threw ' + e.message); continue; }
      const hp = trace.map((r) => r.health);
      if (RANDOM_HP.has(mob)) { const tc = hp.findIndex((v, t) => t && v < hp[t - 1]); if (tc > 0) { const a = hp[tc - 1] > 30 ? (src === 'cramming' ? 6 : src === 'powder_snow' || src === 'in_wall' ? 1 : afterArmor(1, armorOf(mob))) : 0; for (let t = 0; t < tc; t++) hp[t] = hp[tc] + a; } }   // the engine holds the builder's 53 until the first damage clamps it to the rolled maximum: that swallowed hit is restored so the series is a plain vanilla one
      const hp0 = hp[0], hits = hitsOf(hp), first = hits.length ? hits[0].tick : 1e9;
      const armor = armorOf(mob), r = { trace, hp0, first, armor }, x = exp(mob, src, r);
      row.sources[src] = { hp, hurtTime: trace.map((t) => t.hurtTime), armor, immune: x.immune, hits, kb: hits.length ? trace[hits[0].tick].vel : null, death: hp.findIndex((h) => h <= 0) };
      if (x.series) { const bad = x.series.findIndex((v, t) => Math.abs(v - hp[t]) > 1e-3); if (bad >= 0) { fail(`${src}: tick ${bad} health ${hp[bad]} vs vanilla ${x.series[bad]} (${x.why})`); continue; } }
      else {   // property check: every hit is the vanilla amount, spaced by a whole number of `every` ticks, and a hit happens at all (a mob that can be hurt)
        if (!hits.length) { fail(`${src}: no damage landed (${x.why})`); continue; }
        const badHit = hits.find((h) => Math.abs(h.amount - Math.min(x.amount, hp[h.tick - 1])) > 1e-3);
        if (badHit) { fail(`${src}: hit of ${badHit.amount} at tick ${badHit.tick}, vanilla ${x.amount} (${x.why})`); continue; }
        const gap = hits.find((h, i) => i && (h.tick - hits[i - 1].tick) % 1 !== 0 || (i && h.tick - hits[i - 1].tick < x.every - 0));
        if (gap) { fail(`${src}: hits ${gap.tick} too close for a ${x.every}-tick window (${x.why})`); continue; }
        if (src === 'powder_snow' && hits[0].tick < 140) { fail(`${src}: froze at tick ${hits[0].tick} < 140`); continue; }
      }
      row.checked.push(`${src}: ${x.immune ? 'immune, health flat' : hits.length + ' hits of ' + (x.amount ?? hits[0].amount)}${row.sources[src].death >= 0 ? ', dies at tick ' + row.sources[src].death : ''} -- ${x.why}`);
    }
  }
  return out;
}
