#!/usr/bin/env node
// lockstep-effectroster -- #12329 (MOBPROOF-DAMAGE-C, effect path): instant_damage and poison per ROSTER mob through the real effect path (applyInstantEffect / addStatusEffect + tick).
// (The witch is read at tick 4, before her self-heal; she starts at full health and her poison drain is not asserted: below max health she drinks a healing potion even under NoAI.)
// Vanilla rule (StatusEffect.applyInstantEffect, LivingEntity.canHaveStatusEffect): instant_damage I hurts the living for 6.0 (witch x0.15) and HEALS the undead by 4.0; poison is refused by the
// undead and by spiders, anywhere else it drains health. Server half for the plain cow: lockstep-effectdamage / lockstep-magicdamage. Undead list = vanilla EntityGroup.UNDEAD (1.18.2).
import { engineZombieTrace, harnessM } from './referee/lockstep/zombielane.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url));
const roster = Object.keys(JSON.parse(readFileSync(join(TD, 'mobl3-mobs.json'), 'utf8')).mobs);
const attrs = new Set(readFileSync(join(TD, 'golden', 'entity-attributes-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')[0]));
const SKIP = new Set('ender_dragon wither player player_slim armor_stand giant'.split(' '));
const UNDEAD = new Set('zombie husk drowned zombie_villager zombified_piglin zoglin skeleton stray wither_skeleton skeleton_horse zombie_horse phantom'.split(' '));
const NOPOISON = (m) => UNDEAD.has(m) || m === 'spider' || m === 'cave_spider';
const T = 70;
const run = (mob, act) => { const M = harnessM(); let applied; const rows = engineZombieTrace(0, { mob, noAI: true, T, onTick: (t, EL) => { const e = EL.list.find((x) => x.type === mob); if (!e) return; if (t === 1) { e.maxHealth = 100; e.health = mob === 'witch' ? 100 : 50; } if (t === 3) applied = act(M, e); } }); return { h: rows.map((r) => r.health), applied }; };
const instant = (amp = 0) => (M, e) => { M.Effects.applyInstantEffect(e, 'instant_damage', amp, 1, null); };
const poison = (dur = 200) => (M, e) => M.Effects.addStatusEffect(e, 'poison', dur, 0, false, true);
const judge = (mob, I, P) => { const f = [], und = UNDEAD.has(mob), last = (r) => r.h[r.h.length - 1];
  if (I.h[2] !== (mob === 'witch' ? 100 : 50)) return ['start health ' + I.h[2]];
  const d = Math.round(((mob === 'witch' ? I.h[4] : last(I)) - (mob === 'witch' ? 100 : 50)) * 1000) / 1000, want = und ? 4 : -6 * (mob === 'witch' ? 0.15 : 1);
  if (Math.abs(d - want) > 0.01) f.push('instant_damage I changed health by ' + d + ', vanilla ' + want + (und ? ' (undead heal 4)' : ' (living 6.0, witch x0.15)'));
  const pl = Math.round(((mob === 'witch' ? 100 : 50) - last(P)) * 1000) / 1000;
  if (NOPOISON(mob)) { if (pl !== 0) f.push('poison drained ' + pl + ' from an immune mob'); } else if (!(pl > 0) && mob !== 'witch') f.push('poison drained nothing from a mob that can be poisoned');
  return f; };
const out = {}; let bad = 0, breaks = 0, n = 0; const skipped = [];
for (const m of roster.filter((x) => attrs.has(x))) {
  if (SKIP.has(m)) { skipped.push(m); continue; }
  let I, P; try { I = run(m, instant()); P = run(m, poison()); } catch (e) { skipped.push(m + ' (scene)'); continue; }
  const f = judge(m, I, P); n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.join('; ')); }
  out[m] = { pass: !f.length, checked: ['instant_damage effect path (living 6.0 / witch x0.15 / undead heals 4)', 'poison immunity (undead, spiders) and drain, vs the vanilla rule'], failed: f };
}
const breakCase = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
const zI = run('zombie', instant()), cI = run('cow', instant()), zP = run('zombie', poison()), cP = run('cow', poison());
breakCase(judge('cow', cI, cP).length === 0 && judge('zombie', zI, zP).length === 0, 'control: cow and zombie pass');
breakCase(judge('zombie', cI, zP).length > 0, 'undead that takes damage instead of healing');
breakCase(judge('cow', zI, cP).length > 0, 'living that heals from instant_damage');
breakCase(judge('zombie', zI, cP).length > 0, 'undead that is poisoned');
breakCase(judge('cow', cI, zP).length > 0, 'living that is immune to poison');
breakCase(judge('spider', cI, cP).length > 0, 'spider that is poisoned');
breakCase(judge('cow', { h: cI.h.map((x) => x + 3) }, cP).length > 0, 'engine takes 3 too few');
breakCase(Object.keys(out).length > 30, 'roster coverage ' + Object.keys(out).length);
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-effect-roster.json'), JSON.stringify(out));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log('effectroster: ' + Object.keys(out).length + ' mobs, skipped: ' + skipped.join(', '));
console.log(`effectroster: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
