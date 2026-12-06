// utildupcheck.mjs — #12958 AUDIT-B-9: the 07zu..07zzf slice must not redefine NS.Util helpers (nextInt/dist/clamp/wrapDegrees)
// as `function name(` ; and NS.Util must behave like the copies it replaced. Anti-vacuity: broken samples must be caught.
import fs from 'fs';
import path from 'path';
const SRC = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'src');
const NAMES = ['nextInt', 'dist', 'clamp', 'wrapDegrees'];
export function scan(text) {
  const hits = [];
  text.split('\n').forEach((l, i) => { for (const n of NAMES) if (new RegExp('^\\s*function\\s+' + n + '\\s*\\(').test(l)) hits.push([i + 1, n]); });
  return hits;
}
const files = fs.readdirSync(SRC).filter((f) => /^07z(u|v|w|x|y|z)/.test(f) && f.endsWith('.js'));
let bad = 0;
for (const f of files) for (const [ln, n] of scan(fs.readFileSync(path.join(SRC, f), 'utf8'))) { console.log('FAIL ' + f + ':' + ln + ' redefines ' + n); bad++; }
// behaviour of the shared helpers
const MCL = {}; new Function('MCL', fs.readFileSync(path.join(SRC, '01_util.js'), 'utf8'))(MCL);
const U = MCL.Util;
const eq = (a, b, m) => { if (a !== b) { console.log('FAIL ' + m + ': ' + a + ' != ' + b); bad++; } };
eq(U.nextInt(() => 0.999, 10), 9, 'nextInt'); eq(U.nextIntOf(() => 0.5)(4), 2, 'nextIntOf');
eq(U.dist({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }), 5, 'dist');
eq(U.clamp(5, 0, 3), 3, 'clamp hi'); eq(U.clamp(-1, 0, 3), 0, 'clamp lo');
eq(U.wrapDegrees(190), -170, 'wrap'); eq(U.wrapDegrees(-190), 170, 'wrap-'); eq(U.wrapDegrees(180), -180, 'wrap180');
// anti-vacuity
let caught = 0;
for (const n of NAMES) if (scan('  function ' + n + '(a) { return a; }').length) caught++;
if (caught !== NAMES.length) { console.log('FAIL scanner missed a sample'); bad++; }
const broken = fs.readFileSync(path.join(SRC, '01_util.js'), 'utf8').replace('Math.hypot(a.x', 'Math.max(a.x');
const M2 = {}; try { new Function('MCL', broken)(M2); if (M2.Util.dist({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }) !== 5) caught++; } catch (e) {}
console.log(bad ? bad + ' failures' : 'ok: ' + files.length + ' slice files, no redefinitions; ' + caught + ' breaks caught');
process.exit(bad ? 1 : 0);
