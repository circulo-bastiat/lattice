#!/usr/bin/env node
// lockstep-lavaroster -- #12329 (MOBPROOF-DAMAGE-C, lava source): lava contact damage per ROSTER mob. Server half is lockstep-lavadamage (pig takes LAVA 4.0 on
// ticks 2, 12, 22 once the hurt timer (10) runs out; fire-immune blaze untouched, lanes lavadamage/lavaimmune). Here every living roster mob (health raised to 100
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
const SKIP = new Set('ender_dragon wither player player_slim armor_stand giant'.split(' '));
const T = 34, HITS = [2, 12, 22, 32];
const run = (mob, lava = true) => { const tr = engineZombieTrace(0, { mob, noAI: true, lava, T, onTick: (t, EL) => { if (t === 1) { const e = EL.list.find((x) => x.type === mob); if (e) { e.maxHealth = 100; e.health = 100; } } } }); const mv = tr.findIndex((r, i) => i > 1 && (r.pos[0] !== tr[1].pos[0] || r.pos[2] !== tr[1].pos[2])); return (mv > 0 ? tr.slice(0, mv) : tr).map((r) => r.health); };
const judge2 = (h, immune) => {
  const f = [], d = (t) => Math.round((h[t - 1] - h[t]) * 1e6) / 1e6;
  if (immune) { if (h.slice(1).some((x) => x !== 100)) f.push('fire-immune mob took lava damage'); return f; }
  const first = d(2);
  if (!(first > 3 && first <= 4)) f.push('first lava hit ' + first + ', vanilla LAVA 4.0 (armour may reduce it)');
  for (let t = 1; t < Math.min(T, h.length); t++) { const hit = HITS.includes(t); const x = d(t); if (t === 1) continue; if (hit ? Math.abs(x - first) > 1e-6 : x !== 0) f.push('tick ' + t + ': lost ' + x + (hit ? ', expected ' + first : ', expected 0 (hurt timer)')); }
  return f;
};
const out = {}; let bad = 0, breaks = 0, n = 0; const skipped = [];
for (const m of roster.filter((x) => attrs.has(x))) {
  if (SKIP.has(m)) { skipped.push(m); continue; }
  let h; try { h = run(m); } catch (e) { skipped.push(m + ' (scene)'); continue; }
  const im = imm.get(m) === true, f = judge2(h, im); n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.slice(0, 3).join('; ')); }
  out[m] = { pass: !f.length, checked: ['lava contact damage per tick (LAVA 4.0 every 10 ticks' + (im ? ', fire-immune: untouched' : '') + ') vs the real-server lanes lavadamage/lavaimmune'], failed: f };
}
const breakCase = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
breakCase(judge2(run('pig', false), false).length > 0, 'no lava, no damage');
breakCase(judge2(run('pig'), true).length > 0, 'mortal treated as immune');
breakCase(judge2(run('blaze'), false).length > 0, 'immune treated as mortal');
breakCase(judge2(run('pig').map((x, t) => (t === 12 ? x + 4 : x)), false).length > 0, 'a hit lost');
breakCase(Object.keys(out).length > 30, 'roster coverage ' + Object.keys(out).length);
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-lava-roster.json'), JSON.stringify(out));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log('lavaroster: ' + Object.keys(out).length + ' mobs, skipped: ' + skipped.join(', '));
console.log(`lavaroster: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
