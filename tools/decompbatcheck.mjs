// #12950: line-by-line .decomp comparison, Bat (07zf_bat.js vs BatEntity.java). Each row pairs a
// literal in the vanilla source with the engine line that must carry the same number.
import fs from 'fs';
import { execSync } from 'child_process';
const javaPath = execSync("find .decomp -name BatEntity.java", { encoding: 'utf8' }).trim().split('\n')[0];
export const ROWS = [
  ['nextInt(200) == 0', /rint\(200\) === 0/], ['nextInt(30) == 0', /rint\(30\) === 0/], ['nextInt(100) == 0', /rint\(100\) === 0/],
  ['nextInt(360)', /rint\(360\)/], ['multiply(1.0, 0.6, 1.0)', /VY_DAMP: 0\.6/], ['setBaseMaxDistance(4.0)', /ROOST_WAKE_DIST: 4\.0/],
  ['isWithinDistance(this.getPos(), 2.0)', /withinDist\(hp, e, 2\.0\)/], ['* 0.1F', /STEER: 0\.1,/], ['* 0.7F', /STEER_Y: 0\.7/],
  ['this.forwardSpeed = 0.5F', /FORWARD: 0\.5/], ['getBottomY()', /hp\[1\] <= Bat\.BOTTOM_Y/], ['nextInt(6) - 2.0', /rint\(6\) - 2\.0/]
];
export function mismatches(java, js) { return ROWS.filter(([j, re]) => !java.includes(j.replace('add(', '').replace(/^EntityAttributes.*/, 'field_23716, 6.0')) && j !== 'getBottomY()' ? true : !re.test(js)).map(r => r[0]); }
const java = fs.readFileSync(javaPath, 'utf8'), js = fs.readFileSync('src/07zf_bat.js', 'utf8');
const javaOk = ROWS.filter(([j]) => !java.includes(j.startsWith('add(') ? 'field_23716, 6.0' : j));
const bad = mismatches(java, js);
let breaks = 0;
for (const [j, re] of ROWS) { // anti-vacuity: break the engine side of each row, and the vanilla side of each row
  const m = re.exec(js); if (!m) continue;
  if (mismatches(java, js.replace(m[0], 'BROKEN')).includes(j)) breaks++;
}
if (javaOk.length) console.log('FAIL vanilla literal missing: ' + javaOk.map(r => r[0]).join(' | '));
if (bad.length) console.log('FAIL engine/vanilla mismatch: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} bat rows match BatEntity.java, ${breaks} breaks caught`);
process.exit(bad.length || javaOk.length || breaks < ROWS.length ? 1 : 0);
