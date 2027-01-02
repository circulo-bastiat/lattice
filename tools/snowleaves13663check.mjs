#!/usr/bin/env node
// snowleaves13663check.mjs — #13663: SnowBlock.canPlaceAt uses the COLLISION shape (isFaceFullSquare), so snow
// stands on leaves although leaves' support shape is empty. Through World.canSurvive.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(patch) {
  const M = loadEngine({ extra: ['02f_tags.js', '07_world.js'], dom: false, ...(patch ? { patch } : {}) });
  const S = M.States, W = M.World, o = {};
  const cells = new Map(); const k = (x, y, z) => x + ',' + y + ',' + z;
  W.getBlock = (x, y, z) => cells.get(k(x, y, z)) || 0;
  W.loadedAt = () => true;
  const on = (below) => { cells.clear(); cells.set(k(0, 0, 0), S.stateOf(below)); return W.canSurvive(0, 1, 0, S.stateOf('snow')); };
  o.leaves = on('oak_leaves') === true;
  o.spruce = on('spruce_leaves') === true;
  o.stone = on('stone') === true;
  o.fence = on('oak_fence') === false;
  o.ice = on('ice') === false;
  return o;
}
const A = trial(null);
for (const q of Object.keys(A)) ok(A[q], 'scenario ' + q + ' ' + JSON.stringify(A));
const F = '02k_survive.js', a = 'if (SR.leavesBlocks && SR.leavesBlocks[bb] === 1) return 1;';
for (const [key, expect] of [['leaves', ['leaves', 'spruce']]]) {
  breaks++; let hit = false, X;
  try { X = trial((f, s) => { if (f === F && s.includes(a)) { hit = true; return s.replace(a, ''); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]); ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `snowleaves13663check: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
