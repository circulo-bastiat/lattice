// #12950: line-by-line .decomp comparison, polar bear (07zj_polarbear.js vs PolarBearEntity.java).
// Each row pairs a literal in the vanilla source with the engine literal that must carry the same number.
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/PolarBearEntity.java', 'utf8');
const js = fs.readFileSync('src/07zj_polarbear.js', 'utf8');
const data = fs.readFileSync('src/19_data.gen.js', 'utf8');
export const ROWS = [
  ['field_30352 = 6.0F', /Pb\.WARNING_MAX = 6\.0;/, js],
  ['this.warningSoundCooldown = 40', /Pb\.WARNING_SOUND_COOLDOWN = 40;/, js],
  ['super(PolarBearEntity.this, 1.25, true)', /Pb\.MELEE_SPEED = 1\.25;/, js],
  ['super(PolarBearEntity.this, 2.0)', /Pb\.ESCAPE_SPEED = 2\.0;/, js],
  ['.expand(8.0, 4.0, 8.0)', /Pb\.PROTECT_BOX = \{ dx: 8\.0, dy: 4\.0, dz: 8\.0 \}/, js],
  ['new PassiveEntity.PassiveData(1.0F)', /Pb\.BABY_CHANCE = 1\.0;/, js],
  ['(double)(4.0F + $$0.getWidth())', /return 4\.0 \+ \(\(target && target\.width\)/, js],
  ['$$1 <= $$2 * 2.0', /distSq <= maxD \* 2\.0/, js],
  ['this.getCooldown() <= 10', /cooldown <= 10\) \{ Pb\.setWarning\(e, true\)/, js],
  ['.add(EntityAttributes.field_23716, 30.0)', /"polar_bear":\{"hp":30,/, data],
  ['.add(EntityAttributes.field_23717, 20.0)', /"polar_bear":\{"hp":30,"speed":0\.25,"dmg":6,"follow":20,/, data],
  ['.add(EntityAttributes.field_23719, 0.25)', /"polar_bear":\{"hp":30,"speed":0\.25,/, data],
  ['.add(EntityAttributes.field_23721, 6.0)', /"polar_bear":\{"hp":30,"speed":0\.25,"dmg":6,/, data],
  ['return 0.98F', /"polar_bear":\[0\.08,0\.98\]/, data],
  ['super(PolarBearEntity.this, PlayerEntity.class, 20, true, true, null)', /1\/20 per tick/, js],
  ['this.mob.getAttacker() != null && this.mob.isBaby() || this.mob.isOnFire()', /\(!!\(NS\.Fly \? NS\.Fly\.attackerOf\(e\) : e\.lastHurtByEntity\) && isBaby\(e\)\) \|\| !!e\.isOnFire/, js],
  ['MathHelper.clamp(this.warningAnimationProgress + 1.0F, 0.0F, 6.0F)', /Math\.min\(Pb\.WARNING_MAX, e\.warningAnimationProgress \+ 1\)/, js],
  ['MathHelper.clamp(this.warningAnimationProgress - 1.0F, 0.0F, 6.0F)', /Math\.max\(0, e\.warningAnimationProgress - 1\)/, js],
];
const ok = (j, re, src) => java.includes(j) && re.test(src);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.replace(m[0], 'BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} polar bear rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
