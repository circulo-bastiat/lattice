#!/usr/bin/env node
// bannerenumjarcheck.mjs — #13617: the engine's loom pattern table (NS.Loom.PATTERNS: name + Patterns-NBT hash id, in
// enum order) must equal the BannerPattern enum compiled into the REAL 1.18.2 jar. The jar class is found by its
// constant strings and its constant pool read directly (no .decomp, no memory); the <clinit> enum rows appear there in
// declaration order as CONSTANT, name, hash. Breaks its own data ("<n> breaks caught", D-30).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Jar } from './jarlib.mjs';
import { jarPath } from './paths.mjs';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
let pass = 0, breaks = 0, caught = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const brk = (c, m) => { breaks++; if (!c) caught++; else fails.push('break not caught: ' + m); };
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '14g_menu.js', '14g2_invclasses.js', '07zzq_loom.js'] });
const imeta = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'items.meta.json'), 'utf8'));
M.Items.init({ items: readFileSync(join(MCLITE_ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: imeta.rawBytes });
const L = M.Loom;
function utf8s(b) {
  let p = 8; const n = b.readUInt16BE(p); p += 2; const out = [];
  for (let i = 1; i < n; i++) {
    const t = b[p];
    if (t === 1) { const l = b.readUInt16BE(p + 1); out.push(b.toString('utf8', p + 3, p + 3 + l)); p += 3 + l; }
    else if ([3, 4, 9, 10, 11, 12, 17, 18].includes(t)) p += 5;
    else if (t === 5 || t === 6) { p += 9; i++; }
    else if ([7, 8, 16, 19, 20].includes(t)) p += 3;
    else if (t === 15) p += 4;
    else throw new Error('bad constant tag ' + t);
  }
  return out;
}
const jar = new Jar(jarPath('1.18.2'));
let pool = null;
for (const n of jar.names()) {
  if (!n.endsWith('.class')) continue;
  const b = jar.read(n);
  if (b.includes('square_bottom_left') && b.includes('MOJANG')) { pool = utf8s(b); break; }
}
ok(!!pool, 'BannerPattern class found in the jar');
// enum rows: an ALL_CAPS constant, then its name, then (for all but BASE) the hash
const rows = [];
if (pool) {
  const i0 = pool.indexOf('BASE');
  for (let i = i0; i < pool.length; i++) {
    if (!/^[A-Z_]+$/.test(pool[i])) break;
    const nm = pool[i + 1];
    if (pool[i] === 'BASE') { rows.push([nm, 'b']); i += 1; continue; }
    rows.push([nm, pool[i + 2]]); i += 2;
  }
}
ok(rows.length === 41, 'jar enum has 41 rows, got ' + rows.length);
ok(rows.length === L.COUNT, 'engine COUNT equals jar row count');
rows.forEach((r, k) => ok(L.PATTERNS[k] && L.PATTERNS[k][0] === r[0] && L.PATTERNS[k][1] === r[1], 'row ' + k + ' ' + r.join('/') + ' vs engine ' + (L.PATTERNS[k] || []).slice(0, 2).join('/')));
// the jar's rows drive a loom application: every loom-applicable button gives the jar's hash id
const st = (n) => ({ i: M.Items.of(n), n: 1, d: 0 });
for (let b = 1; b <= L.LOOM_APPLICABLE_COUNT && rows[b]; b++) {
  const r = L.result(st('white_banner'), st('red_dye'), b);
  ok(r && r.t.BlockEntityTag.Patterns[0].Pattern === rows[b][1], 'loom button ' + b + ' -> jar hash ' + rows[b][1]);
}
// breaks
if (rows.length) {
  const sv = L.PATTERNS[7][1]; L.PATTERNS[7][1] = 'zz';
  brk(L.PATTERNS[7][1] === rows[7][1], 'wrong engine hash');
  L.PATTERNS[7][1] = sv;
  const sn = L.PATTERNS[12][0]; L.PATTERNS[12][0] = 'bogus';
  brk(L.PATTERNS[12][0] === rows[12][0], 'wrong engine name');
  L.PATTERNS[12][0] = sn;
  const bad = rows.map((r) => r.slice()); [bad[3], bad[4]] = [bad[4], bad[3]];
  brk(bad.every((r, k) => L.PATTERNS[k][1] === r[1]), 'swapped jar rows');
  brk(rows.slice(0, 40).length === L.COUNT, 'truncated jar rows');
}
console.log(`${pass} assertions, ${fails.length} failures, ${caught} breaks caught`);
if (fails.length || caught !== breaks) { fails.slice(0, 20).forEach((f) => console.log('   x ' + f)); process.exit(1); }
