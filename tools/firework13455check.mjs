#!/usr/bin/env node
// firework13455check.mjs — #13455: FireworkRocketEntity.tick/explode vs .decomp: shotAtAngle (crossbow) rockets get no
// thrust and are not attached to the owner; an entity hit explodes the rocket; FIREWORK_BLAST game event is emitted.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(patch) {
  const MCL = loadEngine({ extra: ['07zzy_firework.js'], dom: false, patch: patch ? (f, s) => (f === '07zzy_firework.js' ? patch(s) : s) : undefined });
  const Fw = MCL.Firework, o = {}, ev = [];
  MCL.GameEvent = { emit: (t) => ev.push(t) };
  MCL.Sound = { entitySound() {} };
  const mk = (x) => Object.assign({ x, y: 0, z: 0, vx: 0, vy: 0.05, vz: 0, life: 1, lifeTime: 50, tag: undefined }, x === undefined ? {} : {});
  // angle-shot rocket: no 1.15 thrust, no attachment to owner
  const P = { x: 5, y: 5, z: 5, vx: 0, vy: 0, vz: 0 };
  const a = mk(0); a.shooter = P; a.shotAtAngle = true; a.vx = 1; a.vy = 0.5;
  Fw.tick(a);
  o.angle = a.vx === 1 && a.vy === 0.5 && a.x === 1 && a.y === 0.5;
  const b = mk(0); b.vx = 1; b.vy = 0.5; Fw.tick(b);
  o.thrust = Math.abs(b.vx - 1.15) < 1e-9 && Math.abs(b.vy - 0.54) < 1e-9;
  // entity on path explodes with no stars
  const t = { x: 0.2, y: 0, z: 0, width: 0.6, height: 1.8, maxHealth: 20 };
  MCL.EntityList = { list: [t] };
  const c = mk(0); c.vy = 0.05; Fw.tick(c);
  o.entityHit = c.removed === true;
  MCL.EntityList = { list: [] };
  const d = mk(0); Fw.tick(d); o.noHit = !d.removed;
  o.event = ev.length === 1 && ev[0] === 'firework_blast';
  return o;
}
const A0 = trial(null);
for (const k of Object.keys(A0)) ok(A0[k], 'scenario ' + k);
const BR = [
  ['attach', 'e.shooter && !e.shotAtAngle) {   //', 'e.shooter) {   //', ['angle']],
  ['thrust', 'if (!e.shotAtAngle) { e.vx', 'if (1) { e.vx', ['angle']],
  ['entity', 'if (Fw.entityOnPath(e))', 'if (false)', ['entityHit']],
  ['event', "GameEvent.emit('firework_blast'", "GameEvent.emit('x'", ['event']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((s) => { if (s.includes(a)) { hit = true; return s.split(a).join(b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(`firework13455check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
