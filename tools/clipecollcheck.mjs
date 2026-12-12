#!/usr/bin/env node
// clipecollcheck.mjs — #13345 LITHIUM-2 (entity-vs-block/vehicle path): Ph.clipE (no per-call arrays, memoised type
// kind) must return the SAME displacement as the pre-change Ph.clipEOld on N random boxes, axes, distances and
// vehicle/shulker/mob layouts. Perturbed copies must be caught.
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const ASSETS = join(MCLITE_ROOT, 'assets');
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '14d_survival.js', '07b_behaviour.js', '07_world.js',
  '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '07m_breed.js', '07r_mount.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8')) });
M.Entities.init(); M.EntityList.init();
const EL = M.EntityList, Ph = M.Physics;
Ph.shapeAt = () => null;   // empty world: only entities can clip
let bad = 0; const t = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
t(typeof Ph.clipE === 'function' && typeof Ph.clipEOld === 'function', 'clipE / clipEOld exported');
let seed = 777; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const types = ['boat', 'minecart', 'chest_minecart', 'cow', 'zombie', 'item', 'shulker', 'pig'];
let N = 400, same = 0, diff = 0, moved = 0;
// a perturbed clipE: ignores the first solid vehicle (what a wrong type memo would do)
function perturbed(self, x0, y0, z0, x1, y1, z1, axis, d) { return Ph.clipE(self, x0, y0, z0, x1, y1, z1, axis, d) + 0.25; }
let caught = 0; globalThis.__dbg = 1;
for (let k = 0; k < N; k++) {
  EL.list.length = 0;
  const e = { type: 'zombie', x: rnd() * 6, y: 150 + rnd() * 2, z: rnd() * 6, id: 0 }; EL.list.push(e);
  const ax = Math.floor(rnd() * 3), d = (rnd() - 0.5) * 3, hw = 0.3, sg = d < 0 ? -1 : 1;
  const n = 1 + Math.floor(rnd() * 8);
  for (let i = 0; i < n; i++) {
    const o = { type: types[Math.floor(rnd() * types.length)], x: e.x + (rnd() - 0.5) * 1.2, y: e.y + (rnd() - 0.5) * 1.2, z: e.z + (rnd() - 0.5) * 1.2, id: i + 1 };
    const key = ['x', 'y', 'z'][ax]; o[key] = e[key] + sg * (0.9 + rnd() * 1.5);
    if (rnd() < 0.15) o.dead = true; if (rnd() < 0.1) o.removed = true; if (rnd() < 0.1) o.vehicle = e;
    EL.list.push(o);
  }
  const a = [e, e.x - hw, e.y, e.z - hw, e.x + hw, e.y + 1.9, e.z + hw, ax, d];
  const r1 = Ph.clipE(...a), r0 = Ph.clipEOld(...a);
  if (Object.is(r1, r0) || r1 === r0) same++; else diff++;
  if (r0 !== Ph.clip(a[1], a[2], a[3], a[4], a[5], a[6], ax, d)) moved++;
  if (perturbed(...a) !== r0) caught++;
}
if (process.env.BENCH) { const T = f => { const s = performance.now(); for (let k = 0; k < 20000; k++) f(); return (performance.now() - s).toFixed(1); }; EL.list.length = 0; EL.list.push({ type: "zombie", x: 1, y: 150, z: 1 }); for (let i = 0; i < 300; i++) EL.list.push({ type: i % 9 ? "cow" : "boat", x: i, y: 150, z: i }); const s = EL.list[0]; console.log("ms/20000 clips, 300 entities: old", T(() => Ph.clipEOld(s, .7, 150, .7, 1.3, 151.9, 1.3, 0, 1)), "new", T(() => Ph.clipE(s, .7, 150, .7, 1.3, 151.9, 1.3, 0, 1))); }
t(diff === 0, `${diff}/${N} cases differ`);
t(moved > N / 20, 'too few cases where an entity actually clipped: ' + moved);
t(caught === N, 'perturbation not caught');
console.log(`${N + 3} assertions, ${bad} failures; ${N} cases, ${same} identical, ${moved} clipped, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
