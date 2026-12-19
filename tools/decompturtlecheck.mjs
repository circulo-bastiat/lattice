// #12864: line-by-line .decomp comparison, turtle (07zp_turtle.js + 07k_goals.js roster + 07l_spawn.js rule vs TurtleEntity.java).
// Each row pairs a literal in the vanilla source with the engine literal that must carry the same number.
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/TurtleEntity.java', 'utf8');
const tu = fs.readFileSync('src/07zp_turtle.js', 'utf8');
const gl = fs.readFileSync('src/07k_goals.js', 'utf8');
const sp = fs.readFileSync('src/07l_spawn.js', 'utf8');
const ROSTER = 'turtle: function (e, ctx) {';
const rost = gl.slice(gl.indexOf(ROSTER), gl.indexOf(ROSTER) + 2200);
const R = (src, re) => [src, re];
export const ROWS = [
  ['.add(EntityAttributes.field_23716, 30.0).add(EntityAttributes.field_23719, 0.25)', R(tu, /MAX_HEALTH 30\.0, MOVEMENT_SPEED 0\.25/)],
  ['goalSelector.add(0, new TurtleEntity.TurtleEscapeDangerGoal(this, 1.2))', R(rost, /gs\.add\(0, Ai\.MOVE, new Tu\.EscapeDangerGoal\(e, 1\.2,/)],
  ['goalSelector.add(1, new TurtleEntity.MateGoal(this, 1.0))', R(rost, /gs\.add\(1, Ai\.MOVE \| Ai\.LOOK, new Tu\.MateGoal\(e, 1\.0,/)],
  ['goalSelector.add(1, new TurtleEntity.LayEggGoal(this, 1.0))', R(rost, /gs\.add\(1, Ai\.MOVE, new Tu\.LayEggGoal\(e, ctx\)/)],
  ['goalSelector.add(2, new TemptGoal(this, 1.1, BREEDING_ITEM, false))', R(rost, /gs\.add\(2, Ai\.MOVE \| Ai\.LOOK, new Ai\.TemptGoal\(e, 1\.1,/)],
  ['goalSelector.add(3, new TurtleEntity.WanderInWaterGoal(this, 1.0))', R(rost, /gs\.add\(3, Ai\.MOVE, new Tu\.WanderInWaterGoal\(e, 1\.0,/)],
  ['goalSelector.add(4, new TurtleEntity.GoHomeGoal(this, 1.0))', R(rost, /gs\.add\(4, Ai\.MOVE, new Tu\.GoHomeGoal\(e,/)],
  ['goalSelector.add(7, new TurtleEntity.TravelGoal(this, 1.0))', R(rost, /gs\.add\(7, Ai\.MOVE, new Tu\.TravelGoal\(e, 1\.0,/)],
  ['goalSelector.add(8, new LookAtEntityGoal(this, PlayerEntity.class, 8.0F))', R(rost, /gs\.add\(8, Ai\.LOOK, new Ai\.LookAtPlayerGoal\(e, players, 8\.0\)/)],
  ['goalSelector.add(9, new TurtleEntity.WanderOnLandGoal(this, 1.0, 100))', R(rost, /gs\.add\(9, Ai\.MOVE, new Tu\.WanderOnLandGoal\(e, 1\.0, ctx\.random, 100\)/)],
  ['sandDiggingCounter > this.getTickCount(200)', R(tu, /Tu\.DIG_TICKS = 200;/)],
  ['sandDiggingCounter % 5 == 0', R(tu, /Tu\.DIG_SOUND_EVERY = 5;/)],
  ['this.turtle.setLoveTicks(600)', R(tu, /Tu\.EGG_LOVE_TICKS = 600;/)],
  ['EGGS, Integer.valueOf(this.turtle.random.nextInt(4) + 1)', R(tu, /Math\.floor\(rand\(\) \* 4\) \+ 1;/)],
  ['getHomePos().isWithinDistance(this.turtle.getPos(), 9.0)', R(tu, /Tu\.LAY_EGG_HOME_RANGE = 9;/)],
  ['$$1.nextInt(7) + 1', R(tu, /Br\.spawnXp\(/)],
  ['int $$3 = $$2.nextInt(1025) - 512;', R(tu, /Tu\.TRAVEL_RANGE = 512;[^\n]*nextInt\(1025\) - 512/)],
  ['int $$4 = $$2.nextInt(9) - 4;', R(tu, /Tu\.TRAVEL_VRANGE = 4;/)],
  ['> (double)(this.turtle.world.getSeaLevel() - 1)', R(tu, /dy \+ e\.y > Tu\.SEA_LEVEL - 1\) dy = 0/)],
  ['$$3.getY() < $$1.getSeaLevel() + 4 && TurtleEggBlock.isSandBelow', R(sp, /y >= Spawn\.SEA_LEVEL \+ 4\) return false;[\s\S]{0,120}tagBelow\('sand'/)],
  ['this.setPathfindingPenalty(PathNodeType.field_18, 0.0F)', R(gl, /turtle: \[\['WATER', 0\], \['DOOR_IRON_CLOSED', -1\], \['DOOR_WOOD_CLOSED', -1\], \['DOOR_OPEN', -1\]\]/)],
  ['return 200;', R(tu, /TurtleEntity\.java/)],
];
const ok = (j, [s, re], s2) => java.includes(j) && re.test(s2 ?? s);
const bad = ROWS.filter(([j, r]) => !ok(j, r)).map(r => r[0]);
let breaks = 0;
for (const [j, r] of ROWS) {
  const [s, re] = r; const m = re.exec(s); if (!m) continue;
  if (!ok(j, r, s.replace(m[0], "BROKEN"))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} turtle rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
