// #12950: a function exported on a namespace in src/07zc..07zt that nothing outside its own file mentions must be a file-private
// `var _name`, not an export. Anti-vacuity: an injected own-file-only export is caught.
import fs from 'node:fs';
const files = fs.readdirSync('src').filter(f => f >= '07zc' && f < '07zu' && f.endsWith('.js'));
const all = [...fs.readdirSync('src').filter(f => f.endsWith('.js') && !f.includes('.gen')).map(f => 'src/' + f),
  ...fs.readdirSync('tools', { recursive: true }).filter(f => f.endsWith('.mjs')).map(f => 'tools/' + f)];
const T = Object.fromEntries(all.map(f => [f, fs.readFileSync(f, 'utf8')]));
const RE = /^\s*([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\s*=\s*(?:function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/gm;
function scan(extra) {
  const out = []; let n = 0;
  const list = files.map(f => ['src/' + f, T['src/' + f]]).concat(extra ? [['src/zz.js', extra]] : []);
  for (const [k, t] of list) { let m; RE.lastIndex = 0;
    while ((m = RE.exec(t))) { n++; const r = new RegExp('(?<![\\w$])' + m[2] + '(?![\\w$])');
      if (!Object.entries(T).some(([o, v]) => o !== k && r.test(v))) out.push(k + ' ' + m[1] + '.' + m[2]); } }
  return { out, n };
}
const { out, n } = scan();
for (const o of out) console.error('FAIL own-file-only export ' + o);
const NAME = ['own', 'Only', 'Q'].join('');
let fail = out.length, caught = 0;
if (scan('\nZz.' + NAME + ' = function () {};\n').out.some(s => s.endsWith('Zz.' + NAME))) caught++; else { console.error('FAIL: injection not caught'); fail++; }
if (!n) { console.error('FAIL: nothing scanned'); fail++; }
if (fail) process.exit(1);
console.log(n + ' exports scanned, none own-file-only, ' + caught + ' breaks caught');
