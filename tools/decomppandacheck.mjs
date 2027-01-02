// #12950: line-by-line .decomp comparison, panda (07zl_panda.js vs PandaEntity.java).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/PandaEntity.java', 'utf8');
const pd = fs.readFileSync('src/07zl_panda.js', 'utf8');
export const ROWS = [
  ['.add(EntityAttributes.field_23719, 0.15F)', /MOVEMENT_SPEED 0\.15/, pd],
  ['.add(EntityAttributes.field_23721, 6.0)', /ATTACK_DAMAGE 6\.0/, pd],
  ['setBaseValue(10.0)', /if \(Pd\.isWeak\(e\)\) e\.maxHealth = 10;/, pd],
  ['setBaseValue(0.07F)', /if \(Pd\.isLazy\(e\)\) e\.speedAttr = 0\.07;/, pd],
  ['this.random.nextInt(32) == 0', /if \(rnd\(\) < 1 \/ 32\) child\.mainGene/, pd],
  ['this.random.nextInt(700) == 0', /Pd\.SLIME_BALL_DROP_CHANCE = 1 \/ 700;/, pd],
  ['this.playingTicks > 32', /if \(e\.playingTicks > 32\) e\.playing = false;/, pd],
  ['panda.setAskForBambooTicks(32)', /Pd\.ASK_TICKS = 32;/, pd],
  ['this.panda.age + 600', /Pd\.ASK_INTERVAL = 600;/, pd],
  ['expand(8.0, 8.0, 8.0)', /Pd\.ASK_RANGE = 8;/, pd],
  ['expand(10.0)', /Pd\.SNEEZE_JUMP_RANGE = 10;/, pd],
  ['nextInt(toGoalTicks(400)) == 1', /Pd\.LIE_ON_BACK_START_CHANCE = 1 \/ 400;/, pd],
  ['nextInt(toGoalTicks(2000)) != 1', /Pd\.LIE_ON_BACK_STOP_CHANCE = 1 \/ 2000;/, pd],
  ['nextInt(toGoalTicks(500)) == 1', /Pd\.SNEEZE_CHANCE_WEAK = 1 \/ 500;/, pd],
  ['nextInt(toGoalTicks(6000)) == 1', /Pd\.SNEEZE_CHANCE_NORMAL = 1 \/ 6000;/, pd],
  ['new PandaEntity.AttackGoal(this, 1.2F, true)', /Pd\.ATTACK_SPEED = 1\.2;/, pd],
  ['this.setVelocity(this.playingJump.add(0.0, 0.27, 0.0))', /0\.27/, pd],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} panda rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
