#!/usr/bin/env node
// lockstep-fallfeather-real -- #13964 (DMG-FALL-b slice C): a pig dropped 10 blocks wearing diamond boots with Feather Falling IV
// vs the REAL 1.18.2 server (lane fallpigfeatherdamage: ArmorItems in the summon NBT). EPF 4*3=12 -> 7*(1-12/25)=3.64 (fall bypasses armour points).
// The golden is READ from tools/referee/lockstep/pilot-results/<sha>/fallpigfeatherdamage-<salt>.json. Compared per tick on health and hurtTime.
import { engineZombieTrace, harnessM } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url)), PR = join(TD, 'referee', 'lockstep', 'pilot-results');
// health tolerance 1e-5: the server stores Health as a float32 (6.36), the engine a double (6.359999999999999).
const LANE = 'fallpigfeatherdamage', LAND = 18, WIN = LAND + 11, F = ['health', 'hurtTime'];
let bad = 0, breaks = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const rs = [];
for (const d of readdirSync(PR)) for (const f of readdirSync(join(PR, d))) { const m = f.match(new RegExp('^' + LANE + '-(\\d+)\\.json$')); if (m) { const r = JSON.parse(readFileSync(join(PR, d, f), 'utf8')); if (r.trace && r.same) rs.push({ salt: +m[1], t: JSON.parse(r.trace).hurt }); } }
rs.sort((a, b) => a.salt - b.salt);
ok(rs.length >= 2, 'need >= 2 stable salts, have ' + rs.length);
const rows = (t) => t.hp.map((h, i) => ({ tick: i, health: h, hurtTime: t.ht[i] })).slice(0, WIN);
const engine = (lvl, up = 10) => engineZombieTrace(0, { mob: 'pig', up, T: WIN + 1,
  onTick: (t, EL) => { if (t !== 1) return; const M = harnessM(), e = EL.list.find((x) => x.type === 'pig'); e.maxHealth = hp0; e.health = hp0;
    if (lvl) M.Equip.setEquipped(e, M.Items.FEET, M.Inventory.stack('diamond_boots', 1, 0, { Enchantments: [{ id: 'minecraft:feather_falling', lvl }] })); } })
  .map((r) => ({ tick: r.tick, health: r.health, hurtTime: r.hurtTime })).slice(0, WIN);
let hp0 = 0;
if (rs.length) {
  hp0 = rs[0].t.hp[0]; const G = rows(rs[0].t);
  for (const r of rs) ok(JSON.stringify(rows(r.t)) === JSON.stringify(G), 'salt ' + r.salt + ' differs from salt ' + rs[0].salt);
  const E = engine(4), d = compareTraces(G, E, { fields: F, tol: { health: 1e-5 } });
  ok(d === null, 'diverged from the real server: ' + JSON.stringify(d));
  console.log(`${LANE}: salts ${rs.map((r) => r.salt)} server damage ${hp0 - G[WIN - 1].health} engine damage ${hp0 - E[WIN - 1].health}, ${d === null ? 'per-tick match' : 'DIVERGES'}`);
  caught(compareTraces(G, E.map((r, t) => (t === LAND + 2 ? { ...r, health: r.health + 1 } : r)), { fields: F, tol: { health: 1e-5 } })?.field === 'health', 'health moves');
  caught(compareTraces(G, E.map((r, t) => (t === LAND + 2 ? { ...r, hurtTime: r.hurtTime + 1 } : r)), { fields: F, tol: { health: 1e-5 } })?.field === 'hurtTime', 'hurt timer moves');
  caught(compareTraces(G, engine(0)) !== null, 'dropping the boots (7 damage) is reported');
  caught(compareTraces(G, engine(3)) !== null, 'Feather Falling III instead of IV is reported');
  caught(compareTraces(G, engine(4, 11)) !== null, 'a 1-block longer fall changes the trace');
}
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`fallfeather-real: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
