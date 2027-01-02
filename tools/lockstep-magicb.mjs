#!/usr/bin/env node
// lockstep-magicb -- #14020 (DMG-MAGIC-b, part of #9188): magic damage / poison immunity per class on LIVING (non-undead) mobs vs the REAL 1.18.2 server per tick.
// Golden (tools/golden/dmg-magic-b-1.18.2.json, dumped by lockstep/run.mjs runLane salt 0 from lanes cowinstantdamage, spiderpoison, cavespiderpoison, cowpoison; both reps equal):
// instant_damage I hurts the cow by 6 at tick 1 (hurtTime 10 counting down); poison III ticks the cow down to 1 (never kills); spider and cave_spider REFUSE poison (flat).
// #14020 also: lingering/dragon-breath area_effect_cloud on mobs (cowcloudpoison, spidercloudpoison, zombiecloudhealing, cowclouddragon, cowcloudhealing, zombiecloudregen).
// The engine (ES.applyInstantEffect / addStatusEffect + ES.tick) must match health + hurtTime per tick. Writes mobproof/out/damage-magicb.json (merged into damage.json).
import { engineZombieTrace, harnessM } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { startX } from './referee/chasescen.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url));
const G = JSON.parse(readFileSync(join(TD, 'golden', 'dmg-magic-b-1.18.2.json'), 'utf8'));
const T = 160, F = ['health', 'hurtTime'];
const LANES = {
  cowinstantdamage: { mob: 'cow', instant: true, act: (M, e) => M.Effects.applyInstantEffect(e, 'instant_damage', 0, 1, null) },
  spiderpoison: { mob: 'spider', act: (M, e) => M.Effects.addStatusEffect(e, 'poison', 200, 2, false, true) },
  cavespiderpoison: { mob: 'cave_spider', act: (M, e) => M.Effects.addStatusEffect(e, 'poison', 200, 2, false, true) },
  cowpoison: { mob: 'cow', act: (M, e) => M.Effects.addStatusEffect(e, 'poison', 200, 2, false, true) },
};
// clouds (lingering potion / dragon breath): the server summons the cloud after the mob; lanes cowcloudpoison, spidercloudpoison, zombiecloudhealing, cowclouddragon
const LING = { radius: 3, waitTime: 10, radiusOnUse: -0.5, radiusGrowth: -0.005, reapplicationDelay: 20, duration: 600 };
const DRAGON = { radius: 5, waitTime: 10, duration: 50, reapplicationDelay: 20, custom: [{ effect: 'instant_damage', duration: 1, amplifier: 0 }] };
const cloud = (opts) => (M, e, EL) => { EL.spawn('area_effect_cloud', 11.5, e.y, e.z, { ...opts }); };
Object.assign(LANES, {
  cowcloudpoison: { mob: 'cow', act: cloud({ ...LING, potionId: 'strong_poison' }) },
  spidercloudpoison: { mob: 'spider', act: cloud({ ...LING, potionId: 'strong_poison' }) },
  zombiecloudhealing: { mob: 'zombie', act: cloud({ ...LING, potionId: 'healing' }) },
  cowclouddragon: { mob: 'cow', act: cloud(DRAGON) },
  cowcloudhealing: { mob: 'cow', act: (M, e, EL) => { e.health = 2; cloud({ ...LING, potionId: 'healing' })(M, e, EL); } },
  zombiecloudregen: { mob: 'zombie', act: (M, e, EL) => { e.health = 5; cloud({ ...LING, potionId: 'strong_regeneration' })(M, e, EL); } },
});
const gold = (k) => G[k].hp.slice(0, T).map((h, t) => ({ tick: t, health: h, hurtTime: G[k].ht[t] }));
function engine(k, o = {}) {
  const M = harnessM(), L = LANES[k], mob = o.mob || L.mob, act = o.act || L.act;
  const rows = L.instant ? engineZombieTrace(0, { mob, noAI: true, T, onTick: (t, EL) => { if (t === 1) act(M, EL.list.find((e) => e.type === mob), EL); } })
    : engineZombieTrace(0, { mob, noAI: true, T, onStart: (EL) => act(M, EL.list.find((e) => e.type === mob), EL) });
  return rows.map((r) => ({ tick: r.tick, health: r.health, hurtTime: r.hurtTime }));
}
let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const out = {};
for (const k of Object.keys(LANES)) {
  const d = compareTraces(gold(k), engine(k), { fields: F });
  ok(d === null, k + ' diverged from the real server: ' + JSON.stringify(d)); out[k] = d === null;
}
caught(compareTraces(gold('cowpoison'), engine('cowpoison', { mob: 'spider' }), { fields: F }) !== null, 'poisonable spider in place of the cow');
caught(compareTraces(gold('spiderpoison'), engine('spiderpoison', { mob: 'cow' }), { fields: F }) !== null, 'cow in place of the poison-immune spider');
caught(compareTraces(gold('cavespiderpoison'), engine('cavespiderpoison', { mob: 'cow' }), { fields: F }) !== null, 'cow in place of the poison-immune cave spider');
caught(compareTraces(gold('cowinstantdamage'), engine('cowinstantdamage', { mob: 'zombie' }), { fields: F }) !== null, 'undead healed in place of the cow hurt');
caught(compareTraces(gold('cowcloudpoison'), engine('cowcloudpoison', { mob: 'spider' }), { fields: F }) !== null, 'poison-immune spider in the poison cloud instead of the cow');
caught(compareTraces(gold('zombiecloudhealing'), engine('zombiecloudhealing', { mob: 'cow' }), { fields: F }) !== null, 'living cow in the healing cloud instead of the undead');
caught(compareTraces(gold('cowclouddragon'), engine('cowclouddragon', { act: cloud({ ...DRAGON, reapplicationDelay: 10 }) }), { fields: F }) !== null, 'dragon breath reapplying every 10 ticks');
caught(compareTraces(gold('cowcloudhealing'), engine('cowcloudhealing', { mob: 'zombie' }), { fields: F }) !== null, 'undead hurt in place of the living cow healed');
caught(compareTraces(gold('zombiecloudregen'), engine('zombiecloudregen', { act: (M, e, EL) => { e.health = 5; M.Effects.addStatusEffect(e, 'speed', 100, 0); e.health = 6; } }), { fields: F }) !== null, 'zombie that gains health under regeneration');
const od = join(TD, 'mobproof', 'out'); mkdirSync(od, { recursive: true });
const rows = {}; for (const k of Object.keys(LANES)) { const r = (rows[LANES[k].mob] ||= { pass: true, checked: [], failed: [] }); r.checked.push('lane ' + k + ' health/hurtTime per tick vs real server'); if (!out[k]) { r.pass = false; r.failed.push(k); } }
writeFileSync(join(od, 'damage-magicb.json'), JSON.stringify(rows, null, 1));
console.log(`lockstep-magicb: ${Object.keys(LANES).length} lanes: ${Object.keys(LANES).length + 9} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
