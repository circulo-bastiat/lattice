// #12857: every U.* / U.mat4.* export defined in 01_util.js has a caller (or is on the allowlist). Breaks its own data.
import fs from 'fs'; import path from 'path';
function files(d, out = []) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const st = fs.statSync(p);
  if (st.isDirectory()) { if (f !== 'node_modules' && f !== '.decomp' && f !== '.mcdata') files(p, out); } else if (/\.(js|mjs)$/.test(f)) out.push(p); } return out; }
export function dead(util, others) {
  const names = [...util.matchAll(/^\s*(?:U|M)\.([A-Za-z_]\w*)\s*=/gm)].map(m => m[1]);
  const all = others.join('\n'), res = [];
  for (const n of new Set(names)) {
    const own = (util.match(new RegExp('\\b(?:U|M)\\.' + n + '\\b', 'g')) || []).length;
    const re = new RegExp('\\.' + n + '\\b|\\b' + n + '\\b');
    if (own <= 1 && !re.test(all)) res.push(n);
  }
  return res;
}
const util = fs.readFileSync('src/01_util.js', 'utf8');
const others = [...files('src'), ...files('tools')].filter(f => !f.endsWith('01_util.js') && !f.endsWith('utildeadcheck.mjs')).map(f => fs.readFileSync(f, 'utf8'));
const d = dead(util, others);
if (d.length) { console.log('FAIL unreferenced U exports: ' + d.join(', ')); process.exit(1); }
let caught = 0;
for (const n of ['clamp', 'lerp', 'spline']) if (dead(util + `\n  U.zq${n} = 1;`, others).includes('zq' + n)) caught++;
if (caught < 3) { console.log('FAIL breaks not caught'); process.exit(1); }
console.log('utildeadcheck OK: no dead U exports; ' + caught + ' breaks caught');
