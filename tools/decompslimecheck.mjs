// #12950: line-by-line .decomp comparison, slime (07zd_slime.js vs SlimeEntity.java).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/mob/SlimeEntity.java', 'utf8');
const sl = fs.readFileSync('src/07zd_slime.js', 'utf8');
export const ROWS = [
  ['0.2F + 0.1F * (float)$$2', /e\.speedAttr = 0\.2 \+ 0\.1 \* size;/, sl],
  ['scaled(0.255F * (float)this.getSize())', /var scale = 0\.255 \* size;/, sl],
  ['$$0 * 8', /i < size \* 8/, sl],
  ['(float)$$0 * 0.5F * $$3', /Math\.sin\(a\) \* size \* 0\.5 \* f/, sl],
  ['/ 0.8F);', /\/ 0\.8\);/, sl],
  ['this.targetStretch *= 0.6F', /\? 0\.9 : 0\.6\)/, sl],
  ['this.random.nextInt(20) + 10', /Math\.floor\(r\(\) \* 20\) \+ 10/, sl],
  ['float $$4 = (float)$$1 / 4.0F', /var scale = size \/ 4;/, sl],
  ['int $$5 = $$1 / 2', /\(size \/ 2\) \| 0/, sl],
  ['2 + this.random.nextInt(3)', /2 \+ Math\.floor\(RNDFB\(\) \* 3\)/, sl],
  ['((float)($$7 % 2) - 0.5F) * $$4', /\(\(i % 2\) - 0\.5\) \* scale/, sl],
  ['((float)($$7 / 2) - 0.5F) * $$4', /\(Math\.floor\(i \/ 2\) - 0\.5\) \* scale/, sl],
  ['this.getY() + 0.5', /e\.y \+ 0\.5/, sl],
  ['0.6 * (double)$$1 * 0.6', /var reach = 0\.6 \* size;/, sl],
  ['0.4F * (float)this.getSize()', /return 0\.4 \* \(e\.size \|\| 1\)/, sl],
  ['this.isSmall() ? 1.4F : 0.8F', /\? 1\.4 : 0\.8\)/, sl],
  ['this.random.nextInt(3);', /Math\.floor\(r\(\) \* 3\)/, sl],
  ['$$5 < 2 && this.random.nextFloat() < 0.5F * $$1.getClampedLocalDifficulty()', /sizeIdx < 2 && r\(\) < 0\.5 \* localDiff/, sl],
  ['this.getTickCount(40 + this.slime.getRandom().nextInt(60))', /40 \+ Math\.floor\(RNDFB\(\) \* 60\)/, sl],
  ['this.slime.getRandom().nextFloat() < 0.8F', /RNDFB\(\) < 0\.8\) e\.jumping/, sl],
  ['this.wrapDegrees(this.entity.getYaw(), this.targetYaw, 90.0F)', /Ai\.rotlerp\(e\.yaw, this\.targetYaw, 90 \* DEG\)/, sl],
  ['987234911L', /Sl\.SLIME_CHUNK_SALT = 987234911;/, sl],
  ['nextInt(10) == 0', /r\.nextInt\(10\) === 0/, sl],
  ['field_14863, 1.0F, (this.random.nextFloat() - this.random.nextFloat()) * 0.2F + 1.0F', /'entity\.slime\.attack', 1\.0, \(RNDFB\(\) - RNDFB\(\)\) \* 0\.2 \+ 1\.0/, sl],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} slime rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
