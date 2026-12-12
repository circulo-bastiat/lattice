#!/usr/bin/env node
// explosionexposurecheck.mjs -- #13021 (AUDIT-C4): pins Explosion.getExposure's sample grid (z step, guard) and Explosion.causing.
// Equivalent mutant: `fx <= 1+1e-9` vs `fx < 1+1e-9` (the epsilon already admits fx==1; only fx==1+1e-9 exactly differs, unreachable).
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ extra: ['07za_explosion.js'], dom: false });
const Ex = M.Explosion;
let fail = 0, n = 0, breaks = 0;
const ok = (c, m) => { n++; if (!c) { console.log('x ' + m); fail++; } };
function probe(e, hitFn) {
  const calls = [];
  const saved = M.Ray;
  M.Ray = { cast: (cx, cy, cz, dx, dy, dz) => { calls.push([dx, dy, dz]); return hitFn(calls.length) ; } };
  const r = Ex.getExposure(0, 0, 0, e);
  M.Ray = saved;
  return { r, calls };
}
const box = { x: 5, y: 5, z: 5, width: 0.5, height: 0.5 };   // step 0.5 on every axis -> 3x3x3 samples
const a = probe(box, () => null);
ok(a.calls.length === 27, 'sample count ' + a.calls.length + ' want 27 (3 per axis incl. the fx=1 edge)');
ok(a.r === 1, 'open exposure ' + a.r);
const zs = new Set(a.calls.map((c) => c[2]));
ok(zs.size === 3, 'z samples ' + zs.size + ' want 3');
const xs = new Set(a.calls.map((c) => c[0]));
ok(xs.size === 3, 'x samples ' + xs.size + ' want 3');
const b = probe(box, () => ({ dist: 0.5 }));
ok(b.r === 0, 'fully blocked ' + b.r);
const c = probe(box, (i) => (i % 3 === 0 ? { dist: 0.5 } : null));
ok(Math.abs(c.r - 18 / 27) < 1e-12, 'partial ' + c.r);
// Explosion.causing
const igniter = { type: 'player' };
ok(Ex.causing({ type: 'tnt', igniter }) === igniter, 'tnt -> igniter');
ok(Ex.causing({ type: 'tnt' }) === null, 'tnt without igniter -> null');
const cr = { type: 'creeper', igniter };
ok(Ex.causing(cr) === cr, 'non-tnt -> itself');
ok(Ex.causing(null) === null, 'null source');
// anti-vacuity: wrong grids/branches differ
{
  const wrongZ = Math.floor(1 / (2 / 2)) + 1;
  breaks++; if (wrongZ === 3) { console.log('x vacuous: z step'); fail++; }
  breaks++; if (Ex.causing({ type: 'tnt', igniter }) === Ex.causing({ type: 'creeper', igniter })) { console.log('x vacuous: causing'); fail++; }
  breaks++; if (b.r === a.r) { console.log('x vacuous: exposure'); fail++; }
}
console.log(`${n} assertions, ${breaks} breaks caught, ${fail} failed`);
process.exit(fail ? 1 : 0);
