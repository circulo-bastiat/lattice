#!/usr/bin/env node
// lithiumcollcheck.mjs — #13379 LITHIUM-7: EL.pushHits through the spatial index == brute scan (order included), 2000 random sets.
// all-filters-first scan on N random entity layouts; a deliberately perturbed copy must be caught.
import { loadEngine } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MCLITE_ROOT } from './loadsrc.mjs';
const ASSETS = join(MCLITE_ROOT, 'assets');
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '14d_survival.js', '07b_behaviour.js', '07_world.js',
  '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '07m_breed.js', '07r_mount.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8')) });
M.Entities.init(); M.EntityList.init();
const EL = M.EntityList, Ph = M.Physics;
let bad = 0; const t = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
let seed = 777; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const types = ['cow', 'pig', 'zombie', 'villager', 'bat', 'item', 'sheep'];
function run(brk) {
  let same = 0, diff = 0, hits = 0;
  for (let k = 0; k < 2000; k++) {
    EL.list.length = 0;
    const n = 5 + (rnd() * 80 | 0), span = 4 + rnd() * 40;
    const mk = i => { const ty = types[rnd() * types.length | 0];
      const o = { id: i + 1, type: ty, x: (rnd() - 0.5) * span, y: rnd() * 2, z: (rnd() - 0.5) * span, width: 0.3 + rnd() * 0.9, height: 0.3 + rnd() * 1.8, vx: 0, vy: 0, vz: 0 };
      if (ty !== 'item') o.maxHealth = 10; if (rnd() < 0.05) o.removed = true; return o; };
    for (let i = 0; i < n; i++) EL.list.push(mk(i));
    EL.indexBuild();
    // moves (kept in step), spawns mid-pass
    for (const o of EL.list) if (rnd() < 0.3) { o.x += (rnd() - 0.5) * 12; o.z += (rnd() - 0.5) * 12; EL.indexMoved(o); }
    for (let i = 0; i < 3; i++) if (rnd() < 0.5) EL.list.push(mk(n + i));
    for (let q = 0; q < 3; q++) {
      const e = EL.list[rnd() * EL.list.length | 0];
      EL.useIndex = false; const b = EL.pushHits(e); EL.useIndex = true;
      if (brk === 1) { const o = EL.list[rnd() * EL.list.length | 0]; o.x += 9; }           // unreported move
      if (brk === 2) EL.INDEX_MARGIN = -20;                                                   // index too tight
      let a = EL.pushHits(e);
      if (brk === 3) a = a.slice().reverse();                                                 // wrong order
      EL.INDEX_MARGIN = 2;
      if (a.length === b.length && a.every((x, i) => x === b[i])) same++; else diff++;
      if (b.length) hits++;
    }
    EL.indexEnd();
  }
  return { same, diff, hits };
}
const ok = run(0);
t(ok.diff === 0, `${ok.diff} differ`); t(ok.hits > 500, 'sparse ' + ok.hits);
let caught = 0;
for (const b of [1, 2, 3]) if (run(b).diff > 0) caught++;
t(caught === 3, 'breaks caught only ' + caught);
t(EL.nearby(0, 1, 0, 1) === null, 'index must be off outside a tick');
console.log(`${ok.same} identical queries, ${bad} failures, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
