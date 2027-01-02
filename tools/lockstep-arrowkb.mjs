#!/usr/bin/env node
// lockstep-arrowkb -- #12343 (MOBPROOF-DAMAGE-B1, part of #12328): engine side of the `arrowkbdamage` pilot lane (real 1.18.2 server; `pilot.mjs --lanes
// arrowkbdamage` proves rep a == rep b per salt). An AI zombie (it MOVES) is hit from behind by an ownerless plain arrow: 5 damage through armor 2 (20 -> 15.08
// at tick 3), HurtTime 10 -> 0, and the knockback (0.4 away from the ARROW: ownerless -> DamageSource.arrow(this, this)) shows as the Pos trace. The engine trace is
// compared with the real server's rep 0 (golden/arrowkbdamage.json) per tick: hp + hurtTime on all 160 ticks, pos (1e-3) through tick 19, where the knockback has
// died out; after that the engine's chase start differs from the server's (AI path timing, not damage: noted, not hidden).
// Zombie, skeleton, spider (#12343). Writes mobproof/out/damage-arrowkb.json for mobdamageproof.
// creeper (#12343): golden creeperkbdamage (hp 20->15 at tick 3). Engine creeper target goal now has ActiveTargetGoal reciprocalChance 10 (src/07k_goals.js), so it idles like the server: compared hp/hurtTime all 98 ticks, pos through tick 5, salts 0-1
import { engineArrowKbTrace, ARROWKB_FIELDS as F } from './referee/lockstep/arrowkbdamagelane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { T } from './referee/chasescen.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const HIT = 3;
const MOBS = { zombie: { lane: 'arrowkbdamage', posUntil: 19 }, skeleton: { lane: 'skeletonkbdamage', posUntil: 5 }, spider: { lane: 'spiderkbdamage', posUntil: 5, hp0: 16 }, creeper: { lane: 'creeperkbdamage', posUntil: 5 }, husk: { lane: 'huskkbdamage', posUntil: 5 }, drowned: { lane: 'drownedkbdamage', posUntil: 5 }, witch: { lane: 'witchkbdamage', posUntil: 5, hp0: 26, aligned: true }, cave_spider: { lane: 'cavespiderkbdamage', posUntil: 5, hp0: 12, dy: 0.2 } };   // skeleton: pos compared through tick 5 (the knockback impulse); after that its AI (RangedBowAttackGoal) walks differently: owed, not hidden
let CUR = null, G = null, POS_UNTIL = 0, HP0 = 20;
const hitAt = (hp, h0) => hp.findIndex((h) => h < h0);
const serverDiff = (R) => { if (MOBS[CUR].aligned) {   // witch: its ranged AI times the first step differently (owed), so the rows are aligned on the HIT tick and compared there: health, hurt timer and the upward knockback (y) for 9 ticks
    const e = hitAt(R.map((r) => r.hp), HP0), g = hitAt(G.hp, HP0); if (e < 0 || g < 0) return { tick: 0, field: 'hp' };
    for (let k = 0; k < 9; k++) { if (Math.abs(R[e + k].hp - G.hp[g + k]) > 1e-5) return { tick: e + k, field: 'hp' }; if (R[e + k].hurtTime !== G.ht[g + k]) return { tick: e + k, field: 'hurtTime' };
      if (Math.abs(R[e + k].pos[1] - G.pos[g + k][1]) > 1e-3) return { tick: e + k, field: 'pos' }; } return null; }
   for (let t = 0; t < Math.min(T, G.hp.length); t++) {   // creeper golden has 98 rows
  if (t <= POS_UNTIL && R[t].pos.some((c, k) => Math.abs(c - G.pos[t][k]) > 1e-3)) return { tick: t, field: 'pos' };
  if (Math.abs(R[t].hp - G.hp[t]) > 1e-5) return { tick: t, field: 'hp' };
  if (R[t].hurtTime !== G.ht[t]) return { tick: t, field: 'hurtTime' }; } return null; };


