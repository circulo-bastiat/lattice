#!/usr/bin/env node
// sneakedgelockstepcheck.mjs -- #13572 (MOVE-SNEAK-SWIM, part of #10620): the headless engine player is scripted through sneaking at ledges
// (PlayerEntity.adjustMovementForSneaking / clipAtLedge = isSneaking, .decomp), sneak speed (input x0.3), and crouching into a 1.5-block gap
// (pose forced while the standing box does not fit). Compared with independent closed-form oracles (support-overlap geometry, the
// v' = (v + 0.1*0.3)*0.546 ground recursion). Anti-vacuity: control runs (not sneaking) must fall / be blocked, and tampered oracles must fail.
import { stepper } from './referee/lockstep/playerinput.mjs';
import { loadEngine } from './loadsrc.mjs';
let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const S = loadEngine({ extra: [], dom: false, initReg: true }).States;
const ST = S.stateOf('stone'), WA = S.stateOf('water'), SLAB_TOP = S.withLocal('stone_slab', 1), SLAB_BOT = S.withLocal('stone_slab', 3);
const run = (world, h, T, hook) => {
  const st = stepper({ world, x: 0.5, z: 0.5, yaw: 0 }), P = st.P;
  for (let t = 0; t < T; t++) { st.setInput(typeof h === 'function' ? h(t) : h); if (hook) hook(P, t); st.step(); }
  return P;
};
// sprint-swimming (Player.updateSwimming: sprinting && inWater): swimming pose is the 0.6 box with eye 0.4; plain walking in water is not
const deep = (x, y, z) => (y < -5 ? ST : y <= 0 ? WA : 0);
const snap = (P) => ({ swimming: P.swimming, height: P.height, eyeHeight: P.eyeHeight, inWater: P.inWater });   // the stepper's player object is shared: copy before the next run
const sw = snap(run(deep, { fwd: 1, sprint: true }, 60, null));
const nsw = snap(run(deep, { fwd: 1, sprint: false }, 60, (P, t) => { if (t === 0) { P.sprintOn = false; P.swimming = false; } }));
ok(sw.swimming && sw.height === 0.6 && sw.eyeHeight === 0.4 && sw.inWater, `sprint in water -> swimming pose (h ${sw.height} eye ${sw.eyeHeight})`);
ok(!nsw.swimming && nsw.height === 1.8, 'not sprinting in water -> standing box');
caught(!(nsw.height === 0.6), 'oracle expecting the swim box while not sprinting is rejected');
// water travel (LivingEntity.travel, .decomp): horizontal v' = (v + a*0.98) * fr with a = 0.02, fr = 0.9 sprinting / 0.8 walking;
// Depth Strider (level 3, off the ground -> x0.5): fr += (0.546-fr)*d/3, a += (0.1-a)*d/3.  Closed-form steady states are the oracle.
const hv = (ds, sprint, T) => { const st = stepper({ world: deep, x: 0.5, z: 0.5, yaw: 0 }), P = st.P; Object.defineProperty(P, 'depthStrider', { configurable: true, get: () => ds, set: () => {} }); for (let t = 0; t < T; t++) { st.setInput({ fwd: 1, sprint }); if (t === 0 && !sprint) { P.sprintOn = false; P.swimming = false; } st.step(); } delete P.depthStrider; return Math.hypot(P.vx, P.vz); };
const steady = (a, fr) => { let v = 0; for (let t = 0; t < 60; t++) v = (v + a * 0.98) * fr; return v; };
const vSwim = hv(0, true, 150), vWalk = hv(0, false, 60);
ok(Math.abs(vSwim - steady(0.02, 0.9)) < 2e-3, `sprint-swim steady speed ${vSwim} vs ${steady(0.02, 0.9)}`);
ok(Math.abs(vWalk - steady(0.02, 0.8)) < 2e-3, `water walk steady speed ${vWalk} vs ${steady(0.02, 0.8)}`);
caught(Math.abs(vSwim - steady(0.02, 0.8)) > 0.01, 'oracle with the walking drag rejects the sprint-swim speed');
const vDs = hv(3, false, 60), dd = 1.5;
ok(Math.abs(vDs - steady(0.02 + (0.1 - 0.02) * dd / 3, 0.8 + (0.546 - 0.8) * dd / 3)) < 2e-3, `depth strider III speed ${vDs}`);
caught(vDs > vWalk * 1.5, 'depth strider makes the swimmer clearly faster than without');
// surfacing: holding jump in deep water, vy' = (vy + 0.04) * 0.8 - 0.08/16 (not sprinting): rises at the steady 0.135
const rise = (() => { const st = stepper({ world: deep, x: 0.5, z: 0.5, yaw: 0 }), P = st.P; P.y = -4; let t = 0; for (; t < 12; t++) { st.setInput({ jump: true }); st.step(); } return P.vy; })();
let vy = 0; for (let t = 0; t < 12; t++) vy = (vy + 0.04) * 0.8 - 0.005;
ok(Math.abs(rise - vy) < 3e-3, `jump-surfacing vy ${rise} vs oracle ${vy}`);
caught(Math.abs(rise - (vy + 0.05)) > 0.01, 'tampered surfacing oracle rejected');
// yaw 0 walks toward -z; solid ground is z >= 0
const ledge = (x, y, z) => (y < 0 && z >= 0 ? ST : 0);
// oracle: box [z-0.3, z+0.3] overlaps ground z>=0 iff z+0.3 > 0; sneak lattice stops within one 0.05 step of the edge
const edgeOk = (P) => P.y === 0 && P.onGround && P.z + 0.3 > 0 && P.z + 0.3 <= 0.05 + 1e-9;
ok(edgeOk(run(ledge, { fwd: 1, sneak: true }, 60)), 'sneaking stops at the block edge');
const ctl = run(ledge, { fwd: 1, sneak: false }, 60);
caught(ctl.y < -1, 'control: not sneaking falls off the edge');
caught(!edgeOk(ctl), 'oracle rejects the fall');
// slab-topped platform edge (drop of 1.5): still clipped
const slabEdge = (x, y, z) => (z >= 0 ? (y < 0 ? ST : 0) : 0);
ok(edgeOk(run(slabEdge, { fwd: 1, sneak: true }, 60)), 'sneaking stops at a ledge with no floor beyond');
// shallow-water ledge: clipAtLedge is isSneaking, water or not (PlayerEntity.clipAtLedge)
const wledge = (x, y, z) => (z >= 0 ? (y < 0 ? ST : y === 0 ? WA : 0) : (y < -2 ? ST : y <= 0 ? WA : 0));
const pw = run(wledge, { fwd: 1, sneak: true }, 80);
ok(pw.inWater && pw.y === 0 && pw.z + 0.3 > 0, `sneaking in wading water stays on the ledge (y ${pw.y} z ${pw.z})`);
// sneak speed: input 0.3, ground friction 0.6 -> v' = (v + 0.1*0.3) * 0.546 (first tick uses friction of the block below)
const sp = (sneak, T) => { const st = stepper({ world: (x, y, z) => (y < 0 ? ST : 0), x: 0.5, z: 0.5, yaw: 0 }), P = st.P; let v = 0; for (let t = 0; t < T; t++) { st.setInput({ fwd: 1, sneak }); st.step(); v = Math.hypot(P.vx, P.vz); } return v; };
let v = 0; for (let t = 0; t < 30; t++) v = (v + 0.1 * 0.3) * 0.546;
const vs = sp(true, 30);
ok(Math.abs(vs - v) < 1e-3, `sneak steady speed ${vs} vs oracle ${v}`);
caught(Math.abs(sp(false, 30) - v) > 0.01, 'control: walking speed differs from sneak speed');
// crouching into a 1.5-block gap (top slab ceiling at 1.5)
const gap = (x, y, z) => (y < 0 ? ST : y === 1 && z < 0 ? SLAB_TOP : 0);
const g1 = run(gap, { fwd: 1, sneak: true }, 60);
ok(g1.z < -1 && g1.crouching && g1.height === 1.5, `crouch enters the 1.5 gap (z ${g1.z} h ${g1.height})`);
const g2 = run(gap, { fwd: 1, sneak: false }, 60);
caught(g2.z > 0.25, 'control: standing player is blocked at the gap');
// pose forced: release sneak inside the gap, still crouching (cannot stand)
const g3 = run(gap, (t) => (t < 40 ? { fwd: 1, sneak: true } : { fwd: 0, sneak: false }), 70);
ok(g3.z < -0.5 && g3.height === 1.5, `pose stays forced after releasing sneak under the 1.5 ceiling (h ${g3.height})`);
console.log(`19 assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
