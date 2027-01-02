// #12864: .decomp comparison, zombie core constants (ZombieEntity.java vs 07zk_undead.js).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/mob/ZombieEntity.java', 'utf8');
const el = fs.readFileSync('src/07i_entitylist.js', 'utf8');
const js = fs.readFileSync('src/07zk_undead.js', 'utf8');
export const ROWS = [
  ['.add(EntityAttributes.field_23717, 35.0)', /var follow = attrs && attrs\.follow \? attrs\.follow : 35;/],
  ['this.inWaterTime >= 600', /Undead\.WATER_SUBMERGE_TICKS = 600;/],
  ['this.setTicksUntilWaterConversion(300)', /Undead\.WATER_CONVERT_COUNTDOWN_TICKS = 300;/],
  ['for (int $$8 = 0; $$8 < 50; $$8++)', /Undead\.REINFORCE_TRIES = 50;/],
  ['MathHelper.nextInt(this.random, 7, 40)', /Undead\.REINFORCE_MIN = 7; Undead\.REINFORCE_MAX = 40;/],
  ['"Zombie reinforcement caller charge", -0.05F', /Undead\.REINFORCE_CHARGE = -0\.05;/],
  ['this.random.nextFloat() < 0.55F * $$5', /0\.55 \* diff/, el],
  ['this.shouldBreakDoors() && this.random.nextFloat() < $$5 * 0.1F', /rnd\(\) < clamped \* 0\.1;/],
  ['this.playSound(this.getStepSound(), 0.15F, 1.0F)', /Undead\.STEP_VOLUME = 0\.15;/],
  ['return this.isBaby() ? 0.93F : 1.74F;', /1\.74\/0\.93/],
  ['(double)$$0.getRandom().nextFloat() < 0.05', /Undead\.CHICKEN_JOCKEY_ROLL_CHANCE = 0\.05;/],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, f]) => !ok(j, re, f || js)).map(r => r[0]);
let breaks = 0;
for (const [j, re, f] of ROWS) {
  const src = f || js;
  const m = re.exec(src); if (!m) continue;
  if (!ok(j, re, src.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} undead rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
