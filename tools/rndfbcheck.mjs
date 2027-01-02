// rndfbcheck.mjs — #12863 AUDIT-B-7: the "EntityList.random else seeded private stream" fallback exists ONCE (NS.rndFb, 01_util.js).
// A file defining its own `function RNDFB` with the imul(…1103515245) LCG is a copied helper. Anti-vacuity: broken samples are caught.
import fs from 'fs';
import path from 'path';
const SRC = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'src');
export function scan(t) { return (t.match(/function RNDFB\(\)[^\n]*(?:1103515245|JRandom)/g) || []).length; }
let bad = 0;
const owners = [];
for (const f of fs.readdirSync(SRC).filter(f => f.endsWith('.js'))) {
  const t = fs.readFileSync(path.join(SRC, f), 'utf8');
  if (scan(t)) owners.push(f);
}
if (owners.length) { console.log('FAIL copied RNDFB in: ' + owners.join(', ')); bad++; }
const real = fs.readFileSync(path.join(SRC, '07n_tame.js'), 'utf8');
if (!/var RNDFB = NS\.rndFb\(0x[0-9a-f]+\)/.test(real)) { console.log('FAIL 07n_tame lost NS.rndFb use'); bad++; }
const util = fs.readFileSync(path.join(SRC, '01_util.js'), 'utf8');
if (!/NS\.rndFb = function/.test(util)) { console.log('FAIL NS.rndFb missing'); bad++; }
const copy = 'function RNDFB() { var L = 1; return (Math.imul(this.s, 1103515245) + 12345) >>> 0; }';
const samples = [real + '\n' + copy, real.replace('NS.rndFb(', 'NS.other('), copy, real];
const want = [1, 0, 1, 0];
let caught = 0;
samples.forEach((s, i) => { const got = i === 1 ? (/var RNDFB = NS\.rndFb\(/.test(s) ? 1 : 0) : scan(s); const w = i === 1 ? 0 : want[i]; if (got === w && (i !== 3 || got === 0)) caught++; else { console.log('FAIL sample ' + i); bad++; } });
console.log(caught + ' breaks caught');
process.exit(bad ? 1 : 0);
