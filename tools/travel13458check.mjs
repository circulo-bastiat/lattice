#!/usr/bin/env node
// travel13458check.mjs — #13458: LivingEntity.travel vs 14b_physics. A climbable with jump/horizontal collision
// sets vy = 0.2 before gravity (applyMovementInput); shallow lava runs method_26317 (-g/16) before the -g/4;
// the glide gravity honours slow falling. Real path: Ph.tick.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(patch) {
  const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js', '07_world.js', '14b_physics.js'], patch: patch ? (f, s) => (f === '14b_physics.js' ? patch(s) : s) : undefined });
  const W = M.World, Ph = M.Physics, o = {};
  W.init(1);
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) { const c = W.makeChunk(cx, cz); c.state = M.CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
  const S = M.States;
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) W.setBlock(x, 7, z, S.stateOf('stone'));
  const mk = (x, y, z) => ({ x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, width: 0.6, height: 1.8, onGround: true, mode: 0, health: 20 });
  const cmd = (o2) => Object.assign({ fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false }, o2);
  // ladder at (0,8..10,0) on a stone back wall at z=1; jump on it: vy = (0.2 - 0.08) * 0.98
  for (let y = 8; y <= 10; y++) { W.setBlock(0, y, 1, S.stateOf('stone')); W.setBlock(0, y, 0, S.stateOf('ladder', { facing: 'north' })); }
  let e = mk(0.5, 8, 0.5); e.onGround = false; e.vy = -0.2;
  Ph.tick(e, cmd({ jump: true }));
  o.ladderUp = Math.abs(e.vy - 0.12 * 0.98) < 1e-6;
  // shallow lava (1 block deep, source at y=8): vy 0 -> *0.8, -0.08/16, then -0.08/4, then *0.98 is not applied
  for (let y = 8; y <= 12; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) if (!(x === 0 && z === 0 && y <= 10 && false)) W.setBlock(x, y, z, 0);
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) W.setBlock(x, 8, z, S.stateOf('lava', { level: '0' }));
  e = mk(0.5, 8, 0.5); e.onGround = false; e.vy = 0;
  Ph.tick(e, cmd({}));
  o.lavaSettle = e.inLava && Math.abs(e.vy - (-0.08 / 16 - 0.08 / 4)) < 1e-6;
  return o;
}
const A = trial(null);
for (const k of Object.keys(A)) ok(A[k], 'scenario ' + k + ' ' + A[k]);
const BR = [
  ['noladder', "if ((e.horizontalCollision || cmd.jump) && Ph.onClimbable(e)) e.vy = 0.2;", '', ['ladderUp']],
  ['nolava16', "else e.vy -= g / 16;", "else e.vy -= 0;", ['lavaSettle']],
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
console.log(`travel13458check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
