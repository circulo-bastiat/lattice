#!/usr/bin/env node
// collide13458check.mjs — #13458 AUDIT-B11-R4: Entity.adjustMovementForCollisions resolves Z BEFORE X when
// |dx| < |dz| (.decomp Entity.java:837-858); PlayerEntity.adjustMovementForSneaking shaves the requested move in
// 0.05 steps BEFORE collision (not a post-hoc revert). Real path: Ph.move on a stone world.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(patch) {
  const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js', '07_world.js', '14b_physics.js'], patch: patch ? (f, s) => (f === '14b_physics.js' ? patch(s) : s) : undefined });
  const W = M.World, Ph = M.Physics, o = {};
  const STONE = M.States.stateOf('stone');
  W.init(1);
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) { const c = W.makeChunk(cx, cz); c.state = M.CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
  for (let x = -5; x <= 0; x++) for (let z = -5; z <= 5; z++) W.setBlock(x, 7, z, STONE);   // plate: x < 1
  const mk = (x, z) => ({ x, y: 8, z, vx: 0, vy: 0, vz: 0, width: 0.6, height: 1.8, onGround: true });
  // 1. diagonal move round a corner block at x,z in [1,2): |dz| > |dx| so Z is resolved first
  W.setBlock(1, 8, 1, STONE); W.setBlock(1, 9, 1, STONE);
  let e = mk(0.65, 0.65); Ph.move(e, 0.2, 0, 0.4);
  o.zFirst = Math.abs(e.z - 1.05) < 1e-3 && Math.abs(e.x - 0.7) < 1e-3;
  e = mk(0.65, 0.65); Ph.move(e, 0.4, 0, 0.2);   // |dx| >= |dz|: X first, then Z blocked
  o.xFirst = Math.abs(e.x - 1.05) < 1e-3 && Math.abs(e.z - 0.7) < 1e-3;
  // 2. sneak: box [0.2,0.8] asks +0.9, the floor ends at x=1: shaved to 0.75 (box min < 1)
  e = mk(0.5, 0.0); e.edgeGuard = true; Ph.move(e, 0.9, 0, 0);
  o.sneakShave = Math.abs(e.x - 1.25) < 1e-6;
  e = mk(0.5, 0.0); e.edgeGuard = true; Ph.move(e, 0.3, 0, 0);
  o.sneakFree = Math.abs(e.x - 0.8) < 1e-3;
  e = mk(0.5, 0.0); Ph.move(e, 0.9, 0, 0);   // not sneaking: walks off
  o.walkOff = Math.abs(e.x - 1.4) < 1e-3;
  return o;
}
const A = trial(null);
for (const k of Object.keys(A)) ok(A[k], 'scenario ' + k + ' ' + A[k]);
const BR = [
  ['order', 'var zFirst = Math.abs(dx) < Math.abs(dz)', 'var zFirst = false', ['zFirst']],
  ['shave', 'while (dx !== 0 && empty(dx, -sh, 0)) dx = sh05(dx);', '', ['sneakShave']],
  ['guard', 'if (e.edgeGuard && (dx !== 0 || dz !== 0))', 'if (false)', ['sneakShave']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((s) => { if (s.includes(a)) { hit = true; return s.split(a).join(b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
for (const f of fails) console.log('FAIL', f);
console.log(`collide13458check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
