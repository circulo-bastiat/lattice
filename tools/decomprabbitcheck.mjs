// #12950: line-by-line .decomp comparison, rabbit (07zh_rabbit.js vs RabbitEntity.java).
// Each row pairs a literal in the vanilla source with the engine literal that must carry the same number.
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/RabbitEntity.java', 'utf8');
const js = fs.readFileSync('src/07zh_rabbit.js', 'utf8');
const data = fs.readFileSync('src/19_data.gen.js', 'utf8');
export const ROWS = [
  ['super($$0, 0.7F, 16)', /Rb\.EAT_SPEED = 0\.7;/, js],
  ['super($$0, 0.7F, 16)', /Rb\.EAT_RANGE = 16;/, js],
  ['this.rabbit.moreCarrotTicks = 40', /Rb\.MORE_CARROT_TICKS = 40;/, js],
  ['WHITE_SPOTTED_TYPE = 3', /WHITE_SPOTTED: 3/, js],
  ['GOLD_TYPE = 4', /GOLD: 4/, js],
  ['SALT_TYPE = 5', /SALT: 5/, js],
  ['KILLER_BUNNY_TYPE = 99', /KILLER_BUNNY: 99/, js],
  ['return $$2 < 80 ? 1 : 3', /roll < 80 \? Rb\.TYPE\.WHITE : Rb\.TYPE\.WHITE_SPOTTED/, js],
  ['return $$2 < 50 ? 0 : ($$2 < 90 ? 5 : 2)', /roll < 50 \? Rb\.TYPE\.BROWN : \(roll < 90 \? Rb\.TYPE\.SALT : Rb\.TYPE\.BLACK\)/, js],
  ['this.getAttributeInstance(EntityAttributes.field_23724).setBaseValue(8.0)', /e\.attackDamage = 8\.0;/, js],
  ['this.squaredDistanceTo($$0) < 16.0', /\(t\.y - e\.y\) \* \(t\.y - e\.y\) < 16\)/, js],
  ['$$3 = 1.5', /if \(e\.inWater\) speed = 1\.5;/, js],
  ['this.moveControl.getSpeed() < 2.2', /getSpeed\(\) < 2\.2 \? 10 : 1/, js],
  ['this.ticksUntilJump = 10', /getSpeed\(\) < 2\.2 \? 10 : 1/, js],
  ['this.jumpDuration = 10', /e\.rabbitJumpDuration = 10;/, js],
  ['this.moreCarrotTicks - this.random.nextInt(3)', /e\.moreCarrotTicks - ri\(e, 3\)/, js],
  ['this.moveControl.getSpeed() <= 0.6 ? 0.2F : 0.3F', /\(e\.moveMod \|\| 0\) <= 0\.6 \? 0\.2 : 0\.3/, js],
  ['return 0.5F', /return 0\.5;\s*\n\s*if \(e\.navigating/, js],
  ['$$1 < 0.01', /e\.vz \* e\.vz < 0\.01/, js],
  ['this.updateVelocity(0.1F, new Vec3d(0.0, 0.0, 1.0))', /e\.vx \+= Math\.sin\(e\.yaw\) \* 0\.1;/, js],
  ['* 0.8F)', /\* 0\.2 \+ 1\.0\) \* 0\.8\)/, js],
  ['add(EntityAttributes.field_23716, 3.0)', /"rabbit":\{"hp":3,/, data],
  ['add(EntityAttributes.field_23719, 0.3F)', /"rabbit":\{"hp":3,"speed":0\.3000000/, data],
];
const ok = (j, re, src) => java.includes(j) && re.test(src);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.replace(m[0], 'BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} rabbit rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
