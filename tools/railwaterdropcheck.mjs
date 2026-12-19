#!/usr/bin/env node
// railwaterdropcheck.mjs — #13650: AbstractRailBlock.neighborUpdate drops via World.removeBlock, which leaves
// the cell's fluid state's block: a waterlogged rail that loses its floor becomes WATER, a dry one becomes air.
// Anti-vacuity: with the fix reverted (Rail's removal forced to air) the check must fail ('<n> breaks caught').
import { loadEngine } from './loadsrc.mjs';
let fails = 0, breaks = 0;
function run(forceAir) {
  const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js', '07f_redstone.js', '07zzq_rail.js'], dom: false });
  const R = M.Reg, S = M.States, B = M.Behave;
  const cells = new Map(), k = (x, y, z) => x + ',' + y + ',' + z;
  const world = { getBlock: (x, y, z) => cells.get(k(x, y, z)) || 0,
    setBlock(x, y, z, id) { const o = cells.get(k(x, y, z)) || 0; cells.set(k(x, y, z), id); B.changed(x, y, z, o); return true; }, blockLightAt: () => 15 };
  B.init(world); M.Redstone.init();
  if (forceAir) S.waterIn = new Uint8Array(S.waterIn.length);
  const rail = R.realFirst[R.id.rail], out = [];
  for (let st = rail; st < R.realFirst[R.id.rail + 1]; st++) {
    if (M.Behave.propName(st, 'shape') !== 'north_south') continue;
    const wl = M.Behave.propName(st, 'waterlogged') === 'true';
    cells.clear(); cells.set(k(0, 0, 0), st);   // no floor at y=-1: shouldDropRail
    M.Rail.neighborUpdate(0, 0, 0, S.stateOf('stone'));
    out.push([wl, world.getBlock(0, 0, 0)]);
  }
  return { out, water: S.stateOf('water') };
}
function good(r) { return r.out.length === 2 && r.out.every(([wl, b]) => b === (wl ? r.water : 0)); }
const r = run(false);
if (!good(r)) { fails++; console.log('FAIL: waterlogged rail drop result', JSON.stringify(r)); }
if (good(run(true))) console.log('FAIL: anti-vacuity, reverted fix not caught'); else { breaks++; console.log('   ✓ break caught: waterlogged rail leaves air'); }
console.log('railwaterdropcheck: 2 assertions, ' + fails + ' failures, ' + breaks + ' breaks caught');
process.exit(fails || !breaks ? 1 : 0);
