// #12950: line-by-line .decomp comparison, squid (07zi_squid.js vs SquidEntity.java).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/SquidEntity.java', 'utf8');
const js = fs.readFileSync('src/07zi_squid.js', 'utf8');
export const ROWS = [
  ['1.0F / (this.random.nextFloat() + 1.0F) * 0.2F', /e\.thrustTimerSpeed = 1 \/ \(rfloat\(e\) \+ 1\) \* 0\.2;/],
  ['this.goalSelector.add(0, new SquidEntity.SwimGoal(this))', /gs\.add\(0, 0, new Sq\.SwimGoal\(e\)\)/],
  ['this.goalSelector.add(1, new SquidEntity.EscapeAttackerGoal())', /gs\.add\(1, 0, new Sq\.EscapeAttackerGoal\(e\)\)/],
  ['if ((double)this.thrustTimer > Math.PI * 2)', /if \(e\.thrustTimer > Math\.PI \* 2\)/],
  ['if (this.random.nextInt(10) == 0)', /if \(rint\(e, 10\) === 0\) e\.thrustTimerSpeed/],
  ['MathHelper.sin($$0 * $$0 * (float) Math.PI) * (float) Math.PI * 0.25F', /Math\.sin\(t0 \* t0 \* Math\.PI\) \* Math\.PI \* 0\.25/],
  ['if ((double)$$0 > 0.75)', /if \(t0 > 0\.75\)/],
  ['this.turningSpeed *= 0.8F', /\* 0\.8; \}/],
  ['this.swimVelocityScale *= 0.9F', /\(e\.swimVelocityScale \|\| 0\) \* 0\.9/],
  ['this.turningSpeed *= 0.99F', /\(e\.turningSpeed \|\| 0\) \* 0\.99/],
  ['this.bodyYaw) * 0.1F', /\(e\.yaw \|\| 0\)\) \* 0\.1;/],
  ['(float) Math.PI * this.turningSpeed * 1.5F', /Math\.PI \* e\.turningSpeed \* 1\.5/],
  ['this.tiltAngle) * 0.1F', /\(e\.tiltAngle \|\| 0\)\) \* 0\.1;/],
  ['MathHelper.abs(MathHelper.sin(this.thrustTimer)) * (float) Math.PI * 0.25F', /Math\.abs\(Math\.sin\(e\.thrustTimer\)\) \* Math\.PI \* 0\.25/],
  ['$$3 = 0.05 * (double)', /vy = 0\.05 \* \(lev \+ 1\)/],
  ['$$3 -= 0.08', /vy -= 0\.08/],
  ['this.setVelocity(0.0, $$3 * 0.98F, 0.0)', /e\.vx = 0; e\.vy = vy \* 0\.98; e\.vz = 0;/],
  ['(-90.0F - this.tiltAngle) * 0.02F', /\(-90\.0 - \(e\.tiltAngle \|\| 0\)\) \* 0\.02/],
  ['SquidEntity.this.squaredDistanceTo($$0) < 100.0', /< 100\.0;/],
  ['double $$5 = 3.0;', /var scale = 3\.0;/],
  ['if ($$4 > 5.0)', /if \(len > 5\.0\) scale -= \(len - 5\.0\) \/ 5\.0/],
  ['(float)$$1.x / 20.0F', /Sq\.setSwimmingVector\(e, dx \/ 20, dy \/ 20, dz \/ 20\)/],
  ['$$1 = $$1.subtract(0.0, $$1.y, 0.0)', /if \(air\) dy = 0;/],
  ['this.random.nextFloat() * 0.6 - 0.3', null],
];
ROWS.pop();
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re]) => !ok(j, re, js)).map(r => r[0]);
let breaks = 0;
for (const [j, re] of ROWS) {
  const m = re.exec(js); if (!m) continue;
  if (!ok(j, re, js.split(m[0]).join("BROKEN"))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} squid rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
