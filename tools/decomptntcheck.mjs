// #12864: .decomp comparison, primed TNT (TntEntity.java vs 07zc_tnt.js / EL.DEFAULTS.tnt).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/TntEntity.java', 'utf8');
const tnt = fs.readFileSync('src/07zc_tnt.js', 'utf8');
const el = fs.readFileSync('src/07i_entitylist.js', 'utf8');
export const ROWS = [
  ['int DEFAULT_FUSE = 80;', /e\.fuse === undefined \? 80 : e\.fuse/, tnt],
  ['this.getFuse() - 1', /\(e\.fuse === undefined \? 80 : e\.fuse\) - 1/, tnt],
  ['if ($$0 <= 0) {', /if \(e\.fuse <= 0\) \{/, tnt],
  ['this.discard();', /e\.removed = true;/, tnt],
  ['float $$0 = 4.0F;', /Tnt\.POWER = 4\.0;/, tnt],
  ['this.getBodyY(0.0625)', /Tnt\.BODY_Y_FRAC = 0\.0625;/, tnt],
  ['this.getBodyY(0.0625)', /e\.y \+ \(e\.height \|\| 0\) \* Tnt\.BODY_Y_FRAC/, tnt],
  ['Explosion.DestructionType.field_18686', /Tnt\.POWER, true, undefined, false\)/, tnt],
  ['this.updateWaterState();', /Physics\.fluidPush && NS\.World\) NS\.Physics\.fluidPush\(e\)/, tnt],
  ['ParticleTypes.field_11251, this.getX(), this.getY() + 0.5, this.getZ()', /NS\.Particle\.spawn\('smoke', e\.x, e\.y \+ 0\.5, e\.z/, tnt],
  ['this.setFuse(80);', /EL\.TNT_FUSE = 80;/, el],
  ['this.discard();', /e\.type === 'tnt' && NS\.Tnt && NS\.Tnt\.tick/, el],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0] + ' / ' + r[1]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} tnt rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
