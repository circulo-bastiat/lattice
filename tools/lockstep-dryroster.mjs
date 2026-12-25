#!/usr/bin/env node
// lockstep-dryroster -- #13561 (damage dimension, drowning/dry-out half, per roster mob). Companion of lockstep-drownroster (#12329), which
// skips the mobs whose water rule is their own. Here every one of them runs the same engine scene (zombielane: dry stone floor, or a 5-deep pool)
// and the per-tick HEALTH trace must equal a reference built from the .decomp rule, including the vanilla invulnerability gate
// (LivingEntity.damage: timeUntilRegen > 10 -> only amount - lastDamage lands, and only when amount > lastDamage; the hit sets regen 20):
//   WaterCreatureEntity.tickWaterBreathingAir  cod salmon tropical_fish pufferfish squid glow_squid (dry: air-1, at -20 air=0 + DROWN 2.0)
//   AxolotlEntity.tickAir                      same numbers with DRYOUT 2.0 (AI on: baseTick skips it under NoAI)
//   DolphinEntity.tick                         moistness-1 per dry tick, <= 0: DRYOUT 1.0 every tick (the gate makes it every 10th)
//   TurtleEntity                               canBreatheInWater, no dry-out code: nothing on land
//   LivingEntity.tick hurtByWater && isWet     strider blaze snow_golem enderman: DROWN 1.0 every wet tick (+ the generic air drown 2.0)
//   BeeEntity.tickMovement                     ticksInsideWater > 20: DROWN 1.0 every tick (+ the generic air drown 2.0)
//   WitchEntity.tickMovement                   drinks water breathing submerged (15%/tick): no loss
// The real-server half of the same rules is lockstep-fishdry (cod/salmon, 20 salts) and lockstep-drowndamage; knockback of DROWN is none (no attacker).
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url));
const WC = 'cod salmon tropical_fish pufferfish squid glow_squid axolotl'.split(' ');
const POOLHURT = 'strider blaze snow_golem enderman'.split(' ');
const T = 130;
const pool = (h) => { if (h.M.Enderman && h.M.Enderman.init) h.M.Enderman.init(); const water = h.M.States.stateOf('water'); for (let x = -3; x <= 25; x++) for (let z = -1; z <= 1; z++) for (let y = 2; y <= 6; y++) h.w.set(x, y, z, water); };
const run = (mob, kind, patch) => engineZombieTrace(0, { mob, noAI: false, pool: kind !== 'dry', T, build: kind === 'dry' ? undefined : pool,
  extra: (EL, e, t) => { if (t === 0) { e.air = 25; e.squidAir = 25; e.fishAir = 25; if (mob === 'dolphin') e.moistness = 25; if (patch) patch(e); } return null; } });
/** vanilla health reference: events(t) -> [amounts] landing in tick t; returns hp per tick index (0..T-1), stops counting after death */
function reference(hp0, events) {
  let hp = hp0, regen = 0, last = 0; const out = [hp];
  for (let t = 1; t < T; t++) {
    if (regen > 0) regen--;
    for (const a of events(t)) if (hp > 0) {
      if (regen > 10) { if (a > last) { hp -= a - last; last = a; } } else { hp -= a; last = a; regen = 20; }
    }
    out.push(Math.max(hp, 0));
  }
  return out;
}
const airDrown = (air0) => { let air = air0; return (t) => { air--; if (air === -20) { air = 0; return [2]; } return []; }; };
const rule = (mob) => {
  if (mob === 'turtle' || mob === 'witch') return { kind: mob === 'witch' ? 'pool' : 'dry', ev: () => [] , what: 'no loss (' + (mob === 'witch' ? 'drinks water breathing' : 'canBreatheInWater, no dry-out') + ')' };
  if (WC.includes(mob)) return { kind: 'dry', ev: airDrown(25), what: 'dry-out: air 25 -> -20 at tick 45, 2.0, then every 20' };
  if (mob === 'dolphin') { let m = 25; return { kind: 'dry', ev: () => (--m <= 0 ? [1] : []), what: 'dry-out: moistness 25 -> 0 at tick 25, 1.0 through the hurt gate' }; }
  if (POOLHURT.includes(mob)) { const a = airDrown(25); return { kind: 'pool', ev: (t) => [1, ...a(t)], what: 'hurtByWater: DROWN 1.0 per wet tick through the hurt gate, + air drown 2.0 at 45' }; }
  if (mob === 'bee') { const a = airDrown(25); return { kind: 'pool', ev: (t) => [...(t >= 21 ? [1] : []), ...a(t)], what: 'ticksInsideWater > 20: DROWN 1.0, + air drown 2.0 at 45' }; }
  return null;
};
// enderman: DamageSource.DROWN has no attacker -> 9-in-10 random teleport (EndermanEntity.damage), unfaithful past the first hits, so only the first 44 ticks are judged if (hs[t] !== want[t]) return ['tick ' + t + ': engine health ' + hs[t] + ', vanilla ' + want[t]]; if (want[t] <= 0) break; } return []; };
const compare = (mob, r, rf) => { const hs = r.map((x) => x.health), want = reference(hs[0], rf.ev); for (let t = 0; t < (mob === 'enderman' ? 44 : T); t++) { if (hs[t] !== want[t]) return ['tick ' + t + ': engine health ' + hs[t] + ', vanilla ' + want[t]]; if (want[t] <= 0) break; } return []; };
const MOBS = [...WC, 'dolphin', 'turtle', 'witch', ...POOLHURT, 'bee'];
const out = {}; let bad = 0, breaks = 0, n = 0;
for (const m of MOBS) {
  const rf = rule(m); let f; try { f = compare(m, run(m, rf.kind), rf); } catch (e) { f = ['scene: ' + String(e.message).slice(0, 60)]; }
  n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.join('; ')); }
  out[m] = { pass: f.length === 0, checked: ['water/dry damage per tick (health, hurt gate) vs the .decomp rule: ' + rf.what], failed: f };
}
const brk = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
brk(compare('cod', run('cod', 'dry', (e) => { e.air = 26; e.fishAir = 26; }), rule('cod')).length > 0, 'air supply +1');
brk(compare('cod', run('cod', 'dry').map((x) => ({ ...x, health: 3 })), rule('cod')).length > 0, 'engine never dries out');
brk(compare('dolphin', run('dolphin', 'dry'), { ev: () => [2] }).length > 0, 'wrong dolphin dry-out amount');
brk(compare('strider', run('strider', 'pool'), { ev: () => [] }).length > 0, 'water damage missing from the rule');
brk(compare('bee', run('bee', 'pool'), { ev: airDrown(25) }).length > 0, 'bee ticksInsideWater drown missing from the rule');
brk(compare('turtle', run('turtle', 'dry'), rule('cod')).length > 0, 'a turtle judged as a dry-out mob');
brk(Object.keys(out).length === MOBS.length, 'roster coverage');
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-water-roster.json'), JSON.stringify(out));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`dryroster: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
