// #12950: line-by-line .decomp comparison, bee (07zo_bee.js vs BeeEntity.java).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/BeeEntity.java', 'utf8');
const bee = fs.readFileSync('src/07zo_bee.js', 'utf8');
export const ROWS = [
  ['MAX_LIFETIME_AFTER_STINGING = 1200', /Bee\.MAX_LIFETIME_AFTER_STINGING = 1200;/, bee],
  ['FLOWER_NAVIGATION_START_TICKS = 2400', /Bee\.FLOWER_NAV_START_TICKS = 2400;/, bee],
  ['POLLINATION_FAIL_TICKS = 3600', /Bee\.POLLINATION_FAIL_TICKS = 3600;/, bee],
  ['MAX_POLLINATED_CROPS = 10', /Bee\.MAX_POLLINATED_CROPS = 10;/, bee],
  ['NORMAL_DIFFICULTY_STING_POISON_DURATION = 10', /Bee\.NORMAL_POISON_TICKS = 10 \* 20;/, bee],
  ['HARD_DIFFICULTY_STING_POISON_DURATION = 18', /Bee\.HARD_POISON_TICKS = 18 \* 20;/, bee],
  ['TOO_FAR_DISTANCE = 32', /Bee\.TOO_FAR_DISTANCE = 32;/, bee],
  ['.add(EntityAttributes.field_23720, 0.6F)', /Bee\.FLYING_SPEED = 0\.6;/, bee],
  ['MathHelper.nextInt(this.random, 20, 60)', /Bee\.POLLINATE_ROLL_MIN = 20;/, bee],
  ['MathHelper.nextInt(this.random, 20, 60)', /Bee\.POLLINATE_ROLL_MAX = 60;/, bee],
  ['BeeEntity.this.random.nextInt(this.getTickCount(30)) == 0', /Bee\.GROW_CROPS_INTERVAL = 30;/, bee],
  ['field_30300 = 400', /Bee\.POLLINATION_DURATION_TICKS = 400;/, bee],
  ['BeeEntity.this.ticksSincePollination > 2400', /Bee\.FLOWER_NAV_START_TICKS/, bee],
  ['this.random.nextInt(MathHelper.clamp(1200 - this.ticksSinceSting, 1, 1200)) == 0', /Bee\.MAX_LIFETIME_AFTER_STINGING/, bee],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} bee rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
