#!/usr/bin/env node
// particlemovecapcheck.mjs — #13628: Particle.move (Particle.java:185) only collides when |v|^2 < 100^2.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const okAv = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
const M = loadEngine({ extra: ['07zx_particle.js'], dom: false });
const Px = M.Particle; Px.init();
M.Physics = M.Physics || {};
let calls = 0;
M.Physics.clip = (x0, y0, z0, x1, y1, z1, ax, d) => { calls++; return 0; };
const mk = () => ({ x: 0, y: 0, z: 0, width: 0.2, height: 0.2 });
let p = mk(); calls = 0; Px.collideMove(p, 0, 99, 0);
ok(calls > 0 && p.y === 0, 'speed 99 collides (clipped to 0)');
p = mk(); calls = 0; Px.collideMove(p, 0, 100, 0);
ok(calls === 0 && p.y === 100, 'speed 100 is not collision-checked');
okAv(calls === 0, 'cap path skips the collider');
p = mk(); calls = 0; Px.collideMove(p, 71, 0, 71);
ok(calls === 0 && p.x === 71, 'squared sum over 10000 (71,71) skips collider');
okAv(p.z === 71, 'unclipped z moves in full');
console.log(fails.join('\n'));
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
console.log(`${breaks} breaks caught (of ${breaks})`);
process.exit(fails.length ? 1 : 0);
