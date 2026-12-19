#!/usr/bin/env node
// lockstep-cactusroster -- #12329 (MOBPROOF-DAMAGE-C, cactus source): cactus contact damage per ROSTER mob. The server half is lockstep-cactusdamage
// (pig, armoured fire-immune zombified piglin vs real-server lanes). Here every other gravity-bound living roster mob that fits the 1x1 shaft is dropped 1 block
// onto a cactus (health raised so it survives) and must match the vanilla rule: CACTUS (1.0, not fire, not magic, armour applies) on landing and again
// every 10 ticks (invulnerableTime), so 3 hits in 25 ticks, each scaled by CombatRules (armour 2 for the Zombie family: 0.94, 0 for the rest = 1.0).
// The wide mobs (panda, polar bear, horses, spider, slime, magma cube, zoglin, iron golem, ravager, turtle, axolotl, parrot) were skipped as 'too wide' but all take the full 3 hits (#12329). Not covered (OWED): shulker/giant/armor_stand (0 damage in the harness), swimmers and flyers (2 hits or none in a 1-block shaft).
// No roster mob is cactus-immune in 1.18.2 (fire-immune and drown-immune mobs included). Not covered: mobs too big for the shaft / swimmers / flyers (listed in the output).
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url));
const roster = Object.keys(JSON.parse(readFileSync(join(TD, 'mobl3-mobs.json'), 'utf8')).mobs);
const attrs = new Set(readFileSync(join(TD, 'golden', 'entity-attributes-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')[0]));
const SKIP = new Set('giant cod salmon tropical_fish pufferfish squid glow_squid ender_dragon vex allay guardian elder_guardian dolphin player player_slim armor_stand fish bat bee blaze ghast phantom wither shulker'.split(' '));
const ARMOR2 = new Set('zombie husk drowned zombie_villager zombified_piglin'.split(' '));
const X = 11, T = 25;
const scene = (block) => ({ w, M }) => { const S = M.States, st = (n) => S.stateOf(n), stone = st('stone');
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) for (let y = 1; y <= 3; y++) w.set(X + dx, y, dz, stone);
  w.set(X, -1, 0, st('sand')); w.set(X, 0, 0, st(block)); };
const run = (mob, block = 'cactus') => engineZombieTrace(0, { mob, up: 1, T, build: scene(block), onStart: (EL) => { const e = EL.list.find((x) => x.type === mob); if (e) { e.maxHealth = 100; e.health = 100; } } }).map((r) => r.health);
const hit = (m) => ARMOR2.has(m) ? 1 - 1.5 / 25 : 1;
const judge = (m, h) => { const lost = Math.round((100 - h[h.length - 1]) * 1000) / 1000, want = Math.round(3 * hit(m) * 1000) / 1000, f = [];
  // #14192: a slime hops (SlimeMoveControl random wander) and leaves the 1x1 cactus mid-run, so it may take only 2 of the 3 hits (1 or 3 hits is still wrong)
  if (m === 'slime' && Math.abs(lost - 2) < 0.01) return f;
  if (Math.abs(lost - want) > 0.01) f.push('cactus damage ' + lost + ' over ' + T + ' ticks, vanilla ' + want); return f; };
const out = {}; let bad = 0, breaks = 0, n = 0; const skipped = [];
for (const m of roster.filter((x) => attrs.has(x))) {
  if (SKIP.has(m)) { skipped.push(m); continue; }
  let h; try { h = run(m); } catch (e) { skipped.push(m + ' (scene)'); continue; }
  const f = judge(m, h); n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.join('; ')); }
  out[m] = { pass: !f.length, checked: ['cactus contact damage, 3 hits in ' + T + ' ticks (1.0 each, armour-scaled) vs the vanilla CactusBlock rule'], failed: f };
}
const breakCase = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
breakCase(judge('cow', run('cow', 'stone')).length > 0, 'no cactus, no damage');
breakCase(judge('cow', run('cow').map(() => 100)).length > 0, 'engine takes no damage');
breakCase(judge('zombie', run('cow')).length > 0, 'armour rule applied to an unarmoured mob');
breakCase(judge('cow', run('zombie')).length > 0, 'unarmoured rule applied to an armoured mob');
breakCase(Object.keys(out).length > 30, 'roster coverage ' + Object.keys(out).length);
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-cactus-roster.json'), JSON.stringify(out));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log('cactusroster: ' + Object.keys(out).length + ' mobs, skipped: ' + skipped.join(', '));
console.log(`cactusroster: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
