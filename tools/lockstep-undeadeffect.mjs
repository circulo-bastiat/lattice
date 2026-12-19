#!/usr/bin/env node
// lockstep-undeadeffect -- #13563 (DMG-MAGIC-AND-EFFECTS, part of #9188): effect damage/immunity on UNDEAD roster mobs against the REAL 1.18.2 server, tick by tick.
// Server half: lanes undeadinstanthealth (zombie, instant_health I), undeadpoison (zombie, poison III), witherskelnowither (wither_skeleton, wither III),
// skeletonwither (skeleton, wither III: the control), all NoAI, salt 0, Health/HurtTime per tick (dumped through run.mjs runLane, identical on both reps; the
// pilot on the mirror re-runs them). Golden = those traces: instant_health HURTS the undead by 6 at tick 1 (inverted, hurtTime 10 counting down);
// poison is refused by the zombie (flat 20); wither is refused by the wither skeleton (flat 20); the plain skeleton takes wither III at 1,11,21,31,41,51.
// The engine (ES.addStatusEffect / applyInstantEffect + ES.tick) must match per tick: health, hurtTime, pos. Writes mobproof/out/damage-undeadserver.json.
import { engineZombieTrace, harnessM } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { startX } from './referee/chasescen.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const T = 160, F = ['health', 'hurtTime', 'pos'];
const flat = () => Array.from({ length: T }, () => ({ hp: 20, ht: 0 }));
const countdown = (hits) => { const r = []; let hp = 20, ht = 0; for (let t = 0; t < T; t++) { if (hits[t]) { hp -= hits[t]; ht = 10; } else if (t > 0 && ht > 0) ht--; r.push({ hp, ht }); } return r; };
const LANES = {   // real-server golden (salt 0, 1.18.2): hits = { tick: damage }
  undeadinstanthealth: { mob: 'zombie', rows: countdown({ 1: 6 }), instant: true, act: (M, e) => M.Effects.applyInstantEffect(e, 'instant_health', 0, 1, null) },
  undeadpoison: { mob: 'zombie', rows: flat(), act: (M, e) => M.Effects.addStatusEffect(e, 'poison', 200, 2, false, true) },
  witherskelnowither: { mob: 'wither_skeleton', rows: flat(), act: (M, e) => M.Effects.addStatusEffect(e, 'wither', 60, 2, false, true) },
  skeletonwither: { mob: 'skeleton', rows: countdown({ 1: 1, 11: 1, 21: 1, 31: 1, 41: 1, 51: 1 }), act: (M, e) => M.Effects.addStatusEffect(e, 'wither', 60, 2, false, true) },
};
const gold = (k) => LANES[k].rows.map((r, t) => ({ tick: t, health: r.hp, hurtTime: r.ht, pos: [startX(), 0, 0.5] }));
function engine(k, o = {}) {
  const M = harnessM(), L = LANES[k], mob = o.mob || L.mob;
  const act = o.act || L.act;   // an instant effect: onTick(1) is after the first engine tick, the row the server shows at tick 1; a ticking one is given at the summon
  const rows = L.instant ? engineZombieTrace(0, { mob, noAI: true, T, onTick: (t, EL) => { if (t === 1) act(M, EL.list.find((e) => e.type === mob)); } })
    : engineZombieTrace(0, { mob, noAI: true, T, onStart: (EL) => act(M, EL.list.find((e) => e.type === mob)) });
  return rows.map((r) => ({ tick: r.tick, health: r.health, hurtTime: r.hurtTime, pos: r.pos }));
}
let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const out = {};
for (const k of Object.keys(LANES)) {
  const d = compareTraces(gold(k), engine(k), { fields: F });
  ok(d === null, k + ' diverged from the real server: ' + JSON.stringify(d));
  out[k] = d === null;
}
caught(compareTraces(gold('undeadinstanthealth'), engine('undeadinstanthealth', { mob: 'cow' }), { fields: F }) !== null, 'a living cow healed instead of the undead being hurt');
caught(compareTraces(gold('undeadpoison'), engine('undeadpoison', { mob: 'cow' }), { fields: F }) !== null, 'a poisonable mob in place of the zombie');
caught(compareTraces(gold('witherskelnowither'), engine('witherskelnowither', { mob: 'skeleton' }), { fields: F }) !== null, 'plain skeleton in place of the wither skeleton');
caught(compareTraces(gold('skeletonwither'), engine('skeletonwither', { act: (M, e) => M.Effects.addStatusEffect(e, 'wither', 60, 1, false, true) }), { fields: F }) !== null, 'wither II instead of III (tick spacing)');
const od = join(dirname(fileURLToPath(import.meta.url)), 'mobproof', 'out'); mkdirSync(od, { recursive: true });
const rows = {}; for (const k of Object.keys(LANES)) (rows[LANES[k].mob] ||= { pass: true, checked: [], failed: [] }), rows[LANES[k].mob].checked.push('lane ' + k + ' health/hurtTime per tick vs real server'), out[k] || (rows[LANES[k].mob].pass = false, rows[LANES[k].mob].failed.push(k));
writeFileSync(join(od, 'damage-undeadserver.json'), JSON.stringify(rows, null, 1));
console.log(`lockstep-undeadeffect: ${Object.keys(LANES).length} lanes: ${Object.keys(LANES).length + 4} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
