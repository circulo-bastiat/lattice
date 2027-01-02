// tools/portallandcheck.mjs - #13647: portal landing = AreaHelper.entityPosInPortal + getNetherTeleportTarget (offset inside the
// frame, 90-degree yaw + rotated velocity when the destination portal's axis differs). Anti-vacuity: breaks its own source.
import { readFileSync } from 'node:fs';
const SRC = readFileSync(new URL('../src/07zzs2_portalwire.js', import.meta.url), 'utf8');
const load = (src) => { const NS = {}; new Function('MCL', src.replace(/\}\)\(typeof MCL[^\n]*$/, '})(MCL);'))(NS); return NS.PortalWire; };
const near = (a, b) => Math.abs(a - b) < 1e-5;
const verdict = (src) => {
  const bad = [], PW = load(src), p = { x: 10.9, y: 64.5, z: 5.7, vx: 0.1, vy: -0.2, vz: 0.3, width: 0.6, height: 1.8 };
  const pi = PW.entityPosInPortal({ x: 10, y: 64, z: 5, w: 2, h: 3 }, 'x', p, { w: Math.fround(0.6), h: Math.fround(1.8) });
  if (!near(pi.x, 0.6 / 1.4) || !near(pi.y, 0.5 / 1.2) || !near(pi.z, 0.2)) bad.push('entityPosInPortal ' + JSON.stringify(pi));
  const r = { x: 100, y: 70, z: 200, w: 3, h: 4 };
  const t = PW.teleportTarget({ axisAt: () => 'z' }, r, 'x', pi, p);
  if (!near(t.x, 100.7) || !near(t.y, 70 + 2.2 * 0.5 / 1.2) || !near(t.z, 200 + 0.3 + 2.4 * 0.6 / 1.4)) bad.push('target pos ' + JSON.stringify(t));
  if (t.dyaw !== 90 || !near(t.vx, 0.3) || !near(t.vz, -0.1) || t.vy !== -0.2) bad.push('axis change yaw/velocity ' + JSON.stringify(t));
  const u = PW.teleportTarget({ axisAt: () => 'x' }, r, 'x', pi, p);
  if (u.dyaw !== 0 || u.vx !== 0.1 || u.vz !== 0.3 || !near(u.z, 200.7) || !near(u.x, 100.3 + 2.4 * 0.6 / 1.4)) bad.push('same axis ' + JSON.stringify(u));
  return bad;
};
const BREAKS = [
  ['centre not offset', (s) => s.replace('(r.w - dims.w) * pi.x', '(r.w - dims.w) * 0.5')],
  ['no yaw', (s) => s.replace('dyaw: same ? 0 : 90', 'dyaw: 0')],
  ['velocity not rotated', (s) => s.replace('vx: same ? vx : vz', 'vx: vx')],
  ['velocity sign', (s) => s.replace('vz: same ? vz : -vx', 'vz: same ? vz : vx')],
  ['height ignored', (s) => s.replace('(r.h - dims.h) * pi.y', '0')],
  ['z offset', (s) => s.replace('z17 = 0.5 + pi.z', 'z17 = 0.5')],
  ['lerp start', (s) => s.replace('F(F(rw) + F(dims.w / 2))', 'rw')],
];
const real = verdict(SRC); let caught = 0;
for (const [n, f] of BREAKS) {
  let v; try { v = verdict(f(SRC)); } catch (e) { v = ['threw']; }
  if (v.length) caught++; else console.log(' NOT CAUGHT:', n);
}
for (const x of real) console.log(' FAIL:', x);
console.log(`portallandcheck: ${caught} breaks caught (of ${BREAKS.length})`);
process.exit(real.length || caught < BREAKS.length ? 1 : 0);
