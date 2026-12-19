#!/usr/bin/env node
// packedarray12910check.mjs — #12910: src/02q_utilcollection.js PackedIntegerArray (the chunk-format bit packing) vs .decomp PackedIntegerArray:
// the INDEX_PARAMETERS magic-division table is vanilla's byte for byte, and for every element width 1..32 the stored layout equals the naive
// "floor(i/per)-th long, (i%per)*bits shift" layout, elements never straddle longs, swap returns the old value, range errors throw.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
const java = readFileSync(new URL('../.decomp/net/minecraft/util/collection/PackedIntegerArray.java', import.meta.url), 'utf8');
const jt = java.match(/INDEX_PARAMETERS = new int\[\]\{([^}]*)\}/)[1].split(',').map((s) => Number(s.trim().replace('Integer.MIN_VALUE', '-2147483648')));
function trial(patch) {
  const M = loadEngine({ extra: ['02q_utilcollection.js'], patch }), C = M.UtilCollection, f = [], chk = (c, m) => { if (!c && f.length < 6) f.push(m); };
  let src = readFileSync(new URL('../src/02q_utilcollection.js', import.meta.url), 'utf8'); if (patch) src = patch('02q_utilcollection.js', src);
  const pt = src.match(/var IP = \[([^\]]*)\]/)[1].split(',').map((s) => Number(s.trim()));
  chk(jt.length === 192 && pt.length === jt.length && pt.every((v, i) => v === jt[i]), 'index table = vanilla (' + pt.length + '/' + jt.length + ')');
  for (let bits = 1; bits <= 32; bits++) {
    const per = Math.trunc(64 / bits), size = bits > 12 ? 1500 : 4096, a = C.PackedIntegerArray(bits, size), max = bits === 32 ? 4294967295 : (1 << bits) - 1;
    chk(a.getData().length === Math.trunc((size + per - 1) / per), 'len bits ' + bits);
    const val = (i) => Number((BigInt(i) * 2654435761n + 12345n) % (BigInt(max) + 1n));
    for (let i = 0; i < size; i++) a.set(i, val(i));
    let ok = true; const d = a.getData();
    for (let i = 0; i < size && ok; i++) {
      const w = d[Math.trunc(i / per)], got = Number((w >> BigInt((i % per) * bits)) & ((1n << BigInt(bits)) - 1n));
      if (got !== val(i) || a.get(i) !== val(i)) ok = false;
    }
    chk(ok, 'layout bits ' + bits);
    if (bits === 5 || bits === 13) { const old = a.swap(7, 1); chk(old === val(7) && a.get(7) === 1 && a.get(8) === val(8), 'swap ' + bits); }
    const seen = []; a.forEach((v) => seen.push(v)); chk(seen.length === size, 'forEach count ' + bits);
  }
  let th = 0;
  const a = C.PackedIntegerArray(4, 10);
  try { a.set(10, 0); } catch (e) { th++; } try { a.set(0, 16); } catch (e) { th++; } try { a.get(-1); } catch (e) { th++; } try { C.PackedIntegerArray(33, 4); } catch (e) { th++; }
  try { C.PackedIntegerArray(4, 10, new BigUint64Array(5)); } catch (e) { th++; }
  chk(th === 5, 'range/length errors ' + th);
  return f;
}
let bad = 0, breaks = 0;
const base = trial(null); if (base.length) { console.log('FAIL base', base); bad++; }
const P = (a, b) => (n, t) => (n === '02q_utilcollection.js' ? t.replace(a, b) : t);
[
  P("var IP = [-1, -1, 0, -2147483648, 0, 0, 1431655765", "var IP = [-1, -1, 0, -2147483648, 0, 0, 1431655764"),
  P("per = Math.trunc(64 / bits)", "per = Math.trunc(63 / bits)"),
  P("<< sh); return old;", "<< sh); return 0;"),
  P("between(0, Number(mask), v);", ""),
  P("(B(v) & mask) << sh", "(B(v) & mask) << (sh + 1n)"),
  P("if (init.length !== len) throw", "if (false) throw"),
].forEach((p, i) => { let r; try { r = trial(p); } catch (e) { r = ['threw']; } if (r.length) breaks++; else { console.log('NOT caught: break ' + (i + 1)); bad++; } });
console.log(bad ? 'FAIL' : 'ok', '-', breaks + ' breaks caught');
process.exit(bad ? 1 : 0);
