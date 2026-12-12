#!/usr/bin/env node
// pistonfinish12935check.mjs — #12935: PistonBlockEntity.finish() (the early finish PistonBlock.onSyncedBlockEvent calls):
// a SOURCE entity leaves air, a plain moving block lands, and nothing happens once lastProgress >= 1.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const F = '07g_piston.js';
const EXTRA = ['02f_tags.js', '02g_items.js', '07b_behaviour.js', '07c_blockentity.js', '14b_physics.js', '14f_inventory.js', '07f_redstone.js', '07g_piston.js'];
function trial(patch) {
  const M = loadEngine({ extra: EXTRA, dom: false, ...(patch ? { patch } : {}) });
  const cells = new Map(); const k = (x, y, z) => x + ',' + y + ',' + z;
  const w = { get: (x, y, z) => cells.get(k(x, y, z)) || 0, set: (x, y, z, s) => cells.set(k(x, y, z), s) };
  w.getBlock = w.get; w.setBlock = w.set;
  M.Behave.init(w); M.BlockEntities.init(); M.Redstone.init(); M.Piston.init();
  const S = M.States, P = M.Piston, BE = M.BlockEntities;
  const name = (x, y, z) => { const s = w.get(x, y, z); return s === 0 ? 'air' : M.Reg.names[S.block[s]]; };
  const mov = S.stateOf('moving_piston');
  const rig = (src, last) => {
    w.set(1, 0, 0, mov);
    const e = BE.create(1, 0, 0, 'piston');
    e.movedState = S.stateOf('stone'); e.dir = 5; e.extending = true; e.source = src; e.progress = last; e.lastProgress = last;
  };
  const o = {};
  rig(true, 0.5); P.finishMoving(1, 0, 0, true); o.sourceAir = name(1, 0, 0) === 'air';
  rig(false, 0.5); P.finishMoving(1, 0, 0, true); o.plainLands = name(1, 0, 0) === 'stone';
  rig(false, 1); P.finishMoving(1, 0, 0, true); o.doneNoop = name(1, 0, 0) === 'moving_piston';
  rig(true, 1); P.finishMoving(1, 0, 0); o.naturalSource = name(1, 0, 0) === 'stone';
  return o;
}
const A = trial(null);
for (const key of Object.keys(A)) ok(A[key], 'scenario ' + key + ' ' + JSON.stringify(A));
const BR = [
  ['sourceKept', "var put = (early && e.source) ? 0 : e.movedState;", "var put = e.movedState;", ['sourceAir']],
  ['noGuard', "if (early && e.lastProgress >= 1) return false;", "", ['doneNoop']],
  ['alwaysAir', "var put = (early && e.source) ? 0 : e.movedState;", "var put = e.source ? 0 : e.movedState;", ['naturalSource']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((f, s) => { if (f === F && s.includes(a)) { hit = true; return s.replace(a, b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key + ' ' + JSON.stringify(X));
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `pistonfinish12935check: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
