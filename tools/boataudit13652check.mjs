#!/usr/bin/env node
// boataudit13652check.mjs -- #13652 (AUDIT-B10-R15): BoatEntity.tick/updateVelocity/updatePaddles vs .decomp, headless.
//   - the water-entry branch of updateVelocity returns BEFORE `yawVelocity *= velocityDecay`
//   - removeAllPassengers (ticksUnderwater >= 60) runs before the paddles/move of the same tick
//   - velocityDecay / gravity are the float constants widened to double; updatePaddles uses MathHelper.sin/cos (table)
import { loadEngine } from './loadsrc.mjs';
console.log('boataudit13652check -- #13652: BoatEntity yaw damping / passenger removal order / float + table math');

function scenarios(patch) {
  const fails = []; let n = 0;
  const ok = (c, m) => { n++; if (!c) fails.push(m); return c; };
  const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js', '07h_entities.js', '07i_entitylist.js', '14b_physics.js', '07k_goals.js', '07zzt_boat.js'], dom: false, patch });
  const Bt = M.Boat, F = Math.fround;
  const mk = () => { const e = { type: 'boat', x: 0.5, y: 5, z: 0.5, width: 1.375, height: 0.5625, vx: 0, vy: 0, vz: 0 }; Bt.init(e, {}); return e; };

  // 1. water entry: lastLocation IN_AIR -> IN_WATER returns early; yawVelocity untouched, no gravity, vy zeroed
  let e = mk(); e.yawVelocity = 8; e.vy = -0.3; e.lastLocation = Bt.IN_AIR; e.location = Bt.IN_WATER; e.waterLevel = 5.5;
  Bt.waterLevelAbove = () => 5;
  Bt.updateVelocity(e);
  ok(e.yawVelocity === 8, 'water-entry branch keeps yawVelocity (got ' + e.yawVelocity + ')');
  ok(e.vy === 0 && e.location === Bt.IN_WATER, 'water-entry branch zeroes vy');
  // 2. the normal branch damps yawVelocity by the FLOAT decay, gravity is float -0.04
  e = mk(); e.yawVelocity = 8; e.lastLocation = Bt.IN_AIR; e.location = Bt.IN_AIR;
  Bt.updateVelocity(e);
  ok(e.velocityDecay === F(0.9), 'IN_AIR decay is (float)0.9');
  ok(e.yawVelocity === F(8 * F(0.9)), 'IN_AIR damps yawVelocity');
  ok(e.vy === F(-0.04), 'gravity is (double)-0.04F (' + e.vy + ')');
  // 3. paddles use the sine TABLE
  e = mk(); e.passengers = [{ isPlayer: true }]; e.yawDeg = 30; e.pressingForward = true;
  Bt.updatePaddles(e);
  const a = F(0.04), yr = F(F(30) * F(Math.PI / 180));
  const sx = M.sineIdx(F(F(-yr) * F(10430.378)) | 0), cz = M.sineIdx(F(F(yr * F(10430.378)) + 16384) | 0);
  ok(e.vx === F(sx * a) && e.vz === F(cz * a), 'paddle push uses MathHelper.sin/cos table');
  // 4. removeAllPassengers precedes updatePaddles within the tick (a rider pressing right at tick 60 gets no yaw push)
  M.Physics.blockAt = () => 0; M.Physics.move = () => {};
  e = mk(); e.passengers = [{ isPlayer: true, vehicle: e }]; e.pressingRight = true; e.ticksUnderwater = 59;
  Bt.checkLocation = () => Bt.UNDER_WATER;
  Bt.tick(e);
  ok(e.passengers.length === 0, 'rider removed at 60 ticks underwater');
  ok(e.yawVelocity === 0, 'no paddle yaw push after the removal (got ' + e.yawVelocity + ')');
  // 5. canAddPassenger is the EYE test: hull location UNDER_WATER with the eye dry still admits; dry-hull location with eye in water refuses
  M.Physics.blockAt = () => 0;
  e = mk(); e.location = Bt.UNDER_WATER;
  ok(Bt.canAddPassenger(e) === true, 'eye dry: canAddPassenger even when location is UNDER_WATER');
  M.Physics.blockAt = () => 1; M.States.waterIn = new Uint8Array(4).fill(1); M.Weather = { fluidHeight: () => 1 };
  e = mk(); e.location = Bt.IN_WATER;
  ok(Bt.canAddPassenger(e) === false, 'eye in water: canAddPassenger refused');
  M.Physics.blockAt = () => 0;
  // 6. animal riders with two passengers: bodyYaw/headYaw +90 (even id) / +270 (odd id)
  e = mk(); const a1 = { id: 2, isAnimal: true, yawDeg: 0 }, a2 = { id: 3, isAnimal: true, yawDeg: 0 };
  e.passengers = [a1, a2]; a1.vehicle = a2.vehicle = e;
  Bt.updatePassengerPosition(e, a1); Bt.updatePassengerPosition(e, a2);
  ok(a1.bodyYawDeg === 90 && a1.headYawDeg === 90, 'even-id animal +90 (' + a1.bodyYawDeg + ')');
  ok(a2.bodyYawDeg === 270 && a2.headYawDeg === 270, 'odd-id animal +270 (' + a2.bodyYawDeg + ')');
  // 7. entity loop: a free small mob auto-rides a player-less boat; a boat-level pushAwayFrom shoves a non-boat at/below the floor
  const mob = { type: 'pig', id: 4, x: 0.5, y: 5, z: 0.5, width: 0.9, height: 0.9, maxHealth: 10, vx: 0, vz: 0, isAnimal: true };
  M.EntityList.list = [mob]; e = mk(); mob.x = 0.9;
  Bt.entityLoop(e);
  ok(e.passengers.indexOf(mob) >= 0 && mob.vehicle === e, 'a free pig auto-rides the boat');
  const big = { type: 'iron_golem', id: 5, x: 0.9, y: 5, z: 0.5, width: 1.4, height: 2.7, maxHealth: 100, vx: 0, vz: 0 };
  M.EntityList.list = [big]; e = mk(); e.x = 0.5; e.passengers = [];
  Bt.entityLoop(e);
  ok(e.passengers.length === 0 && big.vx !== 0, 'a wide mob is pushed, not boarded (vx=' + big.vx + ')');
  return { fails, n };
}
const base = scenarios(null);
const fails = base.fails.slice(); let breaks = 0;
const BREAKS = [
  ['yaw damped on water entry', "e.vy = 0; e.fallVelocity = 0; e.location = Bt.IN_WATER;", "e.vy = 0; e.fallVelocity = 0; e.location = Bt.IN_WATER; e.yawVelocity = F32(e.yawVelocity * e.velocityDecay);"],
  ['double decay', 'else if (L === Bt.IN_AIR) e.velocityDecay = F32(0.9);', 'else if (L === Bt.IN_AIR) e.velocityDecay = 0.9;'],
  ['double gravity', 'F32(-0.04)', '-0.04'],
  ['Math.sin paddles', 'F32(mSin(F32(F32(-e.yawDeg) * F32(DEG))) * a)', 'F32(Math.sin(F32(F32(-e.yawDeg) * F32(DEG))) * a)'],
  ['removal after move', "if (e.ticksUnderwater >= 60 && e.passengers.length) { e.passengers.forEach(function (p) { p.vehicle = null; }); e.passengers.length = 0; }\n", "\n"],
  ['eye test replaced by location', '!Bt.eyeSubmerged(e)', 'e.location !== Bt.UNDER_WATER'],
  ['no animal yaw', "var q = (p.id | 0) % 2 === 0 ? 90 : 270;", "var q = 0;"],
  ['no width gate', "Ph.W) < (e.width || 1.375)", "Ph.W) < 99"],
];
for (const [label, a, b] of BREAKS) {
  let matched = true;
  const patch = (f, src) => { if (f !== '07zzt_boat.js') return src; if (!src.includes(a)) matched = false; return src.split(a).join(b); };
  let r; try { r = scenarios(patch); } catch (err) { r = { fails: ['threw: ' + err.message] }; }
  if (!matched) { fails.push('anti-vacuity: the edit for "' + label + '" matched nothing'); continue; }
  if (r.fails.length) { breaks++; console.log('   ✓ break caught: ' + label); } else fails.push('anti-vacuity: breaking "' + label + '" went unnoticed');
}
if (fails.length) { console.log('FAIL'); for (const f of fails) console.log('  ✗ ' + f); process.exit(1); }
console.log('boataudit13652check: ' + base.n + ' assertions, 0 failures, ' + breaks + ' breaks caught');
