// #12864 AUDIT-B-8: no private helper function body may be copied verbatim into two of the 07zc..07zt mob files.
import fs from 'fs';
export function findDupes(files) {
  const seen = new Map(), dupes = [];
  for (const [f, t] of files) {
    for (const m of t.matchAll(/^ {2}function\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{([^{}]*)\}/gm)) {
      const body = m[3].replace(/\s+/g, ' ').trim();
      if (body.length < 40) continue;
      const key = m[1] + '(' + m[2].replace(/\s/g, '') + '){' + body + '}';
      if (seen.has(key) && seen.get(key) !== f) dupes.push(m[1] + ': ' + seen.get(key) + ' = ' + f);
      else seen.set(key, f);
    }
  }
  return dupes;
}
let bad = 0; const fail = (m) => { console.log('FAIL ' + m); bad++; };
const files = fs.readdirSync('src').filter(f => /^07z[c-t]/.test(f) && f.endsWith('.js')).map(f => [f, fs.readFileSync('src/' + f, 'utf8')]);
const d = findDupes(files);
if (d.length) fail('copied helpers: ' + d.join('; '));
// the e.random/fallback-JRandom rf/ri pair lives in U.entRng (01_util.js); per-file copies differ only by a variable name
export function findRngCopies(files) {
  const out = [];
  for (const [f, t] of files) if (/function\s+rf\(e\)\s*\{\s*var r = e && e\.random;/.test(t)) out.push(f);
  return out;
}
const rc = findRngCopies(files);
if (rc.length) fail('private rf/ri RNG wrapper copies (use NS.U.entRng): ' + rc.join(', '));
let breaks = 0;
if (findRngCopies([['a.js', '  function rf(e) { var r = e && e.random; return r ? 1 : FBx; }']]).length === 1) breaks++; else fail('rf copy not caught');
if (findRngCopies([['a.js', '  var rf = ENTRNG_.rf;']]).length === 0) breaks++; else fail('entRng use flagged');
const h = '  function zzHelper(x, y) {\n    var st = NS.World.getBlock(x, y); return st > 0 && NS.States.fluidKind[st] === 1;\n  }\n';
if (findDupes([['a.js', h], ['b.js', h]]).length === 1) breaks++; else fail('copy not caught');
if (findDupes([['a.js', h], ['a.js', h]]).length === 0) breaks++; else fail('same-file flagged');
if (findDupes([['a.js', h], ['b.js', h.replace('=== 1', '=== 2')]]).length === 0) breaks++; else fail('different body flagged');
console.log('5 assertions, ' + bad + ' failures, ' + breaks + ' breaks caught; scanned ' + files.length + ' files');
process.exit(bad || breaks < 5 ? 1 : 0);
