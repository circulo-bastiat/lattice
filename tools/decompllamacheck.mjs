// #12950: line-by-line .decomp comparison, llama (07ze_llama.js + 07r_mount.js + the 07k_goals.js roster vs LlamaEntity.java).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/LlamaEntity.java', 'utf8');
const ll = fs.readFileSync('src/07ze_llama.js', 'utf8');
const mnt = fs.readFileSync('src/07r_mount.js', 'utf8');
const goalsAll = fs.readFileSync('src/07k_goals.js', 'utf8');
const g = goalsAll.slice(goalsAll.indexOf('    llama: function (e, ctx) {'), goalsAll.indexOf('    trader_llama: function'));
export const ROWS = [
  ['MAX_STRENGTH = 5', /Mnt\.MAX_STRENGTH = 5;/, mnt],
  ['Math.max(1, Math.min(5, $$0))', /v > Mnt\.MAX_STRENGTH\) v = Mnt\.MAX_STRENGTH/, mnt],
  ['nextFloat() < 0.04F ? 5 : 3', /rand\(\) < 0\.04 \? 5 : 3/, mnt],
  ['this.random.nextInt(4)', /Mnt\.LLAMA_VARIANT_COUNT\)/, mnt],
  ['this.random.nextInt(Math.max(this.getStrength(), $$3.getStrength())) + 1', /Math\.floor\(rand\(\) \* Math\.max\(Mnt\.getStrength\(a\), Mnt\.getStrength\(b\)\)\) \+ 1/, mnt],
  ['this.random.nextFloat() < 0.03F', /if \(rand\(\) < 0\.03\) s\+\+;/, mnt],
  ['this.random.nextBoolean() ? this.getVariant() : $$3.getVariant()', /rand\(\) < 0\.5 \? a\.variant : b\.variant/, mnt],
  ['this.goalSelector.add(0, new SwimGoal(this))', /gs\.add\(0, Ai\.JUMP, new Ai\.FloatGoal/, g],
  ['new HorseBondWithPlayerGoal(this, 1.2)', /gs\.add\(1, Ai\.MOVE, new Ai\.HorseBondWithPlayerGoal/, g],
  ['new FormCaravanGoal(this, 2.1F)', /FormCaravanGoal\(e, 2\.1\)/, g],
  ['new ProjectileAttackGoal(this, 1.25, 40, 20.0F)', /ProjectileAttackGoal\(e, 1\.25, 40, 40, 20\.0,/, g],
  ['this.goalSelector.add(3, new EscapeDangerGoal(this, 1.2))', /gs\.add\(3, Ai\.MOVE, new Ai\.PanicGoal\(e, 1\.2\)\)/, g],
  ['new AnimalMateGoal(this, 1.0)', /gs\.add\(4, Ai\.MOVE \| Ai\.LOOK, new Ai\.BreedGoal\(e, 1\.0,/, g],
  ['new TemptGoal(this, 1.25, Ingredient.ofItems(Items.HAY_BLOCK), false)', /gs\.add\(5, Ai\.MOVE \| Ai\.LOOK, new Ai\.TemptGoal\(e, 1\.25,/, g],
  ['new FollowParentGoal(this, 1.0)', /gs\.add\(6, Ai\.MOVE, new Ai\.FollowParentGoal\(e, 1\.0,/, g],
  ['new WanderAroundFarGoal(this, 0.7)', /WanderAroundFarGoal\(e, 0\.7,/, g],
  ['new LookAtEntityGoal(this, PlayerEntity.class, 6.0F)', /LookAtPlayerGoal\(e, ctx\.players, 6\.0\)/, g],
  ['this.goalSelector.add(9, new LookAroundGoal(this))', /gs\.add\(9, Ai\.MOVE \| Ai\.LOOK, new Ai\.RandomLookAroundGoal/, g],
  ['this.targetSelector.add(1, new LlamaEntity.SpitRevengeGoal(this))', /gs\.add\(1, Ai\.TARGET, new Ai\.SpitRevengeGoal/, g],
  ['this.targetSelector.add(2, new LlamaEntity.ChaseWolvesGoal(this))', /gs\.add\(2, Ai\.TARGET, new Ai\.ChaseWolvesGoal/, g],
  ['setVelocity($$2, $$3 + $$5, $$4, 1.5F, 10.0F)', /Ll\.SPIT_POWER = 1\.5;/, ll],
  ['getBodyY(0.3333333333333333)', /\+ th \/ 3;/, ll],
  ['Math.sqrt($$2 * $$2 + $$4 * $$4) * 0.2F', /Math\.sqrt\(dx \* dx \+ dz \* dz\) \* 0\.2;/, ll],
  ['new Vec3d(0.0, 0.75 * (double)this.getStandingEyeHeight(), (double)this.getWidth() * 0.5)', /Math\.fround\(0\.75 \* NS\.Combat\.eyeHeightOf\(e\)\)/, ll],
  ['this.age > 20 && $$2 != null && $$2 != $$1', /Ll\.playSound\(e, 'entity\.llama\.swag', 0\.5, 1\)/, ll],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} llama rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
