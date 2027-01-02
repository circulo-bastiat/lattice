#!/usr/bin/env node
// flyspeedcheck.mjs — #14019: creative flight speeds vs vanilla's recurrence. PlayerAbilities flySpeed 0.05; sprinting doubles the
// movement speed (x2); LivingEntity.travel(flying): updateVelocity(speed) adds speed*input, move, v*=0.91 (horizontal); vertical push flySpeed*3
// (sneak/jump), vy*0.6 after the move. 20 ticks of forward flight are compared with that recurrence.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = readFileSync(join(ROOT, 'src/14b_physics.js'), 'utf8');
function load(src) {
  const NS = {};
  new Function('MCL', readFileSync(join(ROOT, 'src/00_ns.js'), 'utf8'))(NS);
  new Function('MCL', src)(NS);
  const Ph = NS.Physics;
  for (const k of ['updateFluids', 'updateSwimming', 'updateFallFlying', 'pose']) Ph[k] = () => {};
  Ph.move = (e, dx, dy, dz) => { e.x += dx; e.y += dy; e.z += dz; };
  return Ph;
}
const ent = () => ({ mode: 1, flying: true, x: 0, y: 100, z: 0, vx: 0, vy: 0, vz: 0, onGround: false, yaw: 0 });
const run = (Ph, cmd, ticks) => { const e = ent(); for (let i = 0; i < ticks; i++) Ph.tick(e, cmd); return e; };
const vanillaH = (speed, n) => { let v = 0, d = 0; for (let i = 0; i < n; i++) { v += speed; d += v; v *= 0.91; } return d; };
const vanillaV = (push, n) => { let v = 0, d = 0; for (let i = 0; i < n; i++) { v += push; d += v; v = v * 0.6 / 1; } return d; };
let n = 0;
function verify(Ph) {
  const f = [], no = (c, m) => { n++; if (!c) f.push(m); };
  const walk = run(Ph, { fwd: 1, strafe: 0, jump: false, sneak: false, sprint: false }, 20);
  const spr = run(Ph, { fwd: 1, strafe: 0, jump: false, sneak: false, sprint: true }, 20);
  const dW = Math.hypot(walk.x, walk.z), dS = Math.hypot(spr.x, spr.z);
  no(Math.abs(dW - vanillaH(0.05 * 0.98, 20)) < 0.005, 'fly 20 ticks ' + dW + ' vs ' + vanillaH(0.05 * 0.98, 20));
  no(Math.abs(dS - vanillaH(0.10 * 0.98, 20)) < 0.01, 'sprint-fly 20 ticks ' + dS + ' vs ' + vanillaH(0.1 * 0.98, 20));
  no(Math.abs(dS / dW - 2) < 0.01, 'sprint-fly is 2x, ratio ' + dS / dW);
  const up = run(Ph, { fwd: 0, strafe: 0, jump: true, sneak: false, sprint: false }, 20);
  const dn = run(Ph, { fwd: 0, strafe: 0, jump: false, sneak: true, sprint: false }, 20);
  no(Math.abs((up.y - 100) - vanillaV(0.15, 20)) < 0.02, 'ascend ' + (up.y - 100) + ' vs ' + vanillaV(0.15, 20));
  no(Math.abs((100 - dn.y) - vanillaV(0.15, 20)) < 0.02, 'descend ' + (100 - dn.y));
  return f;
}
const fails = verify(load(SRC));
if (fails.length) { console.log('FAIL: ' + fails.join('; ')); process.exit(1); }
const muts = [];
muts.push(['FLY: 0.05 * 20 / (1 - 0.91)', 'FLY: 10.9'], ['FLY_SPRINT: 0.1 * 20 / (1 - 0.91)', 'FLY_SPRINT: 21.8'], ['FLY_VERT_PUSH: 0.15', 'FLY_VERT_PUSH: 0.1'], ['FLY_FRICTION_Y: 0.6', 'FLY_FRICTION_Y: 0.5'], ['FLY_FRICTION: 0.91', 'FLY_FRICTION: 0.9']);
muts.push(['var top = cmd.sprint ? Ph.FLY_SPRINT : Ph.FLY;', 'var top = Ph.FLY;']);
let breaks = 0;
for (const [from, to] of muts) {
  if (!SRC.includes(from)) { console.log('FAIL: anchor missing: ' + from); process.exit(1); }
  if (verify(load(SRC.replace(from, to))).length) { breaks++; console.log('✓ break caught: ' + from); }
  else { console.log('FAIL mutant survived: ' + from); process.exit(1); }
}
console.log(`flyspeedcheck: ${n} assertions, ${breaks} breaks caught`);
