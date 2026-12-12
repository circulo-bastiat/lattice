#!/usr/bin/env node
// #13452: CauldronBehavior.registerBucketBehavior is on the EMPTY, WATER, LAVA and POWDER_SNOW maps, so a full bucket
// on ANY cauldron kind swaps in that fluid (water cauldron + lava bucket -> lava cauldron, level 3 water + water bucket
// -> bucket spent); fillCauldron emits FLUID_PLACE.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const AS = join(MCLITE_ROOT, 'assets');
function trial(patch) {
  const E = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js', '14b_physics.js', '14j_combat.js', '14f_inventory.js', '14l_use.js'], dom: false, ...(patch ? { patch } : {}) });
  E.Items.init({ items: readFileSync(join(AS, 'items.bin')).toString('base64'), itemsBytes: JSON.parse(readFileSync(join(AS, 'items.meta.json'), 'utf8')).rawBytes });
  const S = E.States, U = E.Use, IT = E.Items, Iv = E.Inventory, R = E.Reg;
  const cells = new Map(), k = (x, y, z) => x + ',' + y + ',' + z;
  const W = { getBlock: (x, y, z) => cells.get(k(x, y, z)) || 0, setBlock: (x, y, z, s) => { cells.set(k(x, y, z), s); return true; } };
  E.World = W; E.Behave.init(W); U.init(W);
  const ev = []; E.GameEvent = { emit: (n) => ev.push(n) };
  const run = (stateName, level, item) => {
    let st = S.stateOf(stateName); if (level) { st = S.stateOf(stateName); for (const p of []) ; }
    cells.set(k(0, 10, 0), st);
    const P = { inventory: Iv.create(), slot: 0, x: 0, y: 11, z: 0, instabuild: false };
    const held = { i: IT.of(item), n: 1 }; Iv.setItem(P.inventory, 0, held);
    ev.length = 0;
    const r = U.blockUse(P, 0, 10, 0, st, held);
    return { r, name: R.names[S.block[cells.get(k(0, 10, 0))]], held: Iv.getItem ? Iv.getItem(P.inventory, 0) : null, ev: ev.slice(), IT };
  };
  const o = {};
  let a = run('water_cauldron', 0, 'lava_bucket'); o.waterToLava = a.r === true && a.name === 'lava_cauldron';
  a = run('lava_cauldron', 0, 'water_bucket'); o.lavaToWater = a.r === true && a.name === 'water_cauldron';
  a = run('cauldron', 0, 'water_bucket'); o.emptyFill = a.name === 'water_cauldron'; o.fillEvent = a.ev.includes('fluid_place');
  return o;
}
const o = trial(); const fails = Object.keys(o).filter(k => !o[k]);
let caught = 0;
for (const p of [[/if \(fillTo\) \{/, "if (fillTo && bname === 'cauldron') {"], [/(Use\.openStat\('fill_cauldron'\);[^\n]*\n)\s*if \(NS\.GameEvent\)[^\n]*FLUID_PLACE/, '$1']]) {
  try { const b = trial((f, s) => /14l_use/.test(f) ? s.replace(p[0], p[1]) : s); if (Object.values(b).some(v => !v)) caught++; } catch (e) { caught++; }
}
console.log(fails.length ? 'FAIL ' + fails.join(',') : 'cauldron13452check: ' + Object.keys(o).length + ' assertions, 0 failures, ' + caught + ' breaks caught');
process.exit(fails.length || caught < 2 ? 1 : 0);
