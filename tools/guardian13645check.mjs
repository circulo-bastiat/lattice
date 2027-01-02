#!/usr/bin/env node
// guardian13645check.mjs — #13645: GuardianMoveControl look target = (x+dirX*2, eyeY + dirY/len, z+dirZ*2) (jar `$$3 / $$1`),
// and when the LookControl is not looking at a target the lerp(0.125, new, new) lands exactly on the new point.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const okAv = (c, m) => { breaks++; if (c) pass++; else fails.push('anti-vacuity: ' + m); };
const MODS = []; for (const m of readFileSync(join(MCLITE_ROOT, 'build.mjs'), 'utf8').matchAll(/'(07[0-9a-z_]+\.js)'/g)) if (!MODS.includes(m[1])) MODS.push(m[1]);
const M = loadEngine({ extra: ['14b_physics.js', '07_world.js'].concat(MODS.filter((f) => f !== '07_world.js')) });
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
M.Entities.init(); M.EntityList.init(); M.Mount.init(); M.World.init(1); M.Behave.init(M.World); M.Ai.init();
const EL = M.EntityList, Ai = M.Ai, G = M.Guardian;
M.Player = { x: 100, y: 100, z: 100, EYE: 1.62 };
EL.list.length = 0;
const run = (e, node) => { e.look = new Ai.LookControl(e); e.look.wanted = null; e.look.cooldown = 0; e.navNode = node; e.navigating = true; G.moveControl(e); return e.look.wanted; };
const e = EL.spawn('guardian', 0.5, 5.5, 0.5);
const node = { x: 4, y: 9, z: 0 };
e.eyeHeight = 0.425;
const w = run(e, node);
const dx = node.x + 0.5 - e.x, dy = node.y - e.y, dz = node.z + 0.5 - e.z, len = Math.hypot(dx, dy, dz);
const ex = e.x + dx / len * 2, ey = e.y + e.eyeHeight + dy / len / len, ez = e.z + dz / len * 2;
ok(w && Math.abs(w.x - ex) < 1e-9 && Math.abs(w.y - ey) < 1e-9 && Math.abs(w.z - ez) < 1e-9, 'look target is the jar point (eyeY + dirY/len)');
// anti-vacuity: the old formulas must differ from the jar point
okAv(Math.abs((e.y + e.eyeHeight + dy / len) - ey) > 1e-3, 'old eyeY + dirY differs from jar point');
okAv(Math.abs((e.x + (ex - e.x) * 0.125) - ex) > 1e-3, 'old seed-from-mob lerp differs from jar point');
if (fails.length) { console.log('FAIL:'); fails.forEach((f) => console.log(' x ' + f)); }
console.log('guardian13645check: ' + pass + ' assertions, ' + fails.length + ' failures, ' + breaks + ' breaks caught');
process.exit(fails.length ? 1 : 0);
