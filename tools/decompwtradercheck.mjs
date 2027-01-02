// #12950: line-by-line .decomp comparison, wandering trader (07zt_wtrader.js vs WanderingTraderEntity/Manager.java).
import fs from 'fs';
const E = fs.readFileSync('.decomp/net/minecraft/entity/passive/WanderingTraderEntity.java', 'utf8');
const M = fs.readFileSync('.decomp/net/minecraft/world/WanderingTraderManager.java', 'utf8');
const s = fs.readFileSync('src/07zt_wtrader.js', 'utf8');
export const ROWS = [
  ['DEFAULT_SPAWN_TIMER = 1200', /WT\.SPAWN_TIMER_RESET = 1200;/, s, M],
  ['DEFAULT_SPAWN_DELAY = 24000', /WT\.SPAWN_DELAY_RESET = 24000;/, s, M],
  ['MIN_SPAWN_CHANCE = 25', /WT\.MIN_SPAWN_CHANCE = 25;/, s, M],
  ['MAX_SPAWN_CHANCE = 75', /WT\.MAX_SPAWN_CHANCE = 75;/, s, M],
  ['MathHelper.clamp(this.spawnChance + 25, 25, 75)', /WT\.SPAWN_CHANCE_STEP = 25;/, s, M],
  ['this.random.nextInt(100) > $$3', /Math\.floor\(rand\(\) \* 100\) > prevChance/, s, M],
  ['this.random.nextInt(10) != 0', /Math\.floor\(rand\(\) \* 10\) !== 0/, s, M],
  ['this.spawnChance = 25;', /M\.spawnChance = WT\.MIN_SPAWN_CHANCE; return 1;/, s, M],
  ['setDespawnDelay(48000)', /WT\.DESPAWN_DELAY = 48000;/, s, M],
  ['setPositionTarget($$6, 16)', /setPositionTarget\(trader, origin, 16\)/, s, M],
  ['getNearbySpawnPos($$0, $$6, 48)', /WT\.getNearbySpawnPos\(ctx, origin, 48, rand\)/, s, M],
  ['for (int $$4 = 0; $$4 < 10; $$4++)', /for \(var i = 0; i < 10; i\+\+\)/, s, M],
  ['this.random.nextInt($$2 * 2) - $$2', /Math\.floor\(rand\(\) \* radius \* 2\) - radius/, s, M],
  ['fillRecipesFromPool($$2, $$0, 5)', /WT\.OFFERS_FROM_POOL1 = 5;/, s, E],
  ['this.random.nextInt($$1.length)', /Math\.floor\(rng\(\) \* WT\.TRADES_POOL2\.length\)/, s, E],
  ['3 + this.random.nextInt(4)', /3 \+ Math\.floor\(\(rand \|\| RNDFB\)\(\) \* 4\)/, s, E],
  ['this.getY() + 0.5', /e\.y \+ 0\.5, e\.z, orb/, s, E],
  ['ZombieEntity.class, 8.0F, 0.5, 0.5', /zombie: 8\.0,/, s, E],
  ['EvokerEntity.class, 12.0F, 0.5, 0.5', /evoker: 12\.0,/, s, E],
  ['VindicatorEntity.class, 8.0F, 0.5, 0.5', /vindicator: 8\.0,/, s, E],
  ['VexEntity.class, 8.0F, 0.5, 0.5', /vex: 8\.0,/, s, E],
  ['PillagerEntity.class, 15.0F, 0.5, 0.5', /pillager: 15\.0,/, s, E],
  ['IllusionerEntity.class, 12.0F, 0.5, 0.5', /illusioner: 12\.0,/, s, E],
  ['ZoglinEntity.class, 10.0F, 0.5, 0.5', /zoglin: 10\.0 \}/, s, E],
  ['new EscapeDangerGoal(this, 0.5)', /new Ai\.PanicGoal\(e, 0\.5\)/, s, E],
  ['WanderToTargetGoal(this, 2.0, 0.35)', /new WT\.WanderToTargetGoal\(e, 2\.0, 0\.35\)/, s, E],
  ['GoToWalkTargetGoal(this, 0.35)', /GoToWalkTargetGoal\(e, 0\.35,/, s, E],
  ['WanderAroundFarGoal(this, 0.35)', /WanderAroundFarGoal\(e, 0\.35,/, s, E],
  ['StopAndLookAtEntityGoal(this, PlayerEntity.class, 3.0F, 1.0F)', /LookAtPlayerGoal\(e, ctx\.players, 3\.0, undefined, 1\.0\)/, s, E],
];
const ok = (j, re, src, java) => java.includes(j) && re.test(src);
const bad = ROWS.filter(r => !ok(r[0], r[1], r[2], r[3])).map(r => r[0]);
let breaks = 0;
for (const [j, re, src, java] of ROWS) {
  const m = re.exec(src); if (!m) continue;
  if (!ok(j, re, src.split(m[0]).join('BROKEN'), java)) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} wandering-trader rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
