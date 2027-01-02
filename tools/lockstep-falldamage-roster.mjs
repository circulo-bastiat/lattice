#!/usr/bin/env node
// lockstep-falldamage-roster -- #13964 (DMG-FALL-b slice A): per-tick fall damage for roster mobs beyond pig/chicken vs the REAL 1.18.2 server.
// Lanes fallhorse (HorseBase: ceil(10*0.5-3)=2), fallfox (5), fallgoat (none), fallzombie (7), fallmagma (immune); fallslime (size-1 slime: Health clamps 20->1 = maxHealth, #14455: the engine slime must be size 1 BEFORE tick 1, else its air drift (0.02*movementSpeed) is the random size's), each run through
// pilot.mjs --lanes ... (salts 0-2, two fresh server runs per salt). The golden is READ from tools/referee/lockstep/pilot-results/<sha>/<lane>-<salt>.json
// (no hand-typed numbers): every salt's rep-a trace is used; a salt whose two reps differ in position (same:false: a goat/fox wanders, its Health/HurtTime do not) must still agree with the other salts on hurtTime (asserted). The golden health is
// the salt-majority trace; the engine mob is given the server's starting health (the lane's mobhp) and must match per tick: hurtTime on all
// ticks, health on the ticks up to the end of the hurt window (the horse's random nextInt(900) regeneration is the server's own RNG, later).
import { engineZombieTrace, harnessM } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url)), PR = join(TD, 'referee', 'lockstep', 'pilot-results');
const LANES = { fallhorse: 'horse', fallfox: 'fox', fallgoat: 'goat', fallzombie: 'zombie', fallmagma: 'magma_cube', fallslime: 'slime' };
const T = 160, LAND = 18, WIN = LAND + 11, F = ['health', 'hurtTime'];
let bad = 0, breaks = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const results = (lane) => { const o = [];
  for (const d of readdirSync(PR)) for (const f of readdirSync(join(PR, d))) { const m = f.match(new RegExp('^' + lane + '-(\\d+)\\.json$')); if (m) { const r = JSON.parse(readFileSync(join(PR, d, f), 'utf8')); if (r.trace) o.push({ salt: +m[1], same: r.same, t: JSON.parse(r.trace).hurt }); } }
  return o.sort((a, b) => a.salt - b.salt); };
const rows = (t, win) => t.hp.map((h, i) => ({ tick: i, health: h, hurtTime: t.ht[i] })).slice(0, win || T);
const engine = (mob, hp0, patch) => engineZombieTrace(0, { mob, up: 10, T, onStart: mob === 'slime' ? (EL) => { const e = EL.list.find((x) => x.type === mob); harnessM().Slime.setSize(e, 1, true); e.health = hp0; } : undefined, onTick: (t, EL) => { if (t === 1) { const e = EL.list.find((x) => x.type === mob); if (mob !== 'slime') { e.maxHealth = hp0; e.health = hp0; } if (patch) patch(e); } } })
  .map((r) => ({ tick: r.tick, health: r.health, hurtTime: r.hurtTime }));
const summary = {};
for (const [lane, mob] of Object.entries(LANES)) {
  const rs = results(lane); ok(rs.length >= 2, lane + ': need >= 2 stable salts of real-server trace, have ' + rs.length);
  if (rs.length < 2) continue;
  const hp0 = rs[0].t.hp[0], drop = (r) => r.t.hp[LAND - 1] - r.t.hp[LAND];
  const htKey = (r) => JSON.stringify(r.t.ht);
  // every stable salt agrees on the hurt timer; the damage is the salt-majority one
  ok(new Set(rs.map(htKey)).size === 1, lane + ': hurtTime differs between salts');
  const cnt = {}; rs.forEach((r) => { cnt[drop(r)] = (cnt[drop(r)] || 0) + 1; });
  const dmg = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  const G = rows(rs.find((r) => drop(r) === dmg).t, WIN), E = engine(mob, hp0), Ew = E.slice(0, WIN);
  const d = compareTraces(G, Ew, { fields: F }); ok(d === null, lane + ' diverged from the real server (' + rs.length + ' salts): ' + JSON.stringify(d));
  const Gh = rows(rs[0].t).map((r) => ({ tick: r.tick, hurtTime: r.hurtTime })), dh = compareTraces(Gh, E.map((r) => ({ tick: r.tick, hurtTime: r.hurtTime })), { fields: ['hurtTime'] });
  ok(dh === null, lane + ' hurt timer over all ' + T + ' ticks diverged: ' + JSON.stringify(dh));
  summary[lane] = { salts: rs.map((r) => r.salt), damage: dmg, engineDamage: hp0 - E[LAND].health };
  console.log(`${lane}: salts ${rs.map((r) => r.salt)} server damage ${dmg} engine damage ${hp0 - E[LAND].health}, ${d === null ? 'per-tick match' : 'DIVERGES'}`);
  // anti-vacuity: the golden moves -> the comparison fails
  caught(compareTraces(G, Ew.map((r, t) => (t === LAND + 2 ? { ...r, health: r.health + 1 } : r)), { fields: F })?.field === 'health', lane + ': health moves');
  caught(compareTraces(G, Ew.map((r, t) => (t === LAND + 2 ? { ...r, hurtTime: r.hurtTime + 1 } : r)), { fields: F })?.field === 'hurtTime', lane + ': hurt timer moves');
  if (dmg) caught(compareTraces(G, engine(mob, hp0, (e) => { e.y += 1; }).slice(0, WIN), { fields: F }) !== null, lane + ': a 1-block longer fall changes damage/landing tick');
  if (dmg) caught(compareTraces(G, Ew.slice(1).concat(Ew.slice(-1)), { fields: F }) !== null, lane + ': an off-by-one landing tick');
}
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`falldamage-roster: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
