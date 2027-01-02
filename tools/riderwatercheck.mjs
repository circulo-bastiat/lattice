#!/usr/bin/env node
// riderwatercheck.mjs -- #14918: a submerged mob rider is dismounted only when the vehicle cannot be
// ridden in water (LivingEntity.baseTick; SkeletonHorseEntity.canBeRiddenInWater = true).
import { loadEngine } from './loadsrc.mjs';
const MCL = loadEngine({ extra: ['07s_raid.js'], dom: false });
const Rd = MCL.Raid;
function run() {
  const bad = [];
  const ride = (type, wet, bubble) => {
    const v = { type, x: 0, y: 60, z: 0, height: 1.6 }, r = { type: 'skeleton', x: 0, y: 0, z: 0 };
    Rd.startRiding(r, v);
    r.eyeInWater = wet; r.eyeInBubble = bubble;
    const still = Rd.tickPassenger(r);
    return still && r.vehicle === v;
  };
  const want = (label, got, exp) => { if (got !== exp) bad.push(`${label}: riding=${got}, want ${exp}`); };
  want('skeleton_horse underwater', ride('skeleton_horse', true), true);
  for (const t of ['boat', 'minecart']) want(t + ' underwater', ride(t, true), true);
  for (const t of ['zombie_horse', 'spider', 'ravager', 'chicken']) want(t + ' underwater', ride(t, true), false);
  want('spider dry', ride('spider', false), true);
  want('spider in a bubble column', ride('spider', true, true), true);
  return bad;
}
const fails = run();
let breaks = 0;
const real = Rd.canBeRiddenInWater;
for (const broken of [() => false, () => true]) {
  Rd.canBeRiddenInWater = broken;
  if (run().length) breaks++; else fails.push('anti-vacuity: a constant canBeRiddenInWater was not caught');
}
Rd.canBeRiddenInWater = real;
for (const f of fails) console.log('  x ' + f);
console.log(`riderwatercheck: ${fails.length ? 'FAIL' : 'PASS'}, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
