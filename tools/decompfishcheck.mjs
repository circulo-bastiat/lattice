// #12950: line-by-line .decomp comparison, fish (07zj_fish.js vs FishEntity/SchoolingFishEntity/PufferfishEntity.java).
// Each row pairs a literal in the vanilla source with the engine literal that must carry the same number.
import fs from 'fs';
const D = '.decomp/net/minecraft/entity/passive/';
const java = ['FishEntity', 'SchoolingFishEntity', 'PufferfishEntity'].map(f => fs.readFileSync(D + f + '.java', 'utf8')).join('\n');
const js = fs.readFileSync('src/07zj_fish.js', 'utf8');
export const ROWS = [
  ['$$1.height * 0.65F', /0\.65 \* \(e\.height/], ['updateVelocity(0.01F', /zza \* sy \* 0\.01;/], ['multiply(0.9)', /e\.vx \*= 0\.9;/], ['add(0.0, -0.005, 0.0)', /e\.vy -= 0\.005;/],
  ['nextFloat() * 2.0F - 1.0F) * 0.05F', /\* 2 - 1\) \* 0\.05;\n\s*e\.vy = \(e\.vy \|\| 0\) \+ 0\.4/],
  ['* 0.05F), 0.4F, (double)', /e\.vy \|\| 0\) \+ 0\.4;/], ['PlayerEntity.class, 8.0F,', /\/ 2 \+ 8 \+/],
  ['new EscapeDangerGoal(this, 1.25)', /navStart\(e, tx, ty, tz, 1\.25\)/], ['add(5, new FollowGroupLeaderGoal', /gs\.add\(5, 0, new FollowGroupLeader/],
  ['<= 121.0', /<= 121;/], ['nextInt(200) == 1', /rint\(200\) === 1/], 
  ['inflateTicks > 40 && this.getPuffState() == 1', /inflateTicks > 40 && e\.puffState === 1/],
  ['deflateTicks > 60 && this.getPuffState() == 2', /deflateTicks > 60 && e\.puffState === 2/],
  ['deflateTicks > 100 && this.getPuffState() == 1', /deflateTicks > 100 && e\.puffState === 1/],
  ['expand(0.3)', /touchesExpanded\(e, o, 0\.3\)/], 
  ['60 * $$1, 0)', /\(o, 'poison', 60 \* e\.puffState, 0/], ['Math.min($$0.getInt("PuffState"), 2)', /Math\.min\(opts\.puffState \| 0, 2\)/]
];
const ok = (j, re, src) => java.includes(j) && re.test(src);
const bad = ROWS.filter(([j, re]) => !ok(j, re, js)).map(r => r[0]);
let breaks = 0;
for (const [j, re] of ROWS) { // anti-vacuity: break the engine side of each row
  const m = re.exec(js); if (!m) continue;
  if (!ok(j, re, js.replace(m[0], 'BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} fish rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
