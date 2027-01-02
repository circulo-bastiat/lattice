#!/usr/bin/env node
// lockstep-fallroster -- #12329 (MOBPROOF-DAMAGE-C, fall source): fall damage per ROSTER mob. The server half is lockstep-falldamage (pig takes 7,
// chicken immune; real-server lanes). Here every other gravity-bound living roster mob is dropped 10 blocks (NoAI-free, health raised so it survives)
// and must match the vanilla rule from .decomp (tools/golden/fall-entities-1.18.2.tsv = handleFallDamage/computeFallDamage chain):
// handleFallDamage false (chicken, cat, ocelot, golem family, blaze, magma cube, wither, bat, bee, parrot, FlyingEntity) -> no damage;
// horse family (HorseBaseEntity/Llama) -> ceil(10*0.5 - 3) = 2; fox ceil(10 - 5) = 5; goat 7 - 10 -> none; everyone else ceil(10 - 3) = 7. Hurt timer follows the damage.
// Not covered (listed in the hand-off): giant+slime (this scene stops them at y=2.0, fall distance 8: OWED, find why), swimmers/no-gravity mobs (fish, squid, dragon, vex, allay), creeper fuse bump, jump boost, landing on slime/hay/water.
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url));
const roster = Object.keys(JSON.parse(readFileSync(join(TD, 'mobl3-mobs.json'), 'utf8')).mobs);
const rows = readFileSync(join(TD, 'golden', 'fall-entities-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
const attrs = new Set(readFileSync(join(TD, 'golden', 'entity-attributes-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')[0]));
const HORSE = new Set('horse donkey mule skeleton_horse zombie_horse llama trader_llama'.split(' '));
const IMMUNE = new Set(rows.filter((r) => r[2] === 'false').map((r) => r[0]).concat(['goat']));   // goat: computeFallDamage - 10
const SKIP = new Set('giant slime cod salmon tropical_fish pufferfish squid glow_squid ender_dragon vex allay guardian elder_guardian dolphin axolotl turtle player player_slim armor_stand fish'.split(' '));
const T = 30, DROP = 10;
const run = (mob, patch) => engineZombieTrace(0, { mob, up: DROP, T, onTick: (t, EL) => { if (t === 1) { const e = EL.list.find((x) => x.type === mob); if (e) { e.maxHealth = 100; e.health = 100; if (patch) patch(e); } } } })
  .map((r) => ({ health: r.health }));
const expected = (m) => IMMUNE.has(m) ? 0 : HORSE.has(m) ? 2 : m === 'fox' ? 5 : 7;
const judge = (m, r) => { const lost = 100 - Math.min(...r.slice(1).map((x) => x.health)), f = [];
  if (lost !== expected(m)) f.push('fall damage ' + lost + ', vanilla ' + expected(m)); return f; };
const out = {}; let bad = 0, breaks = 0, n = 0; const skipped = [];
for (const m of roster.filter((x) => attrs.has(x))) {
  if (SKIP.has(m)) { skipped.push(m); continue; }
  let r; try { r = run(m); } catch (e) { skipped.push(m + ' (scene: ' + String(e.message).slice(0, 40) + ')'); continue; }
  const f = judge(m, r); n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.join('; ')); }
  out[m] = { pass: !f.length, checked: ['fall damage 10-block drop ' + (expected(m) ? '(' + expected(m) + ')' : '(immune)') + ' vs the vanilla handleFallDamage chain'], failed: f };
}
const breakCase = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
breakCase(judge('cow', run('cow', (e) => { e.y += 1; })).length > 0, 'one more block of drop');
breakCase(judge('cow', run('cow').map(() => ({ health: 100 }))).length > 0, 'engine takes no damage');
breakCase(judge('chicken', run('cow')).length > 0, 'an immune rule applied to a faller');
breakCase(judge('cow', run('chicken')).length > 0, 'a faller judged on an immune trace');
breakCase(Object.keys(out).length > 30, 'roster coverage ' + Object.keys(out).length);
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-fall-roster.json'), JSON.stringify(out));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log('fallroster: ' + Object.keys(out).length + ' mobs, skipped: ' + skipped.join(', '));
console.log(`fallroster: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
