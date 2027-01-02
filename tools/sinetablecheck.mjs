// sinetablecheck.mjs — #12863 AUDIT-B-7: MathHelper.SINE_TABLE is built ONCE (NS.sineIdx in 01_util.js). A second
// `new Float32Array(65536)` filled with Math.sin in src/ is a copied constant. Anti-vacuity: broken samples must be caught.
import fs from 'fs';
import path from 'path';
const SRC = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'src');
export function scan(text) {
  return (text.match(/new Float32Array\(\s*65536\s*\)/g) || []).length;
}
let bad = 0;
const owners = [];
for (const f of fs.readdirSync(SRC).filter(f => f.endsWith('.js'))) {
  const n = scan(fs.readFileSync(path.join(SRC, f), 'utf8'));
  if (n) owners.push(f + 'x' + n);
}
if (owners.join() !== '01_util.jsx1') { console.log('FAIL sine table owners: ' + owners.join(', ')); bad++; }
const real = fs.readFileSync(path.join(SRC, '01_util.js'), 'utf8');
const samples = [real + '\nvar T = new Float32Array(65536);', real.replace('Float32Array(65536)', 'Float64Array(1)'), 'var a = new Float32Array( 65536 );'];
const want = [2, 0, 1];
let caught = 0;
samples.forEach((s, i) => { if (scan(s) === want[i]) caught++; else { console.log('FAIL sample ' + i); bad++; } });
console.log(caught + ' breaks caught');
process.exit(bad ? 1 : 0);
