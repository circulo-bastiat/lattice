#!/usr/bin/env node
// golempatterncheck.mjs — #13218: BlockPattern.searchAround's 24 orientations for the snow/iron golem,
// driven through SG.onBlockAdded on a stub World. Anti-vacuity: source breaks must turn scenarios red.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const F = '07zq_snowgolem.js';
function trial(patch) {
  const M = loadEngine({ extra: ['07zq_snowgolem.js'], dom: false, ...(patch ? { patch } : {}) });
  const S = M.States, SG = M.SnowGolem, o = {};
  const cells = new Map(); const k = (x, y, z) => x + ',' + y + ',' + z;
  M.World = { getBlock: (x, y, z) => cells.get(k(x, y, z)) || 0, setBlock: (x, y, z, s) => { if (s) cells.set(k(x, y, z), s); else cells.delete(k(x, y, z)); } };
  let spawned = [];
  M.EntityList = { spawn: (t, x, y, z) => { const e = { type: t, x, y, z }; spawned.push(e); return e; } };
  const reset = () => { cells.clear(); spawned = []; };
  const put = (x, y, z, n) => cells.set(k(x, y, z), S.stateOf(n));
  const left = () => cells.size;
  // snow row along +X, head placed last at the end; and along -Z
  reset(); put(0, 5, 0, 'snow_block'); put(1, 5, 0, 'snow_block'); put(2, 5, 0, 'carved_pumpkin');
  let g = SG.onBlockAdded(2, 5, 0);
  o.snowX = !!g && g.type === 'snow_golem' && left() === 0 && g.x === 0.5 && g.y === 5.05 && g.z === 0.5;
  reset(); put(3, 5, 3, 'snow_block'); put(3, 5, 2, 'snow_block'); put(3, 5, 1, 'jack_o_lantern');
  g = SG.onBlockAdded(3, 5, 1); o.snowZ = !!g && left() === 0;
  reset(); put(0, 5, 0, 'snow_block'); put(0, 6, 0, 'snow_block'); put(0, 4, 0, 'carved_pumpkin'); // upside-down
  g = SG.onBlockAdded(0, 4, 0); o.snowDown = !!g && left() === 0;
  reset(); put(0, 5, 0, 'snow_block'); put(0, 6, 0, 'snow_block'); put(0, 7, 0, 'carved_pumpkin');
  g = SG.onBlockAdded(0, 7, 0); o.snowUp = !!g && left() === 0 && g.y === 5.05;
  // L-shape does not build
  reset(); put(0, 5, 0, 'snow_block'); put(1, 5, 0, 'snow_block'); put(1, 6, 0, 'carved_pumpkin');
  g = SG.onBlockAdded(1, 6, 0); o.snowL = g === null && left() === 3;
  // iron T in the XY plane (arms along y), stem along x; head at the end of one arm... T lying: bar vertical at x=0
  reset(); for (const y of [4, 5, 6]) put(0, y, 0, 'iron_block'); put(1, 5, 0, 'iron_block');
  put(-1, 5, 0, 'carved_pumpkin'); // head on the opposite side of the bar from the stem
  g = SG.onBlockAdded(-1, 5, 0); o.ironSide = !!g && g.type === 'iron_golem' && left() === 0;
  // upside-down T
  reset(); for (const x of [-1, 0, 1]) put(x, 6, 0, 'iron_block'); put(0, 7, 0, 'iron_block');
  put(0, 5, 0, 'carved_pumpkin');
  g = SG.onBlockAdded(0, 5, 0); o.ironDown = !!g && left() === 0;
  // upright T still works and clears only the 5 blocks + head
  reset(); for (const x of [-1, 0, 1]) put(x, 6, 0, 'iron_block'); put(0, 5, 0, 'iron_block');
  put(0, 7, 0, 'carved_pumpkin'); put(5, 5, 5, 'stone');
  g = SG.onBlockAdded(0, 7, 0); o.ironUp = !!g && left() === 1 && g.y === 5.05;
  // stem neighbour non-air blocks
  reset(); for (const x of [-1, 0, 1]) put(x, 6, 0, 'iron_block'); put(0, 5, 0, 'iron_block');
  put(0, 7, 0, 'carved_pumpkin'); put(1, 5, 0, 'stone');
  o.ironBlocked = SG.onBlockAdded(0, 7, 0) === null && left() === 6;
  return o;
}
const A = trial(null);
for (const k of Object.keys(A)) ok(A[k], 'scenario ' + k + ' ' + JSON.stringify(A));
const BR = [
  ['onlyUp', 'if (f[0] * u[0] + f[1] * u[1] + f[2] * u[2] !== 0) continue;', 'if (f[0] * u[0] + f[1] * u[1] + f[2] * u[2] !== 0 || u[1] !== 1) continue;', ['snowX', 'snowZ', 'snowDown', 'ironSide', 'ironDown']],
  ['noAir', "'~': isAirName", "'~': function () { return true; }", ['ironBlocked']],
  ['snowBody', "return n === 'snow_block'; }", "return true; }", ['snowL']],
  ['noClear', 'm.all.forEach(function (c) { clear(c[0], c[1], c[2]); });', '', ['ironUp']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((f, s) => { if (f === F && s.includes(a)) { hit = true; return s.replace(a, b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key + ' ' + JSON.stringify(X));
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `golempatterncheck: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
