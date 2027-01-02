// #12950: line-by-line .decomp comparison, silverfish (07zn_silverfish.js + roster entry vs SilverfishEntity.java).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/mob/SilverfishEntity.java', 'utf8');
const sf = fs.readFileSync('src/07zn_silverfish.js', 'utf8');
const spawn = fs.readFileSync('src/07l_spawn.js', 'utf8');
const goals = fs.readFileSync('src/07k_goals.js', 'utf8');
const a = goals.indexOf('    silverfish: function (e, ctx) {');
const ros = goals.slice(a, goals.indexOf('    endermite: function (e, ctx) {', a));
export const ROWS = [
  ['getTickCount(20)', /SF\.CALL_FOR_HELP_DELAY = 20;/, sf],
  ['$$3 <= 5 && $$3 >= -5', /dy -5\.\.5/, sf],
  ['$$4 <= 10 && $$4 >= -10', /dx\/dz -10\.\.10/, sf],
  ['$$1.nextBoolean()', /if \(rand\(\) < 0\.5\) return;/, sf],
  ['nextInt(toGoalTicks(10)) == 0', /mobGriefing\(\) && rand\(\) < 0\.1/, sf],
  ['super($$0, 1.0, 10)', /new SF\.WanderAndInfestGoal\(e, 1\.0, ctx\)/, ros],
  ['InfestedBlock.isInfestable($$1.getBlockState($$0.method_10074())) ? 10.0F', /SF\.isInfestable\(SR\.name\(st\)\) \? 10 : 0/, sf],
  ['getClosestPlayer((double)$$3.getX() + 0.5, (double)$$3.getY() + 0.5, (double)$$3.getZ() + 0.5, 5.0, true)', /Spawn\.RULES\.silverfish = Spawn\.RULES\.endermite[\s\S]*?return noPlayerWithin5\(x, y, z\);/, spawn],
  ['goalSelector.add(1, new SwimGoal(this))', /gs\.add\(1, Ai\.JUMP, new Ai\.SwimGoal\(e, ctx\.random\)\)/, ros],
  ['goalSelector.add(1, new PowderSnowJumpGoal(this, this.world))', /gs\.add\(1, Ai\.JUMP, new Ai\.PowderSnowJumpGoal\(e\)\)/, ros],
  ['goalSelector.add(3, this.callForHelpGoal)', /gs\.add\(3, 0, cfh\)/, ros],
  ['goalSelector.add(4, new MeleeAttackGoal(this, 1.0, false))', /gs\.add\(4, Ai\.MOVE \| Ai\.LOOK, new Ai\.MeleeAttackGoal\(e, 1\.0, null, null\)\)/, ros],
  ['goalSelector.add(5, new SilverfishEntity.WanderAndInfestGoal(this))', /gs\.add\(5, Ai\.MOVE, new SF\.WanderAndInfestGoal/, ros],
  ['targetSelector.add(1, new RevengeGoal(this).setGroupRevenge())', /gs\.add\(1, Ai\.TARGET, new Ai\.RevengeGoal\(e, ctx, \{ group: true \}\)\)/, ros],
  ['targetSelector.add(2, new ActiveTargetGoal<>(this, PlayerEntity.class, true))', /gs\.add\(2, Ai\.TARGET, new Ai\.NearestAttackableTargetGoal\(e, ctx\.players, \{ sight: true, mustSee: true, reciprocalChance: 10/, ros],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} silverfish rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
