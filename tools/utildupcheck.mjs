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
export function scanVbRnd(t) { return t.split('\n').flatMap((l, i) => /function\s+rnd\s*\(\)\s*\{\s*return\s*\(VB\.rand\s*\|\|\s*Math\.random\)\(\)/.test(l) ? [i + 1] : []); }
const files = fs.readdirSync(SRC).filter((f) => /^07z(u|v|w|x|y|z)/.test(f) && f.endsWith('.js'));
let bad = 0;
for (const f of files) for (const ln of scanVbRnd(fs.readFileSync(path.join(SRC, f), 'utf8'))) { console.log('FAIL ' + f + ':' + ln + ' private VB rnd'); bad++; }
for (const f of files) for (const [ln, n] of scan(fs.readFileSync(path.join(SRC, f), 'utf8'))) { console.log('FAIL ' + f + ':' + ln + ' redefines ' + n); bad++; }
// every RNDFB in src/ must be the shared NS.rndFb(seed) (#12863/#12958), never a private reimplementation
export function scanRndFb(text) { const h = []; text.split('\n').forEach((l, i) => { if (/\b(var|let|const)\s+RNDFB\s*=/.test(l) && !/=\s*NS\.rndFb\(/.test(l)) h.push(i + 1); }); return h; }
let nRndFb = 0;
for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.js'))) { const t = fs.readFileSync(path.join(SRC, f), 'utf8'); nRndFb += (t.match(/RNDFB\s*=\s*NS\.rndFb\(/g) || []).length; for (const ln of scanRndFb(t)) { console.log('FAIL ' + f + ':' + ln + ' private RNDFB'); bad++; } }
if (nRndFb < 10) { console.log('FAIL only ' + nRndFb + ' RNDFB users found'); bad++; }
// behaviour of the shared helpers
const MCL = {}; new Function('MCL', fs.readFileSync(path.join(SRC, '01_util.js'), 'utf8'))(MCL);
const U = MCL.Util;
const eq = (a, b, m) => { if (a !== b) { console.log('FAIL ' + m + ': ' + a + ' != ' + b); bad++; } };
eq(U.nextInt(() => 0.999, 10), 9, 'nextInt'); eq(U.nextIntOf(() => 0.5)(4), 2, 'nextIntOf');
eq(U.vbRand.call ? (() => { const M = {}; return typeof U.vbRand(); })() : '', 'number', 'vbRand fallback');
eq(U.dist({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }), 5, 'dist');
eq(U.clamp(5, 0, 3), 3, 'clamp hi'); eq(U.clamp(-1, 0, 3), 0, 'clamp lo');
eq(U.wrapDegrees(190), -170, 'wrap'); eq(U.wrapDegrees(-190), 170, 'wrap-'); eq(U.wrapDegrees(180), -180, 'wrap180');
// anti-vacuity
let caught = 0;
for (const n of NAMES) if (scan('  function ' + n + '(a) { return a; }').length) caught++;
if (caught !== NAMES.length) { console.log('FAIL scanner missed a sample'); bad++; }
if (scanVbRnd('  function rnd() { return (VB.rand || Math.random)(); }').length) caught++;
if (scanRndFb('var RNDFB = function () { return Math.random(); };').length) caught++;
const broken = fs.readFileSync(path.join(SRC, '01_util.js'), 'utf8').replace('Math.hypot(a.x', 'Math.max(a.x');
const M2 = {}; try { new Function('MCL', broken)(M2); if (M2.Util.dist({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }) !== 5) caught++; } catch (e) {}
console.log(bad ? bad + ' failures' : 'ok: ' + files.length + ' slice files, no redefinitions; ' + caught + ' breaks caught');
process.exit(bad ? 1 : 0);
