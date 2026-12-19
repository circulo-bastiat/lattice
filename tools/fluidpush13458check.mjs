#!/usr/bin/env node
// fluidpush13458check.mjs — #13458: Entity.updateMovementInFluid applies the FULL getVelocity vector (a falling water
// column beside a solid wall adds normalize(h)+(0,-6,0) -> vy push down) and lava is 0.007 when ultrawarm. Real path: Ph.fluidPush.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(patch) {
  const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js', '07_world.js', '14b_physics.js'], patch: patch ? (f, s) => (f === '14b_physics.js' ? patch(s) : s) : undefined });
  const W = M.World, Ph = M.Physics, o = {};
  W.init(1);
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) { const c = W.makeChunk(cx, cz); c.state = M.CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
  const STONE = M.States.stateOf('stone');
  const SRC = M.States.stateOf('water'), FALL = SRC + 8;
  // falling column at (0,y,0) y=8..10, stone wall at x=1; entity in the middle cell
  for (let y = 8; y <= 10; y++) { W.setBlock(0, y, 0, FALL); W.setBlock(1, y, 0, STONE); }
  const e = { type: 'zombie', x: 0.5, y: 8.5, z: 0.5, vx: 0, vy: 0, vz: 0, width: 0.6, height: 1.8 };
  Ph.fluidPush(e);
  o.downExact = Math.abs(e.vy + 0.014) < 1e-6;
  return o;
}
const A = trial(null);
for (const k of Object.keys(A)) ok(A[k], 'scenario ' + k + ' ' + A[k]);
const BR = [
  ['novy', 'e.vx += sx; e.vy += sy; e.vz += sz;', 'e.vx += sx; e.vz += sz;', ['downExact']],
  ['minus6', 'vy = -6; break;', 'vy = 0; break;', ['downExact']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((s) => { if (s.includes(a)) { hit = true; return s.split(a).join(b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.length ? expect.some((q) => !X[q]) : true;
  ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
for (const f of fails) console.log('FAIL', f);
console.log(`fluidpush13458check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
