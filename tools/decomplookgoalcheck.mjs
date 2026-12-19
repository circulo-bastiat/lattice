// #13434: .decomp comparison, LookAtEntityGoal / LookAroundGoal / WanderAroundGoal vs src/07k_goals.js.
import fs from 'fs';
const G = 'net/minecraft/entity/ai/goal/';
const J = n => fs.readFileSync('.decomp/' + G + n + '.java', 'utf8');
const look = J('LookAtEntityGoal'), around = J('LookAroundGoal'), wander = J('WanderAroundGoal');
const xbow = J('CrossbowAttackGoal'), mtv = J('MoveThroughVillageGoal'), fzt = J('../FuzzyTargeting'), beg = J('WolfBegGoal'), trk = J('TrackTargetGoal'), act = J('ActiveTargetGoal');
const melee = J('MeleeAttackGoal'), bdoor = J('BreakDoorGoal'), proj = J('ProjectileAttackGoal');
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
  [melee, 'this.cooldown = Math.max(this.cooldown - 1, 0);\n            this.attack($$0, $$1);', /meleeNavTick\(e, t, st, distSq, !!pause, Ai\.rndOf\(e\)\);\n\s*if \(atkCooldown > 0\) atkCooldown--;/],
  [melee, 'if (!EntityPredicates.EXCEPT_CREATIVE_OR_SPECTATOR.test($$0)) {\n            this.mob.setTarget(null);', /if \(e\.target && e\.target\.invulnerableGamemode\) e\.target = null;/],
  [melee, 'return !this.mob.getNavigation().isIdle();', /if \(!pause\) return !!\(st\.path && st\.idx < st\.path\.length\);/],
  [bdoor, 'return this.breakProgress <= this.getMaxProgress()', /return !\(d && !d\.closed\) && progress <= Ai\.DOOR_BREAK_TICKS;/],
  [bdoor, 'if (this.mob.getRandom().nextInt(20) == 0) {', /Ai\.nextIntOf\(e, Ai\.rndOf\(e\), 20\) === 0/],
  [proj, 'MathHelper.lerp(Math.sqrt($$0) / (double)this.maxShootRange, (double)this.minIntervalTicks, (double)this.maxIntervalTicks)', /var f2 = Math\.sqrt\(distSq\) \/ maxShootRange;\n\s*\/\/ MathHelper\.lerp\(delta, min, max\) does NOT clamp/],
  [xbow, 'this.cooldown = COOLDOWN_RANGE.get(this.actor.getRandom());', /Ai\.CROSSBOW_COOLDOWN_MIN \+ Ai\.nextIntOf\(e, rand, Ai\.CROSSBOW_COOLDOWN_SPAN\)/],
  [xbow, 'this.chargedTicksLeft = 20 + this.actor.getRandom().nextInt(20);', /Ai\.CROSSBOW_CHARGED_MIN \+ Ai\.nextIntOf\(e, rand, Ai\.CROSSBOW_CHARGED_SPAN\)/],
  [fzt, 'BlockPos $$4x = FuzzyPositions.localFuzz($$0.getRandom(), $$1, $$2);', /FuzzyTargeting\.find\(mob, 15, 7, scorer\): localFuzz nextInt draws/],
  [mtv, 'this.target.isWithinDistance(this.mob.getPos(), (double)this.distance)', /dx \* dx \+ dy \* dy \+ dz \* dz < distance \* distance\) visited\.push/],
  [mtv, 'NoPenaltyTargeting.findTo(this.mob, 10, 7, Vec3d.ofBottomCenter(this.target)', /ONE point, ONE path attempt/],
  [beg, 'this.timer = this.getTickCount(40 + this.wolf.getRandom().nextInt(40));', /timer = 40 \+ Ai\.nextIntOf\(e, rand, 40\)/],
  [trk, 'this.checkCanNavigateCooldown = toGoalTicks(10 + this.mob.getRandom().nextInt(5));', /navCd = 10 \+ Ai\.nextIntOf\(e, rrand, 5\)/],
  [trk, 'else if (!this.mob.isInWalkTargetRange($$0.getBlockPos()))', /TrackTargetGoal\.canTrack \(#13434\)/],
  [act, 'this.mob.getX(), this.mob.getEyeY(), this.mob.getZ()', /pick by distance from the EYE for both classes/],
  [xbow, 'public boolean canStart()', /persist across stop \(#13434\)/],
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
