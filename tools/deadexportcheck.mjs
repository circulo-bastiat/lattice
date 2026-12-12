// #12866 AUDIT-B-10: an exported function in src/07zzg..07zzu with no other mention in src/ or tools/ is dead code.
// Allowlist rows must cite an open issue.
import fs from 'node:fs';
const ALLOW = {};
const files = fs.readdirSync('src').filter(f => f >= '07zzg' && f < '07zzv' && f.endsWith('.js'));
const all = [...fs.readdirSync('src').filter(f => f.endsWith('.js')).map(f => 'src/' + f),
  ...fs.readdirSync('tools').filter(f => f.endsWith('.mjs') && f !== 'deadexportcheck.mjs').map(f => 'tools/' + f)];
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
const inj = dead(Object.values(texts).concat(['']), own.concat(['\nZz.neverCalledAnywhereB10 = function () {};\n']));
if (inj.includes('Zz.neverCalledAnywhereB10')) caught++; else { console.error('FAIL: injected dead export not caught'); fail++; }
ALLOW['Zz.neverCalledAnywhereB10'] = '#0';
if (!dead(Object.values(texts).concat(['']), own.concat(['\nZz.neverCalledAnywhereB10 = function () {};\n'])).includes('Zz.neverCalledAnywhereB10')) caught++; else { console.error('FAIL: allowlist cover ignored'); fail++; }
delete ALLOW['Zz.neverCalledAnywhereB10'];
if (!exports) { console.error('FAIL: no exports scanned'); fail++; }
if (fail) process.exit(1);
console.log('✓ ' .repeat(caught).trim() + ' (' + caught + ' breaks caught)');
console.log('deadexportcheck OK: ' + exports + ' exports in ' + files.length + ' files, none dead; ' + exports + ' checks passed, 0 failures');
