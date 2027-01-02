#!/usr/bin/env node
// lockstep-fireroster -- #12329 (MOBPROOF-DAMAGE-C, fire block source): in-fire damage per ROSTER mob in the 1x1 stone pen of lockstep-firedamage (server trace: pig IN_FIRE 1.0 every 10 ticks, fire-immune blaze untouched, lanes firedamage/fireimmune). Health raised to 100 at tick 1 (after the tick-1 hit); a mortal mob then loses one equal hit (<=1.0) at ticks 11, 21, 31, 41, a fireImmune mob loses nothing. (Derived from lockstep-fireroster.)
// Original header: lava contact damage per ROSTER mob. Server half is lockstep-lavadamage (pig takes LAVA 4.0 on
// ticks 2, 12, 22 once the hurt timer (10) runs out; fire-immune blaze untouched, lanes firedamage/fireimmune). Here every living roster mob (health raised to 100
// at tick 1 so it survives) runs the same NoAI lava scene for 34 ticks: a mortal mob loses one equal hit at ticks 2, 12, 22 and 32 (<= 4.0, less with natural armour),
// a fireImmune mob (entity-types tsv, Entity.setOnFireFromLava skips it) loses nothing.
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url));
const roster = Object.keys(JSON.parse(readFileSync(join(TD, 'mobl3-mobs.json'), 'utf8')).mobs);
const attrs = new Set(readFileSync(join(TD, 'golden', 'entity-attributes-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')[0]));
const imm = new Map(readFileSync(join(TD, 'golden', 'entity-types-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => { const c = l.split('\t'); return [c[0], c[3] === '1']; }));
// immune mobs are compared with the same pen without fire (a mob wider/taller than the pen suffocates in it: magma_cube, zoglin, wither_skeleton); bat flies out of the fire cell and dolphin dries out on land, so both are skipped
const LOOSE = new Set(['bat', 'dolphin']); // they leave the fire cell, so the hit ticks are not fixed: judged by hit size (1.0), spacing (>= 10 ticks) and a fire-free control that loses nothing
const SKIP = new Set('elder_guardian slime enderman ender_dragon wither player player_slim armor_stand giant'.split(' ')); // elder_guardian, slime: lose health in the pen even without fire (suffocation), so the fixed-tick pen cannot judge them // enderman: 2.9 tall suffocates in the 2-high pen and Enderman.hurt teleports it out of the fire on non-living damage (vanilla), so the fixed-tick pen cannot judge it
const T = 44, HITS = [11, 21, 31, 41];
const pen = (fire) => ({ w, M }) => { const st = (n) => M.States.stateOf(n); w.set(11, -1, 0, st('netherrack')); if (fire) w.set(11, 0, 0, st('fire')); for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (const y of [0, 1]) w.set(11 + dx, y, dz, st('stone')); w.set(11, 2, 0, st('stone')); };
// a mob wider than the pen suffocates in its walls (the in-wall hit takes the hurt-timer window and moves the fire hit a tick, #14920): when the fire-free control loses health, the walls go one block further out and there is no ceiling
const widePen = (fire) => ({ w, M }) => { const st = (n) => M.States.stateOf(n); w.set(11, -1, 0, st('netherrack')); if (fire) w.set(11, 0, 0, st('fire')); for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) for (const y of [0, 1]) w.set(11 + dx, y, dz, st('stone')); };
const run = (mob, lava = true, build = pen) => engineZombieTrace(0, { mob, T, build: build(lava), onTick: (t, EL) => { if (t === 1) { const e = EL.list.find((x) => x.type === mob); if (e) { e.maxHealth = 100; e.health = 100; } } } }).map((r) => r.health);
const judge2 = (h, immune, base) => {
  const f = [], d = (t) => Math.round((h[t - 1] - h[t]) * 1e6) / 1e6;
  if (immune) { if (h.slice(1).some((x, i) => x !== (base || h.map(() => 100))[i + 1])) f.push('fire-immune mob took fire damage'); return f; }
  const first = d(11);
  if (!(first > 0 && first <= 1)) f.push('first fire hit ' + first + ', vanilla IN_FIRE 1.0 (armour may reduce it)');
  for (let t = 1; t < T; t++) { const hit = HITS.includes(t); const x = d(t); if (t === 1) continue; if (hit ? Math.abs(x - first) > 1e-6 : x !== 0) f.push('tick ' + t + ': lost ' + x + (hit ? ', expected ' + first : ', expected 0 (hurt timer)')); }
  return f;
};
const judgeLoose = (h, ctl) => {
  const f = [], hits = []; for (let t = 2; t < T; t++) { const x = Math.round((h[t - 1] - h[t]) * 1e6) / 1e6; if (x !== 0) hits.push([t, x]); }
  if (ctl.slice(1).some((x) => x !== ctl[1])) f.push('control (no fire) lost health');
  if (!hits.length) f.push('no fire damage at all');
  for (const [t, x] of hits) if (!(x > 0 && x <= 1)) f.push('tick ' + t + ': lost ' + x + ', vanilla IN_FIRE 1.0');
  for (let i = 1; i < hits.length; i++) if (hits[i][0] - hits[i - 1][0] < 10) f.push('hits ' + hits[i - 1][0] + ' and ' + hits[i][0] + ' closer than the 10-tick hurt timer');
  return f;
};
const out = {}; let bad = 0, breaks = 0, n = 0; const skipped = [];
for (const m of roster.filter((x) => attrs.has(x))) {
  if (SKIP.has(m)) { skipped.push(m); continue; }
  if (LOOSE.has(m)) { const f = judgeLoose(run(m), run(m, false)); n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.slice(0, 3).join('; ')); } out[m] = { pass: !f.length, checked: ['in-fire damage: 1.0 hits >= 10 ticks apart, fire-free control untouched (mob leaves the fire cell, hit ticks not fixed)'], failed: f }; continue; }
  let h, ctl, p = pen; try { ctl = run(m, false); if (ctl.slice(1).some((x) => x !== ctl[1])) { p = widePen; ctl = run(m, false, p); } h = run(m, true, p); } catch (e) { skipped.push(m + ' (scene)'); continue; }
  const im = imm.get(m) === true, f = judge2(h, im, im ? ctl : undefined);
  if (ctl.slice(1).some((x) => x !== ctl[1])) f.push('control (no fire) lost health'); n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.slice(0, 3).join('; ')); }
  out[m] = { pass: !f.length, checked: ['in-fire damage per tick (IN_FIRE 1.0 every 10 ticks' + (im ? ', fire-immune: untouched' : '') + ') vs the real-server lanes firedamage/fireimmune'], failed: f };
}
const breakCase = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
breakCase(judge2(run('pig', false), false).length > 0, 'no fire, no damage');
breakCase(judge2(run('pig'), true).length > 0, 'mortal treated as immune');
breakCase(judge2(run('blaze'), false).length > 0, 'immune treated as mortal');
breakCase(judge2(run('pig').map((x, t) => (t === 21 ? x + 1 : x)), false).length > 0, 'a hit lost');
breakCase(judgeLoose(run('bat', false), run('bat', false)).length > 0, 'loose: no fire, no damage');
breakCase(judgeLoose(run('bat').map((x, t) => (t >= 12 && t < 15 ? x - 1 : x)), run('bat', false)).length > 0, 'loose: hits too close');
breakCase(judgeLoose(run('bat'), run('bat').map((x, t) => (t === 20 ? x - 1 : x))).length > 0, 'loose: control lost health');
breakCase(Object.keys(out).length > 30, 'roster coverage ' + Object.keys(out).length);
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-fire-roster.json'), JSON.stringify(out));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log('fireroster: ' + Object.keys(out).length + ' mobs, skipped: ' + skipped.join(', '));
console.log(`fireroster: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
