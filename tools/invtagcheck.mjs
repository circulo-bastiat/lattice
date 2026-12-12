#!/usr/bin/env node
// invtagcheck.mjs - AUDIT-C4 (#13023): Inventory.cloneTag / tagsEqual edge cases, with its own mutants.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const SRC = fileURLToPath(new URL('../src/14f_inventory.js', import.meta.url));
const orig = readFileSync(SRC, 'utf8');
function load(code) {
  const NS = {}; new Function('MCL', code)(NS); return NS.Inventory;
}
function run(Inv) {
  const f = [];
  const t = (c, m) => { if (!c) f.push(m); };
  const thr = (fn) => { try { return fn(); } catch (e) { return 'THROW'; } };
  t(thr(() => Inv.cloneTag(5)) === 5, 'cloneTag(number) is the number');
  t(thr(() => Inv.cloneTag('s')) === 's', 'cloneTag(string)');
  t(thr(() => Inv.cloneTag(null)) === null, 'cloneTag(null)');
  const src = { a: [1, { b: 2 }] }, c = Inv.cloneTag(src);
  t(c !== src && c.a !== src.a && c.a[1] !== src.a[1] && c.a[1].b === 2, 'cloneTag is deep');
  t(thr(() => Inv.tagsEqual({ x: 1 }, { x: 2 })) === false, 'different values differ');
  t(thr(() => Inv.tagsEqual({ x: 1 }, { x: 1 })) === true, 'equal objects equal');
  t(thr(() => Inv.tagsEqual({ x: 1, y: 'q' }, { y: 'q', x: 1 })) === true, 'key order irrelevant');
  t(thr(() => Inv.tagsEqual({ x: 1 }, { y: 1 })) === false, 'different keys differ');
  t(thr(() => Inv.tagsEqual(0, true)) === false, '0 vs true');
  t(thr(() => Inv.tagsEqual('', false)) === false, "'' vs false");
  t(thr(() => Inv.tagsEqual(5, 5)) === true, '5 vs 5');
  t(thr(() => Inv.tagsEqual({}, null)) === false, 'object vs null');
  t(thr(() => Inv.tagsEqual({}, undefined)) === false, 'object vs undefined');
  t(thr(() => Inv.tagsEqual(null, undefined)) === true, 'null vs undefined');
  t(thr(() => Inv.tagsEqual({}, 5)) === false, 'object vs number');
  t(thr(() => Inv.tagsEqual(5, {})) === false, 'number vs object');
  t(thr(() => Inv.tagsEqual([1, 2], [2, 1])) === false, 'arrays are ordered');
  return f;
}
const base = run(load(orig));
if (base.length) { console.log('FAIL\n' + base.join('\n')); process.exit(1); }
const muts = [
  ["if (t === null || typeof t !== 'object') return t;", "if (!t === null || typeof t !== 'object') return t;"],
  ['if (a === b) return true;', 'if (a !== b) return true;'],
  ['if (a === b) return true;', 'if (!a === b) return true;'],
  ['if (b === null || b === undefined) return false;', 'if (b !== null || b === undefined) return false;'],
  ["if (typeof a !== 'object' || typeof b !== 'object') return a === b;", "if (typeof a === 'object' || typeof b !== 'object') return a === b;"],
  ['if (ka[k] !== kb[k]) return false;', 'if (!ka[k] !== kb[k]) return false;'],
];
let caught = 0;
for (const [a, b] of muts) {
  if (!orig.includes(a)) { console.log('FAIL: mutant anchor missing: ' + a); process.exit(1); }
  if (run(load(orig.replace(a, b))).length) caught++; else console.log('SURVIVED: ' + b);
}
console.log(`invtagcheck: ${muts.length} assertions groups ok; ${caught} breaks caught`);
process.exit(caught === muts.length ? 0 : 1);
