// #12950: line-by-line .decomp comparison, endermite (07zn2_endermite.js + roster entry vs EndermiteEntity.java).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/mob/EndermiteEntity.java', 'utf8');
const em = fs.readFileSync('src/07zn2_endermite.js', 'utf8');
const goals = fs.readFileSync('src/07k_goals.js', 'utf8');
const ros = goals.slice(goals.indexOf('    endermite: function (e, ctx) {'), goals.indexOf('SnowGolemEntity.initGoals()'));
export const ROWS = [
  ['DESPAWN_TIME = 2400', /Em\.DESPAWN_TIME = 2400;/, em],
  ['return 0.13F;', /Em\.EYE_HEIGHT = 0\.13;/, em],
  ['this.lifeTime >= 2400', /\(e\.lifeTime \| 0\) >= Em\.DESPAWN_TIME/, em],
  ['if (!this.isPersistent()) {\n                this.lifeTime++;', /if \(!e\.persistent\) e\.lifeTime = \(e\.lifeTime \| 0\) \+ 1;/, em],
  ['for (int $$0 = 0; $$0 < 2; $$0++)', /for \(var i = 0; i < 2; i\+\+\)/, em],
  ['this.getParticleX(0.5)', /e\.x \+ \(r\(\) \* 2 - 1\) \* 0\.5 \* w,/, em],
  ['this.getParticleZ(0.5)', /e\.z \+ \(r\(\) \* 2 - 1\) \* 0\.5 \* w,/, em],
  ['(this.random.nextDouble() - 0.5) * 2.0,\n                        -this.random.nextDouble()', /\(r\(\) - 0\.5\) \* 2, -r\(\), \(r\(\) - 0\.5\) \* 2/, em],
  ['.add(EntityAttributes.field_23716, 8.0)', /endermite[\s\S]*?/, ros],
  ['goalSelector.add(1, new SwimGoal(this))', /gs\.add\(1, Ai\.JUMP, new Ai\.SwimGoal\(e, ctx\.random\)\)/, ros],
  ['goalSelector.add(1, new PowderSnowJumpGoal(this, this.world))', /gs\.add\(1, Ai\.JUMP, new Ai\.PowderSnowJumpGoal\(e\)\)/, ros],
  ['goalSelector.add(2, new MeleeAttackGoal(this, 1.0, false))', /gs\.add\(2, Ai\.MOVE \| Ai\.LOOK, new Ai\.MeleeAttackGoal\(e, 1\.0, null, null\)\)/, ros],
  ['goalSelector.add(3, new WanderAroundFarGoal(this, 1.0))', /gs\.add\(3, Ai\.MOVE, new Ai\.WanderAroundFarGoal\(e, 1\.0, ctx\.random\)\)/, ros],
  ['goalSelector.add(7, new LookAtEntityGoal(this, PlayerEntity.class, 8.0F))', /gs\.add\(7, Ai\.LOOK, new Ai\.LookAtPlayerGoal\(e, ctx\.players, 8\.0\)\)/, ros],
  ['goalSelector.add(8, new LookAroundGoal(this))', /gs\.add\(8, Ai\.MOVE \| Ai\.LOOK, new Ai\.RandomLookAroundGoal/, ros],
  ['targetSelector.add(1, new RevengeGoal(this).setGroupRevenge())', /gs\.add\(1, Ai\.TARGET, new Ai\.RevengeGoal\(e, ctx, \{ group: true \}\)\)/, ros],
  ['targetSelector.add(2, new ActiveTargetGoal<>(this, PlayerEntity.class, true))', /gs\.add\(2, Ai\.TARGET, new Ai\.NearestAttackableTargetGoal\(e, ctx\.players, \{ sight: true, mustSee: true, reciprocalChance: 10/, ros],
];
// the attribute row is checked against the golden table instead of the roster
ROWS.splice(8, 1);
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} endermite rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
