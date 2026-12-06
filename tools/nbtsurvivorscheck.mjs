#!/usr/bin/env node
// nbtsurvivorscheck.mjs — #13025: pins nbt longValue(float), equals (type/compound), javaFloat 9 digits, escape default quote.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const load = (patch) => {
  const NS = {}; let t = ['00_ns.js', '01_util.js', '02n_nbt.js'].map(f => readFileSync(SRC + f, 'utf8'));
  if (patch) { if (!t[2].includes(patch[0])) throw new Error('mutation target missing: ' + patch[0]); t[2] = t[2].replace(patch[0], patch[1]); }
  new Function('MCL', t.join('\n'))(NS); return NS.Nbt;
};
const verify = (N) => {
  const f = [];
  const t = (c, m) => { if (!c) f.push(m); };
  try {
    t(N.longValue(N.float(1.5)) === 1n, 'longValue(float 1.5)');
    t(N.longValue(N.float(NaN)) === 0n, 'longValue(float NaN)');
    t(N.longValue(N.double(-2.7)) === -2n, 'longValue(double -2.7)');
    t(N.longValue(N.int(7)) === 7n, 'longValue(int)');
  } catch (e) { f.push('longValue threw ' + e.message); }
  t(N.equals(N.int(1), N.int(1)) === true, 'equals same');
  t(N.equals(N.int(1), N.long(1)) === false, 'equals type mismatch');
  const mk = (a) => { const c = N.compound(); N.put(c, 'a', N.int(a)); return c; };
  t(N.equals(mk(1), mk(1)) === true, 'equals compound same');
  t(N.equals(mk(1), mk(2)) === false, 'equals compound differ');
  t(N.equals(N.string('x'), N.string('y')) === false, 'equals string differ');
  t(N.equals(N.string('x'), N.string('x')) === true, 'equals string same');
  const v = Math.fround(111.0543441772461);
  t(N.javaFloat(v) === String(parseFloat(v.toPrecision(9))), 'javaFloat 9 digits: ' + N.javaFloat(v));
  t(N.javaFloat(v).length <= 11, 'javaFloat short');
  t(N.escape('abc') === '"abc"', 'escape plain: ' + N.escape('abc'));
  t(N.escape('') === '""', 'escape empty');
  t(N.escape('a"b') === "'a\"b'", 'escape dq: ' + N.escape('a"b'));
  return f;
};
const base = verify(load());
if (base.length) { console.log('FAIL\n' + base.join('\n')); process.exit(1); }
const muts = [
  ['BigInt(t.type >= 5 ?', 'BigInt(t.type >= 6 ?'],
  ["if (a.type !== b.type) return false;", "if (a.type !== b.type) return !false;"],
  ['if (a.type === 10) { if (a.value.size', 'if (a.type !== 10) { if (a.value.size'],
  ['p <= 9; p++', 'p < 9; p++'],
  ["if (q === '') q = '\"';", "if (!q === '') q = '\"';"],
];
let caught = 0;
for (const m of muts) { if (((x) => { try { return verify(x).length; } catch (e) { return 1; } })(load(m))) { caught++;  } else { console.log('FAIL\nmutant survived: ' + m[1]); process.exit(1); } }
console.log('nbtsurvivorscheck: 15 assertions, 0 failed');
console.log('nbtsurvivorscheck: ok, ' + caught + ' breaks caught');
