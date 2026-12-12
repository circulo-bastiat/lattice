#!/usr/bin/env node
// markdirtyvischeck.mjs — #12871 AUDIT-A1 re-drive of KW-48 (#52, closed "fixed"): World.markDirty must
// stamp c.vis[sy]=0x7FFF the instant a section is dirtied, or the occlusion flood sees stale connectivity
// and hides real blocks (Dan: "blocks turn invisible after breaking"). invisibleblockcheck proves it in a
// real browser but cannot fail on its own data; this check drives the REAL W.markDirty from src/07_world.js
// on a stub chunk and then breaks its own copy of the source to prove it can fail.
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync(new URL('../src/07_world.js', import.meta.url), 'utf8');
let pass = 0, fail = 0, caught = 0;
const ok = (c, w) => { if (c) pass++; else { fail++; console.log('✗ ' + w); } };
const brk = (c, w) => { if (c) { caught++; console.log('✓ break caught: ' + w); } else { fail++; console.log('NOT CAUGHT ' + w); } };

// pull the markDirty function body out of the source and evaluate it against a stub W
function probe(text) {
  const m = text.match(/W\.markDirty = function \(cx, cz, sy\) \{[\s\S]*?\n  \};/);
  if (!m) return null;
  const chunk = { meshDirty: [0], vis: new Uint16Array(16).fill(0x1234), meshGen: new Uint32Array(16) };
  const W = { get: () => chunk };
  try { vm.runInNewContext(m[0], { W }); } catch (e) { return null; }
  W.markDirty(0, 0, 3);
  return { chunk, again: (W.markDirty(0, 0, 3), chunk.meshGen[3]) };
}
const r = probe(src);
ok(!!r, 'W.markDirty found and runs');
if (r) {
  ok(r.chunk.vis[3] === 0x7FFF, 'vis[sy] stamped 0x7FFF on dirty');
  ok(r.chunk.vis[2] === 0x1234, 'other sections untouched');
  ok((r.chunk.meshDirty[0] & 8) === 8, 'meshDirty bit set');
  ok(r.again === 2, 'meshGen bumped each call');
}
// anti-vacuity: mutated sources must be caught
const muts = [
  ['stamp removed', s => s.replace(/ c\.vis\[sy\] = 0x7FFF;/, '')],
  ['wrong stamp value', s => s.replace('c.vis[sy] = 0x7FFF', 'c.vis[sy] = 0x0')],
  ['dirty bit removed', s => s.replace('c.meshDirty[0] |= (1 << sy);', '')],
  ['meshGen bump removed', s => s.replace(' c.meshGen[sy]++;', '')],
];
for (const [n, f] of muts) {
  const t = f(src); const p = t === src ? null : probe(t);
  const good = p && p.chunk.vis[3] === 0x7FFF && (p.chunk.meshDirty[0] & 8) === 8 && p.again === 2;
  brk(t !== src && !good, n);
}
console.log(`markdirtyvischeck: ${pass} assertions, ${fail} failures, ${caught} breaks caught`);
process.exit(fail ? 1 : 0);
