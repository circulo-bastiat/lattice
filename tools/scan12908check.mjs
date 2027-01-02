#!/usr/bin/env node
// #12908: EnvironmentScanPlacementModifier (04j scanColumn) vs .decomp getPositions, on random 1-D columns.
// Anti-vacuity: mutated sources must fail.
import fs from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
// reference: transcription of the Java
function ref(m, y, col, lo, hi) {
  const out = (v) => v < lo || v >= hi;
  const T = (v) => m.target(col(v)), A = (v) => m.allowed(col(v));
  let c = y;
  if (!A(c)) return null;
  for (let i = 0; i < m.steps; i++) { if (T(c)) return c; c += m.dir; if (out(c)) return null; if (!A(c)) break; }
  return T(c) ? c : null;
}
function run(patch) {
  const M = patch ? loadEngine({ patch }) : loadEngine(); const A = M.Features.api;
  const lo = A.MINY, hi = A.MAXY; let bad = 0, n = 0, hits = 0;
  let s = 12345; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let t = 0; t < 4000; t++) {
    const len = 40, cells = []; for (let i = 0; i < len; i++) cells.push((rnd() * 3) | 0); // 0 air 1 stone 2 water
    const edge = t % 5 === 0;
    const base = edge ? (t % 10 === 0 ? lo : hi - len) : 0;
    const col = (v) => (v - base >= 0 && v - base < len) ? cells[v - base] : 0;
    const m = { dir: rnd() < 0.5 ? 1 : -1, steps: 1 + ((rnd() * 8) | 0),
      target: (c) => c === 1 || (t % 3 === 0 && c === 2), allowed: (c) => c !== 2 || t % 4 === 0 };
    const y = edge ? (t % 10 === 0 ? base + ((rnd() * 4) | 0) : base + len - 1 - ((rnd() * 4) | 0)) : base + ((rnd() * len) | 0);
    const want = ref(m, y, col, lo, hi);
    const got = A.scanColumn({ dir: m.dir, steps: m.steps, target: (c) => m.target(c), allowed: (c) => m.allowed(c) }, 0, y, 0, (x, yy) => col(yy));
    n++; if (want !== null) hits++; if (want !== got) bad++;
  }
  return { bad, n, hits };
}
const R = run(null);
ok(R.hits > 500, 'scans that hit: ' + R.hits);
ok(R.bad === 0, 'scanColumn equals the Java on ' + R.n + ' columns (bad ' + R.bad + ')');
const src = fs.readFileSync(new URL('../src/04j_features.js', import.meta.url), 'utf8');
for (const [what, patch] of [
  ['start cell not target-tested', (f, s) => f === '04j_features.js' ? s.replace('for (var steps = 0; steps < m.steps; steps++) {\n      if (m.target(cur, x, sy, z)) return sy;', 'for (var steps = 0; steps < m.steps; steps++) {') : s],
  ['no final target test', (f, s) => f === '04j_features.js' ? s.replace('return m.target(cur, x, sy, z) ? sy : null;', 'return null;') : s],
  ['height limit off by one', (f, s) => f === '04j_features.js' ? s.replace('if (sy < MINY || sy >= MAXY) return null;', 'if (sy <= MINY || sy >= MAXY) return null;') : s],
]) {
  if (patch('04j_features.js', src) === src) { fails.push('mutation not found: ' + what); continue; }
  let c = false; try { c = run(patch).bad > 0; } catch (e) { c = true; }
  breaks++; ok(c, 'anti-vacuity: ' + what);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} ok, ${breaks} breaks caught, 0 failed`);
process.exit(fails.length ? 1 : 0);