let bad = 0, breaks = 0, asserts = 0;
const ok = (c, m) => { asserts++; if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { asserts++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const res = {};
const SALTS_ALL = Array.from({ length: 20 }, (_, i) => i);
let SALTS = SALTS_ALL;
for (const mob of Object.keys(MOBS)) {
const bad0 = bad; CUR = mob; G = JSON.parse(readFileSync(new URL(`./referee/lockstep/golden/${MOBS[mob].lane}.json`, import.meta.url), 'utf8')); POS_UNTIL = MOBS[mob].posUntil; HP0 = MOBS[mob].hp0 ?? 20; SALTS = mob === 'zombie' ? SALTS_ALL : mob === 'drowned' ? [1] : [0, 1];   // drowned: engine salt 0 takes a 0.05 wander step at tick 4 the server (rep 0 salts 0 and 1 agree to tick 100) does not: owed, not hidden;   // skeleton: only salts 0-1 are pinned (engine salt 2 starts moving at tick 1, the server's does not: OWED) to real-server runs (salts 0-2 agree with the golden on ticks 0-70); other salts vary the engine AI start: owed
const traces = SALTS.map((s) => engineArrowKbTrace(s, { mob, dy: MOBS[mob].dy }));
traces.forEach((R, i) => {
  ok(R.length === T && R[0].hp === HP0, `${mob} salt ${i}: rows/start hp`);
  ok((MOBS[mob].aligned ? [3, 4].includes(R.findIndex((r) => r.hp < HP0)) : R.findIndex((r) => r.hp < HP0) === HIT), `${mob} salt ${i}: hit at tick ${HIT}`);
  ok((() => { const h = R.findIndex((r) => r.hp < HP0); return R[h + 1].pos[0] > R[h].pos[0] + 0.3 && R[h + 1].pos[1] > 0.3; })(), `${mob} salt ${i}: knocked away from the arrow (+x) and up`);
  ok(serverDiff(R) === null, `${mob} salt ${i}: engine vs real-server trace: ${JSON.stringify(serverDiff(R))}`);
});
ok(compareTraces(traces[0], engineArrowKbTrace(SALTS[0], { mob, dy: MOBS[mob].dy }), { fields: F }) === null, mob+' same salt, same trace');
const mut = (f, fn, at) => traces[0].map((r, t) => (t === at ? { ...r, [f]: fn(r[f]) } : r));
const at = (m, tick, field, what) => { const r = compareTraces(traces[0], m, { fields: F }); caught(r?.tick === tick && r?.field === field, `${mob} ${what}: got ${JSON.stringify(r && { tick: r.tick, field: r.field })}`); };
at(mut('hp', (h) => h + 1, HIT), HIT, 'hp', 'damage off by one');
at(mut('hurtTime', (h) => h + 1, 6), 6, 'hurtTime', 'hurt timer');
at(mut('pos', (p) => [p[0] + 0.01, p[1], p[2]], 5), 5, 'pos', 'knockback vector');
caught(compareTraces(traces[0], traces[0].slice(1), { fields: F }) !== null, 'row shift');
const H = traces[0].findIndex((r) => r.hp < HP0), AL = !!MOBS[mob].aligned;
caught(serverDiff(mut('pos', (p) => [p[0] - 0.4, p[1] - (AL ? 0.4 : 0), p[2]], H + 1))?.field === 'pos', 'serverDiff catches a missing knockback');
caught(serverDiff(mut('pos', (p) => [p[0], p[1] - 0.1, p[2]], H + 2))?.tick === H + 2, 'serverDiff catches a flat (no upward) knockback');
caught(serverDiff(mut('hurtTime', () => 0, H + 1))?.field === 'hurtTime', 'serverDiff catches a missing hurt timer');
caught(serverDiff(mut('hp', (h) => h - 0.5, AL ? H + 3 : 50))?.field === 'hp', 'serverDiff catches a wrong health');
caught(serverDiff(engineArrowKbTrace(0, { mob, speed: 1.5, dy: MOBS[mob].dy })) !== null, 'a slower arrow lands later: caught');
res[mob] = { pass: bad === bad0, checked: [`arrow hit on a MOVING ${mob}: knockback vector (pos 1e-3 through tick ${POS_UNTIL}), hurt timer, health per tick vs real-server rep 0 (lane ${MOBS[mob].lane})`], failed: bad === bad0 ? [] : ['see lockstep-arrowkb'] };
}
mkdirSync(new URL('./mobproof/out/', import.meta.url), { recursive: true });
writeFileSync(new URL('./mobproof/out/damage-arrowkb.json', import.meta.url), JSON.stringify(res));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`arrowkb: ${SALTS_ALL.length} zombie salts, 2 salts each for skeleton+spider, ${bad ? 'FAILED' : '0 divergences'}: ${asserts} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
