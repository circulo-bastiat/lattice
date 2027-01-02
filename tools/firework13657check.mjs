#!/usr/bin/env node
// firework13657check.mjs — #13657: FireworkRocketEntity.tick: `move(velocity); setVelocity(velocity)` — Entity.move zeroes the
// blocked axis, the rocket restores it; horizontalCollision comes from move (read by next tick's 1.0 vs 1.15 factor).
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(patch) {
  const MCL = loadEngine({ extra: ['07zzy_firework.js'], dom: false, patch: patch ? (f, s) => (f === '07zzy_firework.js' ? patch(s) : s) : undefined });
  const Fw = MCL.Firework, o = {};
  MCL.Sound = { entitySound() {} };
  // a wall: x may only advance 0.1 per move, like Ph.move zeroing the blocked axis and flagging horizontalCollision
  MCL.Physics = { move(e, dx, dy, dz) { const mx = Math.min(dx, 0.1); e.x += mx; e.y += dy; e.z += dz; if (mx !== dx) e.vx = 0; e.horizontalCollision = mx !== dx; } };
  MCL.EntityList = { list: [] };
  const e = { x: 0, y: 0, z: 0, vx: 1, vy: 0.05, vz: 0, life: 1, lifeTime: 50 };
  Fw.tick(e);
  o.keepsV = Math.abs(e.vx - 1.15) < 1e-9;
  o.flag = e.horizontalCollision === true;
  const x1 = e.x; Fw.tick(e);
  o.noBoost = Math.abs(e.vx - 1.15) < 1e-9 && Math.abs(e.x - x1 - 0.1) < 1e-9;   // collided last tick: factor 1.0
  // attached rocket: hand offset (fall-flying player), entity on the path explodes it, spectators are not hit by the blast
  const P = { x: 10, y: 5, z: 10, vx: 0, vy: 0, vz: 0.2, yaw: 0, pitch: 0, fallFlying: true, maxHealth: 20, width: 0.6, height: 1.8 };
  MCL.Player = P;
  const a = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, lifeTime: 50, shooter: P };
  Fw.tick(a);
  o.hand = Math.abs(a.x - (10 + 0.5 * Math.sin(80 * Math.PI / 180))) < 1e-6 && Math.abs(a.z - (10 - 0.5 * Math.cos(80 * Math.PI / 180) + 0)) < 0.3;
  const V = { x: 10.9, y: 5, z: 10.1, maxHealth: 20, width: 0.6, height: 1.8 };
  MCL.EntityList.list = [V]; MCL.Player = null;
  const P2 = { x: 10, y: 5, z: 10, vx: 0.5, vy: 0, vz: 0, yaw: 0, pitch: 0, fallFlying: false, maxHealth: 20 };
  const b = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, lifeTime: 50, shooter: P2 };
  Fw.tick(b);
  o.attachedHit = b.exploded === true || b.removed === true;
  MCL.Gamemode = { isSpectator: (t) => t === V };
  o.specOut = Fw.isSpec(V) === true && Fw.isSpec({}) === false;
  return o;
}
const A0 = trial(null);
for (const k of Object.keys(A0)) ok(A0[k], 'scenario ' + k);
const BR = [
  ['restore', 'e.vx = mvx; e.vy = mvy; e.vz = mvz;', ';', ['keepsV']],
  ['flag', "if (!(Ph && Ph.move)) e.horizontalCollision = false;", "e.horizontalCollision = false;", ['flag']],
  ['hand', "e.x = sh.x + ox;", "e.x = sh.x;", ['hand']],
  ['attached', "if (Fw.entityOnPath(e)) { Fw.explodeAndRemove(e); return; }\n      if (Fw.explosionCount(e) > 0 && !Fw.clear", "if (Fw.explosionCount(e) > 0 && !Fw.clear", ['attachedHit']],
  ['spec', "(Gm && Gm.isSpectator && Gm.isSpectator(t))", "false", ['specOut']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((s) => { if (s.includes(a)) { hit = true; return s.split(a).join(b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(`firework13657check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
