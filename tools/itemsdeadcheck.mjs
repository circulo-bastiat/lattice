// #12857: the IT.is*/forBlockName helpers deleted from 02g_items.js as dead stay dead, and every IT.<fn> = function has a caller. Breaks its own data.
import fs from 'fs'; import path from 'path';
function files(d, out = []) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const st = fs.statSync(p);
  if (st.isDirectory()) { if (!['node_modules', '.decomp', '.mcdata'].includes(f)) files(p, out); } else if (/\.(js|mjs)$/.test(f)) out.push(p); } return out; }
export function dead(src, others) {
  const names = [...src.matchAll(/^\s*IT\.([A-Za-z_]\w*)\s*=\s*function/gm)].map(m => m[1]);
  const all = others.join('\n'), res = [];
  for (const n of new Set(names)) if (!new RegExp('\\b' + n + '\\b').test(all) && (src.match(new RegExp('\\b' + n + '\\b', 'g')) || []).length <= 1) res.push(n);
  return res;
}
const src = fs.readFileSync('src/02g_items.js', 'utf8');
const others = [...files('src'), ...files('tools')].filter(f => !f.endsWith('02g_items.js') && !f.endsWith('itemsdeadcheck.mjs')).map(f => fs.readFileSync(f, 'utf8'));
const d = dead(src, others);
if (d.length) { console.log('FAIL unreferenced IT functions: ' + d.join(', ')); process.exit(1); }
let caught = 0;
for (const n of ['isHandheld', 'isTinted', 'forBlockName']) if (dead(src + `\n  IT.${n} = function () {};`, others).includes(n)) caught++;
if (caught < 3) { console.log('FAIL breaks not caught'); process.exit(1); }
console.log('itemsdeadcheck OK: no dead IT functions; ' + caught + ' breaks caught');
