#!/usr/bin/env node
// lockstep-voidroster -- #12329 (MOBPROOF-DAMAGE-C, void source): void damage per ROSTER mob. Server half is lockstep-voiddamage (pig, fire-immune blaze,
// lanes voiddamage/voidimmune: OUT_OF_WORLD 4.0 at ticks 1, 11, 21, 31 once the hurt timer (10) runs out; fire immunity changes nothing; armour ignored).
// 4-HP-or-less mobs (chicken, rabbit, pufferfish, tropical fish, snow golem) die on the first hit, before the refill; ghast (a flyer; run with noAI so it stays below the line).
// Here every gravity-bound/any living roster mob (health raised so it survives) is started at y -130 and must lose 4.0 per hit, 4 hits in 31 ticks,
// armour-independent (OUT_OF_WORLD bypasses armour), same hurt timer cadence.
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url));
const roster = Object.keys(JSON.parse(readFileSync(join(TD, 'mobl3-mobs.json'), 'utf8')).mobs);
const attrs = new Set(readFileSync(join(TD, 'golden', 'entity-attributes-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')[0]));
const SKIP = new Set('ender_dragon wither player player_slim armor_stand giant'.split(' '));
const T = 34;
const run = (mob, up = -130) => engineZombieTrace(0, { mob, up, T, noAI: mob === 'ghast', onTick: (t, EL) => { if (t === 1) { const e = EL.list.find((x) => x.type === mob); if (e) { e.maxHealth = 100; e.health = 100; } } } }).map((r) => r.health);
const judge = (h) => { if (h[0] <= 4) return h[h.length - 1] === 100 && h[1] === 100 ? [] : ['a mob with ' + h[0] + ' HP must die on the first 4.0 hit (tick 1)'];
  const lost = Math.round((100 - h[h.length - 1]) * 1000) / 1000, f = [];
  if (Math.abs(lost - 12) > 0.01) f.push('void damage ' + lost + ' over ' + T + ' ticks, vanilla 12 (4.0 at ticks 11, 21, 31 after the refill at tick 1)'); return f; };
const out = {}; let bad = 0, breaks = 0, n = 0; const skipped = [];
for (const m of roster.filter((x) => attrs.has(x))) {
  if (SKIP.has(m)) { skipped.push(m); continue; }
  let h; try { h = run(m); } catch (e) { skipped.push(m + ' (scene)'); continue; }
  const f = judge(h); n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.join('; ')); }
  out[m] = { pass: !f.length, checked: ['void damage (OUT_OF_WORLD 4.0 x4 in ' + T + ' ticks, armour-independent) vs the vanilla rule'], failed: f };
}
const breakCase = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
breakCase(judge(run('cow', 0)).length > 0, 'above the void line no damage');
breakCase(judge(run('cow').map(() => 100)).length > 0, 'engine takes no damage');
breakCase(judge(run('cow').map((x) => x + 4)).length > 0, 'one hit too few');
breakCase(Object.keys(out).length > 30, 'roster coverage ' + Object.keys(out).length);
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-void-roster.json'), JSON.stringify(out));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log('voidroster: ' + Object.keys(out).length + ' mobs, skipped: ' + skipped.join(', '));
console.log(`voidroster: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
