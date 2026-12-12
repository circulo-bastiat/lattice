#!/usr/bin/env node
// lithiumcollcheck.mjs — #13345 LITHIUM-2: the entity-vs-entity candidate scan (EL.pushHits) must equal the old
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
// the pre-#13345 scan, verbatim in behaviour
function ref(e, tweak) {
  const hit = [];
  const pushable = o => !o.removed && !o.dead && !o.spectator && o.type !== 'bat' && o.type !== 'shulker' && !(Ph.onClimbable && Ph.onClimbable(o));
  for (const o of EL.list) {
    const isCart = !!(M.Minecart && M.Minecart.isCart(o.type));
    if (o === e || (o.maxHealth === undefined && !isCart) || !pushable(o)) continue;
    if (M.Scoreboard && !M.Scoreboard.canBePushedBy(e, o)) continue;
    if (!Ph.boxesOverlap(e, o)) continue;
    if (tweak && o.type === 'cow') continue;
    hit.push(o);
  }
  return hit;
}
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const types = ['cow', 'pig', 'sheep', 'chicken', 'zombie', 'villager', 'skeleton', 'spider', 'bat', 'item'];
let same = 0, diff = 0, caught = 0, withHits = 0;
const N = 300;
for (let k = 0; k < N; k++) {
  EL.list.length = 0;
  const n = 5 + (rnd() * 40 | 0);
  for (let i = 0; i < n; i++) {
    const ty = types[rnd() * types.length | 0];
    const o = { id: i + 1, type: ty, x: rnd() * 4, y: rnd() * 2, z: rnd() * 4, width: 0.3 + rnd() * 0.9, height: 0.3 + rnd() * 1.8, vx: 0, vy: 0, vz: 0 };
    if (ty !== 'item') o.maxHealth = 10;
    if (rnd() < 0.1) o.dead = true; if (rnd() < 0.05) o.spectator = true; if (rnd() < 0.05) o.removed = true;
    EL.list.push(o);
  }
  const e = EL.list[0];
  const a = EL.pushHits(e), b = ref(e);
  if (a.length === b.length && a.every((x, i) => x === b[i])) same++; else diff++;
  if (b.length) withHits++;
  const c = ref(e, true);
  if (c.length !== b.length) caught++;
}
t(diff === 0, `${diff}/${N} layouts differ`);
t(withHits > N / 2, 'layouts too sparse: ' + withHits);
t(caught >= 5, 'perturbation not caught enough: ' + caught);
console.log(`${N + 2} assertions, ${bad} failures; ${N} layouts, ${same} identical, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
