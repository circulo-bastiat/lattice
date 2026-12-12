#!/usr/bin/env node
// pistonland13432check.mjs — #13432: PistonBlockEntity.tick landing = Block.postProcessState + waterlogged strip;
// early finish() post-processes without the strip; the retract's head-cell removeBlock removes whatever is there.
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
  const S = M.States, P = M.Piston, BE = M.BlockEntities, B = M.Behave;
  const mov = S.stateOf('moving_piston');
  const rig = (st, src) => {
    w.set(1, 0, 0, mov);
    const e = BE.create(1, 0, 0, 'piston');
    e.movedState = st; e.dir = 5; e.extending = true; e.source = !!src; e.progress = 0.5; e.lastProgress = 0.5;
  };
  const o = {};
  const slab = B.setProp(S.stateOf('oak_slab'), 'waterlogged', true);
  rig(slab); e1(); function e1() { const e = BE.get(1, 0, 0); e.progress = 1; e.lastProgress = 1; }
  P.finishMoving(1, 0, 0); o.stripped = B.propName(w.get(1, 0, 0), 'waterlogged') === 'false';
  rig(slab); P.finishMoving(1, 0, 0, true); o.earlyKeeps = B.propName(w.get(1, 0, 0), 'waterlogged') === 'true';
  w.set(2, 0, 0, S.stateOf('oak_fence'));
  rig(S.stateOf('oak_fence')); e1(); P.finishMoving(1, 0, 0);
  o.fenceConnects = B.propName(w.get(1, 0, 0), 'east') === 'true';
  // getHeadBlockState: a retracting source piston's head has SHORT = progress > 0.25
  if (M.Physics && M.Physics.shapesFor) {
    const orig = M.Physics.shapesFor; let seen = null;
    M.Physics.shapesFor = (st) => { seen = st; return orig.call(M.Physics, st); };
    const probe = (pr) => { rig(S.stateOf('piston'), true); const e = BE.get(1, 0, 0); e.extending = false; e.progress = pr; e.lastProgress = pr; seen = null; P.pushEntities(1, 0, 0, e, pr + 0.5); return seen && B.propName(seen, 'short'); };
    o.shortHead = probe(0.5) === 'true' && probe(0.2) === 'false';
  } else o.shortHead = false;
  return o;
}
const A = trial(null);
for (const key of Object.keys(A)) ok(A[key], 'scenario ' + key + ' ' + JSON.stringify(A));
const BR = [
  ['noStrip', "if (!early && put !== 0 && B.propName(put, 'waterlogged') === 'true')", "if (false)", ['stripped']],
  ['stripEarly', "if (!early && put !== 0 && B.propName(put, 'waterlogged') === 'true')", "if (put !== 0 && B.propName(put, 'waterlogged') === 'true')", ['earlyKeeps']],
  ['noPostProcess', "if (put !== 0 && B.updateShape) {", "if (false) {", ['fenceConnects']],
  ['noShort', "'short', e.progress > 0.25)", "'short', false)", ['shortHead']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((f, s) => { if (f === F && s.includes(a)) { hit = true; return s.replace(a, b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key + ' ' + JSON.stringify(X));
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `pistonland13432check: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
