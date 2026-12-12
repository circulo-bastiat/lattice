// #12950: line-by-line .decomp comparison, axolotl (07zm_axolotl.js vs AxolotlEntity.java).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/AxolotlEntity.java', 'utf8');
const ax = fs.readFileSync('src/07zm_axolotl.js', 'utf8');
const el = fs.readFileSync('src/07i_entitylist.js', 'utf8');
const cb = fs.readFileSync('src/14j_combat.js', 'utf8');
export const ROWS = [
  ['PLAY_DEAD_TICKS = 200', /Ax\.PLAY_DEAD_TICKS = 200;/, ax],
  ['BUFF_RANGE = 20.0', /Ax\.BUFF_RANGE = 20;/, ax],
  ['BLUE_BABY_CHANCE = 1200', /Ax\.BLUE_BABY_CHANCE = 1200;/, ax],
  ['MAX_AIR = 6000', /Ax\.MAX_AIR = 6000;/, ax],
  ['HYDRATION_BY_POTION = 1800', /Ax\.HYDRATE_AIR = 1800;/, ax],
  ['MAX_REGENERATION_BUFF_DURATION = 2400', /Ax\.REGEN_MAX_DURATION = 2400;/, ax],
  ['BUFF_DURATION = 100', /Ax\.REGEN_ADD_DURATION = 100;/, ax],
  ['this.damage(DamageSource.DRYOUT, 2.0F)', /Ax\.DRYOUT_DAMAGE = 2\.0;/, ax],
  ['this.getAir() == -20', /Ax\.DRYOUT_AT = -20;/, ax],
  ['.add(EntityAttributes.field_23716, 14.0)', /MAX_HEALTH 14\.0/, ax],
  ['.add(EntityAttributes.field_23721, 2.0)', /ATTACK_DAMAGE 2\.0/, ax],
  ['$$0.nextInt(1200) == 0', /Ax\.BLUE_BABY_CHANCE = 1200/, ax],
  ['1.5 + (double)$$0.getWidth() * 2.0', /return 1\.5 \+ \(\(t && t\.width\) \|\| 0\.6\) \* 2;/, ax],
  ['this.world.random.nextInt(3) == 0', /if \(Math\.floor\(rand\(\) \* 3\) !== 0\) return false;/, ax],
  ['(float)this.world.random.nextInt(3) < $$1 || $$2 / this.getMaxHealth() < 0.5F', /if \(!\(Math\.floor\(rand\(\) \* 3\) < amount\) && !lowHealth\) return false;/, ax],
  ['getBoundingBox().expand(20.0)', /Math\.abs\(P\.x - e\.x\) > Ax\.BUFF_RANGE \+ 0\.45/, ax],
  ['this.setVelocity(this.getVelocity().multiply(0.9))', /e\.vx \*= 0\.9; e\.vy \*= 0\.9; e\.vz \*= 0\.9;/, ax],
  ['$$1.height * 0.655F', /axolotl: 0\.655/, cb],
  ['this.setBreedingAge(-24000)', /Breed\.setBaby\(e, true\); else e\.growAge = -24000;/, el],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} axolotl rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
