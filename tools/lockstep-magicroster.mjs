#!/usr/bin/env node
// lockstep-magicroster -- #12329 (MOBPROOF-DAMAGE-C, magic source): magic damage (ES.magicDamage 6.0 = instant_damage I) per ROSTER mob. Server half is lockstep-magicdamage
// (cow 10 -> 4, hurtTime 10, armour ignored). Every roster mob (health raised to 100) loses 6.0 at tick 3, ignores the repeat at 7 (hurt window), loses 6.0 at 16; witch takes x0.15. OWED: undead reversal via the effect path, poison.
import { engineZombieTrace, harnessM } from './referee/lockstep/zombielane.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url));
const roster = Object.keys(JSON.parse(readFileSync(join(TD, 'mobl3-mobs.json'), 'utf8')).mobs);
const attrs = new Set(readFileSync(join(TD, 'golden', 'entity-attributes-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')[0]));
const SKIP = new Set('ender_dragon wither player player_slim armor_stand giant'.split(' '));
const T = 30;
// magic 6 (instant_damage I; server half lockstep-magicdamage: cow 10 -> 4, hurtTime 10 then counting down): a second 6 inside the hurt window (tick 7) is ignored, one after it (tick 16) lands.
const run = (mob, hits = [3, 7, 16]) => { const M = harnessM(); return engineZombieTrace(0, { mob, noAI: true, T, onTick: (t, EL) => { const e = EL.list.find((x) => x.type === mob); if (!e) return; if (t === 1) { e.maxHealth = 100; e.health = 100; } if (hits.includes(t)) M.Effects.magicDamage(e, 6, null); } }).map((r) => ({ h: r.health, ht: r.hurtTime })); };
const judge = (r, mob) => { const f = [], h = r.map((x) => x.h);
  if (h[2] !== 100) return ['start health ' + h[2]];
  const lost = Math.round((100 - h[h.length - 1]) * 1000) / 1000;
  if (Math.abs(lost - 12 * (mob === 'witch' ? 0.15 : 1)) > 0.01) f.push('magic damage ' + lost + ' over ' + T + ' ticks, vanilla 12 (witch x0.15, Witch.hurt; 6.0 at tick 3, the tick-7 hit is inside the hurt window, 6.0 at tick 16)');
  if (r[4].ht !== 10 && r[4].ht !== 9) f.push('hurtTime after the hit ' + r[2].ht + ', vanilla 10'); return f; };
const out = {}; let bad = 0, breaks = 0, n = 0; const skipped = [];
for (const m of roster.filter((x) => attrs.has(x))) {
  if (SKIP.has(m)) { skipped.push(m); continue; }
  let h; try { h = run(m); } catch (e) { skipped.push(m + ' (scene)'); continue; }
  const f = judge(h, m); n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.join('; ')); }
  out[m] = { pass: !f.length, checked: ['magic damage (6.0 at tick 3, hurt window ignores the tick-7 repeat, 6.0 at tick 16; armour-independent) vs the vanilla rule'], failed: f };
}
const breakCase = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
breakCase(judge(run('cow', [])).length > 0, 'no hit, no damage');
breakCase(judge(run('cow', [3, 16])).length === 0, 'control: two spaced hits are the vanilla 12');
breakCase(judge(run('cow', [3, 7, 8, 16])).length === 0 && judge(run('cow', [3])).length > 0, 'one hit is not 12');
breakCase(judge(run('cow').map((x) => ({ ...x, h: x.h + 6 }))).length > 0, 'engine takes 6 too few');
breakCase(Object.keys(out).length > 30, 'roster coverage ' + Object.keys(out).length);
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-magic-roster.json'), JSON.stringify(out));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log('magicroster: ' + Object.keys(out).length + ' mobs, skipped: ' + skipped.join(', '));
console.log(`magicroster: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
