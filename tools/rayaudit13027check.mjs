#!/usr/bin/env node
// #13027: AUDIT-C4 raycast survivors (14c_raycast.js lines 35, 61, 74, 89, 137, 147); each cut is caught.
import { loadEngine } from './loadsrc.mjs';

function all(from, to) {
  const M = loadEngine({ extra: ['14b_physics.js', '14c_raycast.js'], dom: false,
    patch: from ? (f, s) => { if (f !== '14c_raycast.js') return s; if (!s.includes(from)) throw new Error('anchor missing: ' + from); return s.replace(from, to); } : undefined });
  const f = [], S = M.States, Ray = M.Ray, cells = new Map();
  M.World = { getBlock: (x, y, z) => cells.get(x + ',' + y + ',' + z) || 0 };
  const put = (x, y, z, id) => cells.set(x + ',' + y + ',' + z, id);
  const stone = S.stateOf('stone'), slab = S.stateOf('stone_slab');
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  // 35: lava and water are not targetable, stone is
  if (Ray.targetable(S.stateOf('lava'))) f.push('lava targetable');
  if (Ray.targetable(S.stateOf('water'))) f.push('water targetable');
  if (!Ray.targetable(stone)) f.push('stone not targetable');
  // 61: start cell is a slab, ray from above enters its top at t=.4; hit point = o + d*t
  put(5, 0, 5, slab);
  let h = Ray.cast(5.5, 0.9, 5.5, 0.6, -1, 0, 5, null, true);
  if (!h || !near(h.dist, 0.4) || !near(h.hx, 5.5 + 0.24) || !near(h.hy, 0.5)) f.push('shapeStart hit point ' + (h && [h.dist, h.hx, h.hy]));
  // 74: upward oblique ray reaches stone above at the right distance
  cells.clear(); put(0, 1, 0, stone);
  h = Ray.cast(0.5, 0.5, 0.5, 0, 1, 0, 5);
  if (!h || !near(h.dist, 0.5) || h.face !== 3) f.push('upward ray dist ' + (h && [h.dist, h.face]));
  h = Ray.cast(0.5, 0.5, 0.5, 0.01, 1, 0.01, 5);
  if (!h || h.y !== 1 || !near(h.dist, 0.5)) f.push('upward oblique dist ' + (h && [h.y, h.dist]));
  // 89: z crosses first while x,y are slower (tMaxY <= tMaxX, tMaxZ < tMaxY)
  cells.clear(); put(0, 0, 1, stone);
  h = Ray.cast(0.5, 0.5, 0.5, 0.1, 0.1, 1, 5);
  if (!h || h.x !== 0 || h.y !== 0 || h.z !== 1 || h.face !== 5) f.push('z-first step ' + (h && [h.x, h.y, h.z, h.face]));
  // 137: x axis matters in the slab test: +x ray into a bottom slab cell at y=.25
  cells.clear(); put(1, 0, 0, slab);
  h = Ray.cast(0.5, 0.25, 0.5, 1, 0, 0, 5);
  if (!h || h.x !== 1 || !near(h.dist, 0.5) || h.face !== 1) f.push('x slab entry ' + (h && [h.x, h.dist, h.face]));
  // 147: origin on the box's z=lo plane, inside the slab: tie at t=0 keeps axis -1 (dominant-axis face)
  cells.clear(); put(5, 0, 5, slab);
  h = Ray.cast(5.5, 0.25, 5.0, 1, 0, 0.1, 5, null, true);
  if (!h || h.face !== 1) f.push('tie at t=0 face ' + (h && h.face));
  return f;
}
const base = all(); let breaks = 0;
const cuts = [
  ['return b !== R.id.water && b !== R.id.lava;', 'return !b !== R.id.water && b !== R.id.lava;'],
  ['ox + dx * h0.t,', 'ox + dx / h0.t,'],
  ['(y + 1 - oy) / dy : (stepY < 0', '(y - 1 - oy) / dy : (stepY < 0'],
  ['if (tMaxY < tMaxZ) { y += stepY;', 'if (!tMaxY < tMaxZ) { y += stepY;'],
  ['for (var a = 0; a < 3; a++) {\n        if (d[a] === 0)', 'for (var a = 1; a < 3; a++) {\n        if (d[a] === 0)'],
  ['if (t1 > tMin) { tMin = t1;', 'if (t1 >= tMin) { tMin = t1;'],
];
for (const [a, b] of cuts) { const r = all(a, b); if (r.length) breaks++; else console.log('NOT CAUGHT: ' + a); }
console.log('rayaudit13027check — baseline ' + (base.length ? 'dirty: ' + base.join('; ') : 'clean') + ', ' + breaks + ' breaks caught');
if (base.length || breaks < cuts.length) { console.log('FAIL rayaudit13027check'); process.exit(1); }
console.log('PASS rayaudit13027check — ' + breaks + ' breaks caught');
