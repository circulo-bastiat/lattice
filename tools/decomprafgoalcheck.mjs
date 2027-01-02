// #13436: .decomp comparison of RaiderEntity.AttackHomeGoal / CelebrateGoal order-of-draw rows vs src/07k_goals.js.
import fs from 'fs';
const R = fs.readFileSync('.decomp/net/minecraft/entity/raid/RaiderEntity.java', 'utf8');
const src = fs.readFileSync('src/07k_goals.js', 'utf8');
export const ROWS = [
  [R, 'return this.isRaiding() && this.tryFindHome() && this.raider.getTarget() == null;', /raidOngoing\(r\) && tryFindHome\(\) && !e\.target;/],
  [R, 'return this.raider.isAlive() && this.raider.getTarget() == null && $$0 != null && $$0.hasLost();', /return !e\.dead && !e\.removed && !e\.target && raidLost\(r\);/],
  [R, 'if (!this.raider.isSilent() && this.raider.random.nextInt(this.getTickCount(100)) == 0)', /if \(!e\.silent && Ai\.rndOf\(e\)\(\) < 1 \/ 100\)/],
];
const ok = (j, d, re, s) => j.includes(d) && re.test(s);
const bad = ROWS.filter(([j, d, re]) => !ok(j, d, re, src)).map(r => r[1]);
let breaks = 0;
for (const [j, d, re] of ROWS) { const m = re.exec(src); if (!m) continue; if (!ok(j, d, re, src.split(m[0]).join('BROKEN'))) breaks++; }
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} raider goal rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
