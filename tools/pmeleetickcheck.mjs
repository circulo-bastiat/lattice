#!/usr/bin/env node
// pmeleetickcheck -- #13556: engine per-tick sword blow vs the real-server per-tick golden (player-melee-tick.json), for every mob in the golden.
// Breaks its own data (anti-vacuity, D-30): a shifted hurtTime, a lost-health change, a wrong knockback speed, a missing mob.
import { measure } from './mobproof/damage-melee-taken.mjs';
import { compareMob, loadTickGolden } from './mobproof/damage-melee-tick.mjs';
const G = loadTickGolden(), mobs = Object.keys(G.cases);
let bad = 0, breaks = 0, ticks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
ok(mobs.length >= 10, `golden has ${mobs.length} mobs`);
const eng = {};
for (const m of mobs) {
  eng[m] = measure(m).trace; const r = compareMob(m, eng[m], G.cases[m]); ticks += r.ticks;
  ok(r.ticks > 0, `${m}: no ticks compared`); for (const f of r.failed) ok(false, f);
}
const m0 = mobs.includes('cow') ? 'cow' : mobs[0], cl = (o) => JSON.parse(JSON.stringify(o));
{ const t = cl(eng[m0]); t[2].hurtTime += 1; caught(compareMob(m0, t, G.cases[m0]).failed.length > 0, 'hurtTime shifted'); }
{ const t = cl(eng[m0]); t.forEach((x) => { x.health -= 1; }); caught(compareMob(m0, t, G.cases[m0]).failed.length > 0, 'extra damage'); }
{ const t = cl(eng[m0]); t[1].vel = [0.5, 0, 0]; caught(compareMob(m0, t, G.cases[m0]).failed.length > 0, 'knockback speed'); }
{ const g = cl(G.cases[m0]); g.ht = g.ht.map((a) => a.map(() => 0)); caught(compareMob(m0, eng[m0], g).failed.length > 0, 'server never hurt'); }
caught(compareMob(m0, eng[m0], null).failed.length > 0, 'mob absent from golden');
caught(compareMob(m0, null, G.cases[m0]).failed.length > 0, 'engine trace absent');
console.log(`ok: pmeleetick: ${breaks} breaks caught, ${mobs.length} mobs, ${ticks} server ticks, ${bad} problems`);
process.exit(bad ? 1 : 0);
