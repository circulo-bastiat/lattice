// #12950: line-by-line .decomp comparison, Enderman (07zg_enderman.js vs EndermanEntity.java).
// Each row pairs a literal in the vanilla source with the engine constant that must carry the same number.
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/mob/EndermanEntity.java', 'utf8');
const js = fs.readFileSync('src/07zg_enderman.js', 'utf8');
export const ROWS = [
  ['return 2.55F', /EYE_HEIGHT = 2\.55;/], ['1.0 - 0.025 /', /STARE_K = 0\.025;/], ['$$0 > 256.0 ?', /CHASE_RANGE_SQ = 256\.0;/],
  ['squaredDistanceTo(this.enderman) < 16.0', /CLOSE_RANGE_SQ = 16\.0;/], ['ageWhenTargetSet + 600', /DAY_TELEPORT_AGE = 600;/],
  ['getX() + (this.random.nextDouble() - 0.5) * 64.0', /RANDOM_TP_XZ = 64\.0;/], ['nextInt(64) - 32', /RANDOM_TP_Y = 64;/],
  ['nextDouble() - 0.5) * 8.0 - $$1.x * 16.0', /TOWARD_TP_XZ = 8\.0;/], ['nextInt(16) - 8', /TOWARD_TP_Y = 16;/],
  ['double $$2 = 16.0;', /TOWARD_TP_DIST = 16\.0;/], ['getTickCount(5)', /LOOK_WARMUP = 5;/], ['getTickCount(30)', /UNSEEN_TP_TICKS = 30;/],
  ['toGoalTicks(20)', /PICKUP_CHANCE = 20;/], ['toGoalTicks(2000)', /PLACE_CHANCE = 2000;/],
  ['nextFloat() * 30.0F < ($$0 - 0.4F) * 2.0F', /rnd\(\) \* 30\.0\)[^;]*\(b - 0\.4\) \* 2\.0/], ['$$0 > 0.5F && this.world.isSkyVisible', /b > 0\.5/]
];
const ok = (j, re, src) => src.includes ? (java.includes(j) && re.test(src)) : false;
const bad = ROWS.filter(([j, re]) => !ok(j, re, js)).map(r => r[0]);
let breaks = 0;
for (const [j, re] of ROWS) { // anti-vacuity: break each side of each row
  const m = re.exec(js); if (!m) continue;
  if (!ok(j, re, js.replace(m[0], 'BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} enderman rows match EndermanEntity.java, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
