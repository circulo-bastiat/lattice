// #14007: .decomp comparison, fish (FishEntity/SchoolingFishEntity/Pufferfish/Salmon) + fox (FoxEntity) literals vs src/07zj_fish.js, 07zj_fox.js.
import fs from 'fs';
const D = '.decomp/net/minecraft/entity/passive/';
const java = fs.readFileSync('.decomp/net/minecraft/entity/ai/goal/FollowGroupLeaderGoal.java', 'utf8') + ['FishEntity', 'SchoolingFishEntity', 'PufferfishEntity', 'SalmonEntity', 'FoxEntity'].map(n => fs.readFileSync(D + n + '.java', 'utf8')).join('\n');
const goals = fs.readFileSync('src/07k_goals.js', 'utf8');
const fish = fs.readFileSync('src/07zj_fish.js', 'utf8'), fox = fs.readFileSync('src/07zj_fox.js', 'utf8');
export const ROWS = [
  ['new EscapeDangerGoal(this, 1.25)', /navStart\(e, tx, ty, tz, 1\.25\)/, fish],
  ['PlayerEntity.class, 8.0F, 1.6, 1.4', /navStart\(e, t\.x, t\.y, t\.z, 1\.6\)[\s\S]*dx \* dx \+ dy \* dy \+ dz \* dz < 49\) \? 1\.4 : 1\.6/, fish],
  ['super($$0, 1.0, 40)', /rint\(40\) !== 0/, fish],
  ['this.setVelocity(this.getVelocity().multiply(0.9))', /e\.vx \*= 0\.9; e\.vy = \(e\.vy \|\| 0\) \* 0\.9; e\.vz \*= 0\.9;/, fish],
  ['add(0.0, -0.005, 0.0)', /e\.vy -= 0\.005;/, fish],
  ['add(0.0, 0.005, 0.0)', /e\.vy = \(e\.vy \|\| 0\) \+ 0\.005/, fish],
  ['MathHelper.lerp(0.125F', /\* 0\.125;/, fish],
  ['($$2 / $$4) * 0.1', /dist\) \* 0\.1;/, fish],
  ['add(0.0, -0.005', /!e\.target/, fish],
  ['0.4F', /e\.vy = \(e\.vy \|\| 0\) \+ 0\.4;/, fish],
  ['<= 121.0', /<= 121;/, fish],
  ['nextInt(200) == 1', /rint\(200\) === 1/, fish],
  ['200 + $$0.getRandom().nextInt(200) % 20', /200 \+ rint\(200\) % 20/, fish],
  ['expand(8.0, 8.0, 8.0)', /8 \+ \(\(e\.width/, fish],
  ['return 5;', /'salmon' \? 5 : 8/, fish],
  ['return 8;', /'salmon' \? 5 : 8/, fish],
  ['this.inflateTicks > 40', /e\.inflateTicks > 40/, fish],
  ['this.deflateTicks > 60', /e\.deflateTicks > 60/, fish],
  ['this.deflateTicks > 100', /e\.deflateTicks > 100/, fish],
  ['60 * $$1, 0', /60 \* e\.puffState, 0/, fish],
  ['(float)(1 + $$1)', /dmg = 1 \+ e\.puffState/, fish],
  ['expand(2.0)', /touchesExpanded\(e, o, 2\.0\)/, fish],
  ['expand(0.3)', /touchesExpanded\(e, o, 0\.3\)/, fish],
  ['return 0.5F;', /s === 0 \? 0\.5 : \(s === 1 \? 0\.7 : 1\.0\)/, fish],
  ['return 0.7F;', /s === 0 \? 0\.5 : \(s === 1 \? 0\.7 : 1\.0\)/, fish],
  ['Math.min($$0.getInt("PuffState"), 2)', /Math\.min\(opts\.puffState \| 0, 2\)/, fish],
  ['this.eatingTime > 600', /Fx\.EAT_DONE = 600;/, fox],
  ['this.eatingTime > 560', /Fx\.EAT_START = 560;/, fox],
  ['this.random.nextFloat() < 0.1F', /r\(\) < 0\.1\)/, fox],
  ['this.random.nextFloat() < 0.05F', /< 0\.05\)/, fox],
  ['this.random.nextFloat() < 0.2F', /r\(\) < 0\.2\)\) return null;/, fox],
  ['$$1 < 0.05F', /f < 0\.05\) name = 'emerald'/, fox],
  ['$$1 < 0.2F', /f < 0\.2\) name = 'egg'/, fox],
  ['$$1 < 0.4F', /f < 0\.4\) name = r\(\) < 0\.5/, fox],
  ['setPickupDelay(40)', /Fx\.SPIT_DELAY = 40;/, fox],
  ['getY() + 1.0', /e\.y \+ 1\.0/, fox],
  ['getRotationVector().x', /Math\.sin\(yaw\) \* cp/, fox],
  ['getRotationVector().z', /Math\.cos\(yaw\) \* cp/, fox],
  ['this.world.random.nextFloat() < 0.2F', /e\.walking && r\(\) < 0\.2/, fox],
  ['this.extraRollingHeight > 3.0F', /Math\.min\(15, /, fox],
  ['ceil(($$0 - 5.0F) * $$1)', /Fx\.FALL_FREE = 5;/, fox],
  ['$$0.getType() == EntityType.field_28315 || $$0.getGroup() != EntityGroup.AQUATIC', /other\.type === 'axolotl' \|\| !isAquaticType/, fish],
  ['expand(8.0, 8.0, 8.0)', /Fx\.PICKUP_RANGE = 8;/, fox],
  ['startMovingTo($$0.get(0), 1.2F)', /Ai_stepToward\(e, \{ x: it\.x, y: it\.y, z: it\.z \}, 1\.2\)/, fox],
  ['nextInt(toGoalTicks(10)) != 0', /ctx\.random\(\) \* 5\) : ri\(e, 5\)\) !== 0/, fox],
  ['add(3, new FoxEntity.MateGoal(1.0))', /new Fx\.MateGoal\(e, 1\.0, animals/, goals],
  ['add(9, new FoxEntity.GoToVillageGoal(32, 200))', /gs\.add\(9, Ai\.MOVE, new Fx\.GoToVillageGoal/, goals],
  ['super(FoxEntity.this, $$1)', /Math\.floor\(\(200 \+ 1\) \/ 2\)/, fox],
  ['FoxEntity.this.stopActions();\n            super.start();', /Fx\.stopActions\(e\); idx = 1;/, fox],
  ['((FoxEntity)this.mate).stopActions();', /Fx\.stopActions\(e\.breedTarget\)/, fox],
  ['super(FoxEntity.this, $$0, 10, $$1, $$2, $$3)', /Math\.floor\(rand\(\) \* 10\) !== 0/, fox],
];
const ok = (j, re, src) => java.includes(j) && re.test(src);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} fish/fox rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
