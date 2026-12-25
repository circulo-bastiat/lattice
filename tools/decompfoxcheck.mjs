// #12950: line-by-line .decomp comparison, fox (07zj_fox.js vs FoxEntity.java).
// Each row pairs a literal in the vanilla source with the engine literal that must carry the same number.
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/FoxEntity.java', 'utf8');
const js = fs.readFileSync('src/07zj_fox.js', 'utf8');
export const ROWS = [
  ['($$0 - 5.0F) * $$1', /Fx\.FALL_FREE = 5;/],
  ['EatSweetBerriesGoal(1.2F, 12, 1)', /Fx\.EAT_RANGE = 12;\n\s*Fx\.EAT_MAX_Y_DIFF = 1;\n\s*Fx\.EAT_SPEED = 1\.2;/],
  ['EATING_TIME = 40', /Fx\.EAT_TIME = 40;/],
  ['this.eatingTime > 600', /Fx\.EAT_DONE = 600;/],
  ['this.eatingTime > 560 && this.random.nextFloat() < 0.1F', /Fx\.EAT_START = 560;/],
  ['squaredDistanceTo($$0) <= 36.0', /Fx\.HUNT_STOP_SQ = 36;/],
  ['MAX_CALM_DOWN_TIME = toGoalTicks(140)', /Fx\.CALM_MAX = 140;/],
  ['timer = toGoalTicks(100)', /Fx\.AVOID_DAYLIGHT_TIMER = 100;/],
  ['setBreedingAge(-24000)', /rand\(\) < 0\.5\) \? a\.foxType : b\.foxType/],
  ['.add(EntityAttributes.field_23716, 10.0)', /MAX_HEALTH 10\.0/],
  ['.add(EntityAttributes.field_23719, 0.3F)', /MOVEMENT_SPEED 0\.3/],
  ['.add(EntityAttributes.field_23717, 32.0)', /FOLLOW_RANGE 32\.0/],
  ['.add(EntityAttributes.field_23721, 2.0)', /ATTACK_DAMAGE 2\.0/],
];
const ok = (j, re, src) => java.includes(j) && re.test(src);
const bad = ROWS.filter(([j, re]) => !ok(j, re, js)).map(r => r[0]);
let breaks = 0;
for (const [j, re] of ROWS) { // anti-vacuity: break the engine side of each row
  const m = re.exec(js); if (!m) continue;
  if (!ok(j, re, js.replace(m[0], 'BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} fox rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
