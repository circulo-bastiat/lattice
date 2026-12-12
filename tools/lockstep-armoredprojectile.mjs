#!/usr/bin/env node
// lockstep-armoredprojectile -- #12344 (MOBPROOF-DAMAGE-B2, part of #12328): engine side of the armour pilot lanes (real 1.18.2 server): the
// trident (8.0) and ghast-fireball (6.0 direct hit) of lockstep-projectiledamage land on a NoAI zombie wearing armour -- iron helmet+chestplate
// (armour 2+8), full diamond (armour 2+20, toughness 8), full diamond + Protection-family IV. Per tick hp (+ pos until the engine NoAI zombie
// drifts) vs the server's rep 0 (golden/<lane>.json). Pins applyArmorToDamage + the enchant reduction (projectile_protection on a trident,
// fire/projectile on a fireball, blast_protection inert on a fireball's direct hit). Writes mobproof/out/damage-armored.json for mobdamageproof.
import { engineArmoredTrace, ARMORED_FIELDS as F } from './referee/lockstep/armoredprojlane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { T } from './referee/chasescen.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const gold = (n) => JSON.parse(readFileSync(new URL(`./referee/lockstep/golden/${n}.json`, import.meta.url), 'utf8'));
const D = (m, e) => Object.fromEntries(['boots', 'leggings', 'chestplate', 'helmet'].map((s) => [m + '_' + s, e]));
const IRH = { iron_chestplate: null, iron_helmet: null };
const LANES = { tridentarmor10damage: ['trident', IRH, 3], tridentarmor20damage: ['trident', D('diamond', null), 3], tridentprojprotdamage: ['trident', D('diamond', 'projectile_protection'), 3],
  fireballarmor10damage: ['fireball', IRH, 14], fireballarmor20damage: ['fireball', D('diamond', null), 14], fireballblastprotdamage: ['fireball', D('diamond', 'blast_protection'), 14],
  fireballfireprotdamage: ['fireball', D('diamond', 'fire_protection'), 14] };
const serverDiff = (R, G, posUntil) => { for (let t = 0; t < T; t++) {
  if (t <= posUntil && R[t].pos.some((c, k) => c !== G.pos[t][k])) return { tick: t, field: 'pos' };
  if (Math.abs(R[t].hp - G.hp[t]) > 1e-6) return { tick: t, field: 'hp' }; } return null; };

let bad = 0, breaks = 0, asserts = 0;
const ok = (c, m) => { asserts++; if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { asserts++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const checked = [];
for (const [name, [shot, gear, hit]] of Object.entries(LANES)) {
  const G = gold(name), R = engineArmoredTrace(0, { shot, gear });
  ok(R.length === T && R[0].hp === 20 && G.hp[0] === 20, `${name}: rows/start hp`);
  ok(R.findIndex((r) => r.hp < 20) === hit && G.hp.findIndex((h) => h < 20) === hit, `${name}: hit at tick ${hit}`);
  ok(serverDiff(R, G, 14) === null, `${name}: engine vs real-server trace: ${JSON.stringify(serverDiff(R, G, 14))}`);
  ok(compareTraces(R, engineArmoredTrace(1, { shot, gear }), { fields: ['hp'] }) === null, `${name}: hp is salt-independent`);
  const bent = R.map((r) => ({ ...r, hp: r.hp < 20 ? r.hp + 0.25 : r.hp }));
  caught(serverDiff(bent, G, 14)?.field === 'hp', `${name}: serverDiff catches a wrong damage`);
  const bare = engineArmoredTrace(0, { shot, gear: {} });
  caught(serverDiff(bare, G, 14)?.field === 'hp', `${name}: serverDiff catches armour ignored`);
  checked.push(`${name}: final health ${R[T - 1].hp.toFixed(4)} after the ${shot} hit at tick ${hit}, engine vs real-server rep 0`);
}
mkdirSync(new URL('./mobproof/out/', import.meta.url), { recursive: true });
writeFileSync(new URL('./mobproof/out/damage-armored.json', import.meta.url), JSON.stringify({ zombie: { pass: !bad, checked, failed: bad ? ['see lockstep-armoredprojectile'] : [] } }));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`armoredprojectile: ${Object.keys(LANES).length} lanes, ${bad ? 'FAILED' : '0 divergences'}: ${asserts} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
