#!/usr/bin/env node
// dripstonefallcheck.mjs — #13638: PointedDripstoneBlock.scheduledTick: an unsupported stalagmite is
// world.breakBlock(pos,true) (break + drop, waterlogged keeps water); a falling stalactite's cells become
// their fluid state (spawnFromBlock), not air. Anti-vacuity: each is re-run with the input broken.
import { loadEngine, initRegistry } from './loadsrc.mjs';
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const brk = (c, m) => { if (c) { breaks++; console.log('   ✓ anti-vacuity: ' + m); } else fails.push('NOT CAUGHT: ' + m); };
const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js', '07zzi_dripstone.js'], dom: false });
initRegistry(M);
const S = M.States, D = M.Dripstone;
let CELLS = new Map(); const key = (x, y, z) => x + ',' + y + ',' + z;
M.World = { getBlock: (x, y, z) => CELLS.get(key(x, y, z)) || 0, setBlock: (x, y, z, s) => { CELLS.set(key(x, y, z), s); return true; } };
let broken = [];
M.Use = { breakForFluid: (x, y, z, st) => { broken.push(st); } };
D.noHurt = true;
const water = S.stateOf('water');
const mk = (th, dn, wl) => S.withLocal('pointed_dripstone', th * 4 + (dn ? 2 : 0) + (wl ? 0 : 1));
function stalagmite(wl, supported) {
  CELLS = new Map(); broken = [];
  const st = mk(1, false, wl); CELLS.set(key(0, 5, 0), st);
  if (supported) CELLS.set(key(0, 4, 0), S.stateOf('stone'));
  D.scheduledTick(0, 5, 0); return CELLS.get(key(0, 5, 0)) || 0;
}
ok(stalagmite(false, false) === 0 && broken.length === 1, 'unsupported stalagmite breaks through breakBlock (drop path)');
ok(stalagmite(true, false) === water && broken.length === 1, 'waterlogged stalagmite leaves water');
brk(stalagmite(false, true) !== 0 && broken.length === 0, 'supported stalagmite stays');
function fall(wl) {
  CELLS = new Map(); CELLS.set(key(0, 9, 0), mk(1, true, wl)); CELLS.set(key(0, 10, 0), mk(3, true, wl));
  D.scheduledTick(0, 9, 0); return [CELLS.get(key(0, 9, 0)) || 0, CELLS.get(key(0, 10, 0)) || 0];
}
ok(fall(false)[0] === 0, 'dry stalactite tip cell becomes air');
ok(fall(true)[0] === water, 'waterlogged stalactite tip cell becomes water');
brk(fall(false)[0] !== water, 'dry stalactite does not leave water');
if (fails.length) { console.log(fails.join('\n')); console.log('FAIL'); process.exit(1); }
console.log(`${pass} checks passed, 0 failures, ${breaks} breaks caught`);
