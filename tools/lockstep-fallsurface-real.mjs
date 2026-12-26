#!/usr/bin/env node
// lockstep-fallsurface-real -- #13964 (DMG-FALL-b slice B): a pig dropped 10 blocks onto slime_block (bounce, no damage), hay_block, honey_block, red_bed and water (damage x0.2 -> 10 -> 8)
// vs the REAL 1.18.2 server. Lanes fallpig{slime,hay,honey}damage (runchase `landing` field: a 3x3 patch under the drop point), pilot salts 0-2+ (an unstable salt is replaced).
// The golden is READ from tools/referee/lockstep/pilot-results/<sha>/<lane>-<salt>.json (no hand-typed numbers). Compared per tick on health and hurtTime up to the end of the hurt window.
import { engineZombieTrace, harnessM } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { startX } from './referee/chasescen.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url)), PR = join(TD, 'referee', 'lockstep', 'pilot-results');
const LANES = { fallpigslimedamage: 'slime_block', fallpighaydamage: 'hay_block', fallpighoneydamage: 'honey_block', fallpigbeddamage: 'red_bed', fallpigwaterdamage: 'water' };
const T = 160, LAND = 18, WIN = LAND + 11, F = ['health', 'hurtTime'];
let bad = 0, breaks = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const results = (lane) => { const o = [];
  for (const d of readdirSync(PR)) for (const f of readdirSync(join(PR, d))) { const m = f.match(new RegExp('^' + lane + '-(\\d+)\\.json$')); if (m) { const r = JSON.parse(readFileSync(join(PR, d, f), 'utf8')); if (r.trace && r.same) o.push({ salt: +m[1], t: JSON.parse(r.trace).hurt }); } }
  return o.sort((a, b) => a.salt - b.salt); };
const rows = (t) => t.hp.map((h, i) => ({ tick: i, health: h, hurtTime: t.ht[i] })).slice(0, WIN);
const engine = (block, hp0, up = 10) => engineZombieTrace(0, { mob: 'pig', up, T: WIN + 1,
  build: (h) => { if (!block) return; const st = h.M.States.stateOf(block), x0 = Math.floor(startX()); for (let x = x0 - 1; x <= x0 + 1; x++) for (let z = -1; z <= 1; z++) h.w.set(x, -1, z, st); },
  onTick: (t, EL) => { if (t === 1) { const e = EL.list.find((x) => x.type === 'pig'); e.maxHealth = hp0; e.health = hp0; } } })
  .map((r) => ({ tick: r.tick, health: r.health, hurtTime: r.hurtTime })).slice(0, WIN);
for (const [lane, block] of Object.entries(LANES)) {
  const rs = results(lane); ok(rs.length >= 2, lane + ': need >= 2 stable salts, have ' + rs.length); if (rs.length < 2) continue;
  const hp0 = rs[0].t.hp[0], G = rows(rs[0].t);
  for (const r of rs) ok(JSON.stringify(rows(r.t)) === JSON.stringify(G), lane + ': salt ' + r.salt + ' differs from salt ' + rs[0].salt);
  const E = engine(block, hp0), d = compareTraces(G, E, { fields: F });
  ok(d === null, lane + ' diverged from the real server: ' + JSON.stringify(d));
  console.log(`${lane}: salts ${rs.map((r) => r.salt)} server damage ${hp0 - G[WIN - 1].health} engine damage ${hp0 - E[WIN - 1].health}, ${d === null ? 'per-tick match' : 'DIVERGES'}`);
  caught(compareTraces(G, E.map((r, t) => (t === LAND + 2 ? { ...r, health: r.health + 1 } : r)), { fields: F })?.field === 'health', lane + ': health moves');
  caught(compareTraces(G, E.map((r, t) => (t === LAND + 2 ? { ...r, hurtTime: r.hurtTime + 1 } : r)), { fields: F })?.field === 'hurtTime', lane + ': hurt timer moves');
  caught(compareTraces(G, engine(null, hp0)) !== null, lane + ': dropping the surface (stone floor, 7 damage) is reported');
  if (hp0 - G[WIN - 1].health) caught(compareTraces(G, engine(block, hp0, 11)) !== null, lane + ': a 1-block longer fall changes the trace');
}
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`fallsurface-real: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
