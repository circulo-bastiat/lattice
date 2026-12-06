// #13434: .decomp comparison, LookAtEntityGoal / LookAroundGoal / WanderAroundGoal vs src/07k_goals.js.
import fs from 'fs';
const G = 'net/minecraft/entity/ai/goal/';
const J = n => fs.readFileSync('.decomp/' + G + n + '.java', 'utf8');
const look = J('LookAtEntityGoal'), around = J('LookAroundGoal'), wander = J('WanderAroundGoal');
const src = fs.readFileSync('src/07k_goals.js', 'utf8');
export const ROWS = [
  [look, 'if (this.mob.getRandom().nextFloat() >= this.chance)', /\(rand\.nextFloat \? rand\.nextFloat\(\) : rand\(\)\) >= chance\) return false/],
  [look, 'this(', /chance = \(chance === undefined\) \? 0\.02 : chance/],
  [look, 'this.mob.squaredDistanceTo(this.target) > (double)(this.range * this.range) ? false : this.lookTime > 0', /var fx = target\.x - e\.x, fy = target\.y - e\.y, fz = target\.z - e\.z;[^\n]*\n\s*return fx \* fx \+ fy \* fy \+ fz \* fz <= look \* look && lookTime > 0/],
  [look, 'this.lookTime = this.getTickCount(40 + this.mob.getRandom().nextInt(40));', /lookTime = 40 \+ Ai\.nextIntOf\(e, rand, 40\)/],
  [look, 'if (this.target.isAlive()) {', /if \(!target \|\| target\.dead \|\| target\.removed\) return;[^\n]*\n\s*lookTime--;/],
  [around, 'return this.mob.getRandom().nextFloat() < 0.02F;', /rand\.nextFloat \? rand\.nextFloat\(\) : rand\(\)\) < 0\.02;/],
  [around, 'return this.lookTime >= 0;', /canContinueToUse = function \(\) \{ return lookTime >= 0; \}/],
  [around, 'this.lookTime = 20 + this.mob.getRandom().nextInt(20);', /lookTime = 20 \+ Ai\.nextIntOf\(e, rand, 20\)/],
  [wander, 'public static final int DEFAULT_CHANCE = 120;', /Ai\.nextIntOf\(e, rand, chance \|\| 120\) === 0/],
  [wander, 'this.mob.getDespawnCounter() >= 100', /\(e\.despawnCounter \| 0\) >= 100\) return false/],
];
const ok = (j, d, re, s) => j.includes(d) && re.test(s);
const bad = ROWS.filter(([j, d, re]) => !ok(j, d, re, src)).map(r => r[1]);
let breaks = 0;
for (const [j, d, re] of ROWS) {
  const m = re.exec(src); if (!m) continue;
  if (!ok(j, d, re, src.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} look/wander goal rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
