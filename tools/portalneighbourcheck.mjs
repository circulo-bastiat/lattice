#!/usr/bin/env node
// portalneighbourcheck.mjs - #13647: NetherPortalBlock.getStateForNeighborUpdate (.decomp NetherPortalBlock) through the real
// path (Behave.changed / updateShape on a hand-built world, shipped 07b_behaviour.js + 07zzo_portal.js): a lit portal turns
// to air when its frame is broken, and stays when only a perpendicular-axis neighbour changes. Anti-vacuity: the rule is
// cut in the real source text and the scenes must go wrong ("<n> breaks caught").
import { loadEngine } from './loadsrc.mjs';
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '07zzo_portal.js', '07b_behaviour.js', '07c_blockentity.js', '07d_mining.js', '07e_loot.js'];
function trial(patch) {
  const M = loadEngine({ extra: EXTRA, dom: false, ...(patch ? { patch } : {}) });
  const R = M.Reg, B = M.Behave, N = 48, MID = 24, cells = new Uint16Array(N * N * N);
  const idx = (x, y, z) => (((y + MID) * N + (z + MID)) * N + (x + MID));
  const W = M.World = {
    getBlock: (x, y, z) => cells[idx(x, y, z)],
    setBlock(x, y, z, id) { const old = cells[idx(x, y, z)]; cells[idx(x, y, z)] = id; B.changed(x, y, z, old); return true; },
    poke(x, y, z, id) { cells[idx(x, y, z)] = id; }
  };
  B.init(W); B.clearSchedule();
  const def = (n) => R.realFirst[R.id[n]] + R.defaultState[R.id[n]];
  const portal = (axis) => R.realFirst[R.id.nether_portal] + (axis === 'z' ? 1 : 0);
  const frame = (axis) => {
    cells.fill(0);
    const c = (i, y) => (axis === 'x' ? [i, y, 0] : [0, y, i]);
    for (let i = 0; i < 2; i++) { W.poke(...c(i, -1), def('obsidian')); W.poke(...c(i, 3), def('obsidian')); for (let y = 0; y < 3; y++) W.poke(...c(i, y), portal(axis)); }
    for (let y = -1; y <= 3; y++) { W.poke(...c(-1, y), def('obsidian')); W.poke(...c(2, y), def('obsidian')); }
    return c;
  };
  const lit = () => { let n = 0; for (const v of cells) if (v && M.States.block[v] === R.id.nether_portal) n++; return n; };
  const r = {};
  for (const axis of ['x', 'z']) {
    let c = frame(axis); r[axis + 'Start'] = lit() === 6;
    W.setBlock(...c(0, -1), 0); r[axis + 'FloorBreak'] = lit() === 0;
    c = frame(axis); W.setBlock(...c(-1, 1), 0); r[axis + 'SideBreak'] = lit() === 0;
    c = frame(axis); W.setBlock(...c(1, 3), 0); r[axis + 'TopBreak'] = lit() === 0;
    c = frame(axis); const perp = axis === 'x' ? [0, 1, 1] : [1, 1, 0];
    W.setBlock(...perp, def('stone')); r[axis + 'PerpKeeps'] = lit() === 6;
    W.setBlock(...perp, 0); r[axis + 'PerpAirKeeps'] = lit() === 6;
    c = frame(axis); W.poke(...c(0, -1), 0); W.setBlock(...perp, def('stone')); r[axis + 'PerpExemptWhenBroken'] = lit() === 6;
    c = frame(axis); W.poke(...c(0, -1), 0); W.setBlock(...c(0, 1), portal(axis)); r[axis + 'PortalNeighborKeeps'] = lit() === 6;
  }
  for (const fn of ['fire', 'soul_fire']) {
    const c = frame('x'); for (let y = 0; y < 3; y++) for (let i = 0; i < 2; i++) W.poke(...c(i, y), 0);
    W.setBlock(0, 0, 0, def(fn)); r[fn + 'Lights'] = lit() === 6;
  }
  return r;
}
const base = trial(); const bad = Object.keys(base).filter((k) => !base[k]);
if (bad.length) { console.log('portalneighbourcheck FAIL: ' + bad.join(', ')); process.exit(1); }
const cuts = [['return 0;\n      return state;\n    }', 'return state;\n      return state;\n    }'], ['wasAlreadyValid()) return 0', 'wasAlreadyValid() || true) return 0'],
  ['!(pax !== fax && fax !== \'y\')', 'true'], ["fax !== 'y'", 'true'], ['!(pax !== fax', '!(false'], ['S.block[pn] !== R.id.nether_portal &&', ''], ['(S.block[self] === B.FIRE || S.block[self] === NS.Reg.id.soul_fire) && !fireQuiet && NS.PortalFrame', 'S.block[self] === B.FIRE && !fireQuiet && NS.PortalFrame']];
let caught = 0;
const src = (await import('node:fs')).readFileSync(new URL('../src/07b_behaviour.js', import.meta.url), 'utf8');
for (const [a, b] of cuts) {
  if (!src.includes(a)) { console.log('portalneighbourcheck FAIL: cut target missing: ' + a); process.exit(1); }
  const r = trial((f, s) => (f === '07b_behaviour.js' ? s.replace(a, b) : s));
  if (Object.values(r).some((v) => !v)) caught++; else console.log('NOT caught: ' + a);
}
if (caught !== cuts.length) { console.log('portalneighbourcheck FAIL: ' + caught + '/' + cuts.length + ' breaks caught'); process.exit(1); }
console.log('portalneighbourcheck ok: ' + Object.keys(base).length + ' scenes, ' + caught + ' breaks caught');
