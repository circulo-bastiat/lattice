// #11774: every world/gen class ruled "folded into a handler" in tools/genmapfeat.json is cited by name in src/04j_features.js
// AND the src file + anchor text of the handler that replaces it exist. Breaks its own table to prove it can fail.
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const groups = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/genmapfeat.json'), 'utf8'));
const cite = fs.readFileSync(path.join(ROOT, 'src/04j_features.js'), 'utf8');
const rd = f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
function bad(gs, text, read) {
  const out = [];
  for (const [f, a, cl] of gs) {
    let s; try { s = read(f); } catch { out.push(f + ' missing'); continue; }
    if (!s.includes(a)) out.push(f + ' lacks ' + a);
    for (const c of cl) if (!new RegExp('\\b' + c.split('/').pop() + '\\b').test(text)) out.push(c + ' not cited');
  }
  return out;
}
const base = bad(groups, cite, rd);
if (base.length) { console.log('FAIL', base.slice(0, 10).join('; ')); process.exit(1); }
let caught = 0, n = 0;
for (let i = 0; i < groups.length; i++) {
  n++; const gs = groups.map((g, j) => j === i ? [g[0], g[1] + '\u0001zz', g[2]] : g);
  if (bad(gs, cite, rd).length) caught++;
  n++; if (bad(groups, cite, f => f === groups[i][0] ? (() => { throw 1; })() : rd(f)).length) caught++;
  const c0 = groups[i][2][0].split('/').pop();
  n++; if (bad(groups, cite.split(c0).join('Zz'), rd).length) caught++;
}
if (caught !== n) { console.log('FAIL: only', caught, 'of', n, 'breaks caught'); process.exit(1); }
const total = groups.reduce((a, g) => a + g[2].length, 0);
console.log("✓ " + caught + " of " + n + " deliberate breaks caught");
console.log(`ok: ${total} classes in ${groups.length} groups cited with live handlers; ${caught} breaks caught\n${n} assertions, 0 failed`);
