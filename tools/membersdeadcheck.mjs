// #12857: members deleted from 02f_tags/02l_advancements/02g_items as dead stay dead. Breaks its own data.
import fs from 'fs'; import path from 'path';
function files(d, out = []) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const st = fs.statSync(p);
  if (st.isDirectory()) { if (!['node_modules', '.decomp', '.mcdata'].includes(f)) files(p, out); } else if (/\.(js|mjs)$/.test(f)) out.push(p); } return out; }
const GONE = { 'src/02f_tags.js': ['blockIds', 'blockTagCount'], 'src/02l_advancements.js': ['frameForName'], 'src/02g_items.js': ['NO_TAB'], 'src/02q_recipeclasses.js': ['isErrored'], 'src/02q_registry.js': ['RegistryEntryType'] };
export function back(src, names) { return names.filter(n => new RegExp('\\.' + n + '\\s*=').test(src)); }
let caught = 0;
for (const [f, names] of Object.entries(GONE)) {
  const src = fs.readFileSync(f, 'utf8');
  const b = back(src, names);
  if (b.length) { console.log('FAIL reintroduced dead members in ' + f + ': ' + b.join(', ')); process.exit(1); }
  for (const n of names) if (back(src + `\nX.${n} = 1;`, [n]).length) caught++;
}
const all = files('src').concat(files('tools')).filter(f => !f.endsWith('membersdeadcheck.mjs')).map(f => fs.readFileSync(f, 'utf8')).join('\n');
for (const n of Object.values(GONE).flat()) if (new RegExp('\\.' + n + '\\b').test(all)) { console.log('FAIL caller of deleted member ' + n); process.exit(1); }
if (caught < 4) { console.log('FAIL breaks not caught'); process.exit(1); }
console.log('membersdeadcheck OK: ' + caught + ' breaks caught');
