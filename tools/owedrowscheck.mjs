// #12857: the OWED tables in src/00_ns..02q_serverconfig are all empty. A non-empty row is an unfiled
// promise: it must become an issue (and be struck here) rather than sit as text.
import fs from 'node:fs';
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const TABLES = [
  ['src/02j_sounds.js', /S\.OWED_SOURCES\s*=\s*(\{[\s\S]*?\n  \});/],
  ['src/02i_text.js', /T\.JSON_OWED\s*=\s*(\[[^\]]*\]);/],
  ['src/02k_survive.js', /SV\.OWED_GROUND\s*=\s*(\[[^\]]*\]);/],
];
function empty(src, re) {
  const m = re.exec(src); if (!m) return null;
  const body = strip(m[1]).replace(/[\s{}\[\]]/g, '');
  return body === '';
}
let fail = 0, caught = 0;
for (const [f, re] of TABLES) {
  const src = fs.readFileSync(f, 'utf8');
  const e = empty(src, re);
  if (e !== true) { console.error('FAIL ' + f + ': ' + (e === null ? 'table not found' : 'OWED table is not empty')); fail++; }
  // anti-vacuity: inject a row, the check must flag it
  const bad = src.replace(re, (all, lit) => all.replace(lit, lit[0] + "'x': 1" + lit.slice(1)));
  if (empty(bad, re) === false) caught++; else { console.error('FAIL: break not caught in ' + f); fail++; }
}
// prose: the word "owed" in a slice comment must cite an issue (#nnnn) on the same line, or it is a stale promise
const FILES = fs.readdirSync('src').filter(f => /^(00_|01_|01b_|02[_a-q])/.test(f) && f <= '02q_serverconfig.js' && f.endsWith('.js'));
const prose = txt => txt.split('\n').filter(l => /\bowed\b/i.test(l) && !/#\d{3,}/.test(l) && !/OWED_SOURCES|JSON_OWED|OWED_GROUND|\.OWED\b/.test(l));
let pr = 0;
for (const f of FILES) { const ls = prose(fs.readFileSync('src/' + f, 'utf8')); for (const l of ls) { console.error('FAIL unfiled owed prose ' + f + ': ' + l.trim().slice(0, 120)); fail++; pr++; } }
const probe = prose('// still owed: thing\n'); if (probe.length === 1) caught++; else { console.error('FAIL: prose break not caught'); fail++; }
if (fail) process.exit(1);
console.log('owedrowscheck OK: ' + TABLES.length + ' OWED tables empty, ' + FILES.length + ' files owed-prose clean; ' + caught + ' breaks caught');
