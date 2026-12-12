// #12950: line-by-line .decomp comparison, snow golem (07zq_snowgolem.js + goal roster + combat vs SnowGolemEntity.java).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/SnowGolemEntity.java', 'utf8');
const js = fs.readFileSync('src/07zq_snowgolem.js', 'utf8');
const goals = fs.readFileSync('src/07k_goals.js', 'utf8');
const sg = goals.slice(goals.indexOf('snow_golem: function (e, ctx)'), goals.indexOf('loop/phantom --'));
const cb = fs.readFileSync('src/14j_combat.js', 'utf8');
const data = fs.readFileSync('src/19_data.gen.js', 'utf8');
export const ROWS = [
  ['new ProjectileAttackGoal(this, 1.25, 20, 10.0F)', /ProjectileAttackGoal\(e, 1\.25, 20, 20, 10\.0, ctx\.onSnowballThrow\)/, sg],
  ['new WanderAroundFarGoal(this, 1.0, 1.0000001E-5F)', /WanderAroundFarGoal\(e, 1\.0, ctx\.random, 1\.0000001E-5\)/, sg],
  ['new LookAtEntityGoal(this, PlayerEntity.class, 6.0F)', /LookAtPlayerGoal\(e, ctx\.players, 6\.0\)/, sg],
  ['new ActiveTargetGoal<>(this, MobEntity.class, 10, true, false', /reciprocalChance: 10/, sg],
  ['.add(EntityAttributes.field_23716, 4.0)', /"snow_golem":\{"hp":4,/, data],
  ['.add(EntityAttributes.field_23719, 0.2F)', /"snow_golem":\{"hp":4,"speed":0\.2000000/, data],
  ['private static final float EYE_HEIGHT = 1.7F', /SG\.EYE_HEIGHT = 1\.7;/, js],
  ['this.damage(DamageSource.ON_FIRE, 1.0F)', /SG\.FIRE_DAMAGE = 1;/, js],
  ['($$6 % 2 * 2 - 1) * 0.25F', /SNOW_PLACE_OFFSETS = \[\[-0\.25, -0\.25\], \[0\.25, -0\.25\], \[-0\.25, 0\.25\], \[0\.25, 0\.25\]\]/, js],
  ['for (int $$6 = 0; $$6 < 4; $$6++)', /for \(var k = 0; k < 4; k\+\+\)/, js],
  ['$$0.getEyeY() - 1.1F', /eyeHeightOf\(target\) - 1\.1\)/, cb],
  ['* 0.2F;', /Cb\.ARROW_ARC = Math\.fround\(0\.2\);/, cb],
  ['$$2.setVelocity($$4, $$5 + $$7, $$6, 1.6F, 12.0F)', /Cb\.SNOWBALL_UNCERTAINTY = 12;/, cb],
  ['0.4F / (this.getRandom().nextFloat() * 0.4F + 0.8F)', /0\.4 \/ \(\(rnd \|\| NS\.fbRand\)\(\) \* 0\.4 \+ 0\.8\)/, js],
  ['this.dropStack(new ItemStack(Items.CARVED_PUMPKIN), 1.7F)', /dropStack\(e\.x, e\.y \+ 1\.7, e\.z/, js],
];
const ok = (j, re, src) => java.includes(j) && re.test(src);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.replace(m[0], "BROKEN"))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} snow golem rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
