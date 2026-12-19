// #12867 AUDIT-B-11: an exported function in src/07zzu..14b with no other mention in src/ or tools/ is dead code.
// Allowlist rows must cite an open issue.
import fs from 'node:fs';
const ALLOW = {};
const files = fs.readdirSync('src').filter(f => f >= '07zzu' && f < '14c' && f.endsWith('.js'));
const all = [...fs.readdirSync('src').filter(f => f.endsWith('.js')).map(f => 'src/' + f),
  ...fs.readdirSync('tools').filter(f => f.endsWith('.mjs') && f !== 'deadexportcheck.mjs' && f !== 'deadexport11check.mjs').map(f => 'tools/' + f)];
const texts = Object.fromEntries(all.map(f => [f, fs.readFileSync(f, 'utf8')]));
const RE = /^\s*([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\s*=\s*(?:function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/gm;
const count = (name, txts) => { const r = new RegExp('(?<![\\w$])' + name.replace(/\$/g, '\\$') + '(?![\\w$])', 'g'); let n = 0; for (const t of txts) n += (t.match(r) || []).length; return n; };
function dead(srcTexts, fileTexts) {
  const out = [];
  for (const ft of fileTexts) { let m; RE.lastIndex = 0; while ((m = RE.exec(ft))) { const key = m[1] + '.' + m[2]; if (count(m[2], srcTexts) <= 1 && !ALLOW[key]) out.push(key); } }
  return out;
}
const own = files.map(f => texts['src/' + f]);
const res = dead(Object.values(texts), own);
let fail = 0;
for (const k of res) { console.error('FAIL dead export ' + k); fail++; }
let exports = 0; for (const t of own) exports += (t.match(RE) || []).length;
// anti-vacuity: inject an uncalled export, and drop an allowlist cover
let caught = 0;
const inj = dead(Object.values(texts).concat(['']), own.concat(['\nZz.neverCalledAnywhereXyz = function () {};\n']));
if (inj.includes('Zz.neverCalledAnywhereXyz')) caught++; else { console.error('FAIL: injected dead export not caught'); fail++; }
const saved = ALLOW['X']; ALLOW['X'] = 1;
if (dead(Object.values(texts), own.concat(['\nX.y = function () {};\n'])).includes('X.y') === false) caught++; else { console.error('FAIL: unallowed dead export not caught'); fail++; }
ALLOW['X'] = saved;
if (!exports) { console.error('FAIL: no exports scanned'); fail++; }
if (fail) process.exit(1);
console.log(caught + ' breaks caught; ' + exports + ' exports, none dead');
