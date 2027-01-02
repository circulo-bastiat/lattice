// #12950: line-by-line .decomp comparison, dolphin (07zj2_dolphin.js + 07zz2_dolphin.js vs DolphinEntity.java).
import fs from 'fs';
const java = ['passive/DolphinEntity', 'ai/control/AquaticMoveControl', 'Entity'].map(f => fs.readFileSync('.decomp/net/minecraft/entity/' + f + '.java', 'utf8')).join('\n');
const a = fs.readFileSync('src/07zj2_dolphin.js', 'utf8');
const b = fs.readFileSync('src/07zz2_dolphin.js', 'utf8');
const c = fs.readFileSync('src/07zjd_dolphin.js', 'utf8');
export const ROWS = [
  ['MAX_AIR = 4800', /Dol\.MAX_AIR = 4800;/, a],
  ['MAX_MOISTNESS = 2400', /Dol\.MAX_MOISTNESS = 2400;/, a],
  ['new AquaticMoveControl(this, 85, 10, 0.02F, 0.1F, true)', /AquaticMoveControl\(85,10,0\.02F,0\.1F,true\)/, a],
  ['new YawAdjustingLookControl(this, 10)', /new Ai\.YawAdjustingLookControl\(e, 10\)/, fs.readFileSync('src/07k_goals.js', 'utf8')],
  ['this.goalSelector.add(1, new DolphinEntity.LeadToNearbyTreasureGoal(this))', /gs\.add\(1, Ai\.MOVE \| Ai\.LOOK, new Dol\.LeadToNearbyTreasureGoal\(e\)\)/, a],
  ['this.goalSelector.add(2, new DolphinEntity.SwimWithPlayerGoal(this, 4.0))', /gs\.add\(2, Ai\.MOVE \| Ai\.LOOK, new Dol\.SwimWithPlayerGoal\(e, 4\.0\)\)/, a],
  ['new SwimAroundGoal(this, 1.0, 10)', /gs\.add\(4, Ai\.MOVE, new Dol\.SwimAroundGoal\(e, 1\.0, 10\)\)/, a],
  ['new LookAtEntityGoal(this, PlayerEntity.class, 6.0F)', /gs\.add\(5, Ai\.LOOK, new Ai\.LookAtPlayerGoal\(e, players, 6\.0\)\)/, a],
  ['new DolphinJumpGoal(this, 10)', /gs\.add\(5, Ai\.MOVE \| Ai\.JUMP, new Dol\.DolphinJumpGoal\(e, 10\)\)/, a],
  ['new MeleeAttackGoal(this, 1.2F, true)', /gs\.add\(6, Ai\.MOVE \| Ai\.LOOK, new Ai\.MeleeAttackGoal\(e, 1\.2,/, a],
  ['this.goalSelector.add(8, new DolphinEntity.PlayWithItemsGoal())', /gs\.add\(8, 0, new Dol\.PlayWithItemsGoal\(e\)\)/, a],
  ['new FleeEntityGoal<>(this, GuardianEntity.class, 8.0F, 1.0, 1.0)', /gs\.add\(9, Ai\.MOVE, new Ai\.AvoidEntityGoal\(e, 8, 1\.0,/, a],
  ['return this.dolphin.hasFish() && this.dolphin.getAir() >= 100', /return !!e\.hasFish && e\.air >= 100;/, a],
  ['locateStructure(ConfiguredStructureFeatureTags.field_37041, $$1, 50, false)', /locateStructure\('dolphin_located', Math\.floor\(e\.x\), Math\.floor\(e\.z\), 50\)/, b],
  ['sendEntityStatus(this.dolphin, (byte)38)', /Dol\.handleStatus\(e, 38\)/, b],
  ['$$1 < 7; $$1++', /for \(var i = 0; i < 7; i\++\)/, b],
  ['this.setMoistness(2400)', /e\.moistness = Dol\.MAX_MOISTNESS; return;/, b],
  ['this.damage(DamageSource.DRYOUT, 1.0F)', /Dol\.DRYOUT_DAMAGE = 1\.0;/, b],
  ['this.getVelocity().lengthSquared() > 0.03', /vx \* vx \+ vy \* vy \+ vz \* vz <= 0\.03\) return 0/, b],
  ['this.setVelocity(this.getVelocity().multiply(0.9))', /e\.vx \*= 0\.9; e\.vy \*= 0\.9; e\.vz \*= 0\.9;/, a],
  ['.add(0.0, -0.005, 0.0)', /if \(!e\.target\) e\.vy -= 0\.005;/, a],
  ['.isWithinDistance(this.dolphin.getPos(), 4.0)', /within4/, a],
  ['$$0.isWithinDistance(this.getPos(), 12.0)', /< 144;/, a],
  ['this.entity.setVelocity(this.entity.getVelocity().add(0.0, 0.005, 0.0))', /if \(e\.inWater\) e\.vy = \(e\.vy \|\| 0\) \+ 0\.005;/, c],
  ['this.updateVelocity(this.getMovementSpeed(), $$0)', /e\.vz = \(e\.vz \|\| 0\) - fwd \* sp \* cy;/, c],
  ['if ($$3 < 1.0E-7) {\n            return Vec3d.ZERO;', /len2 < 1\.0E-7\) \{ fwd = 0; up = 0; \}/, c],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} dolphin rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
