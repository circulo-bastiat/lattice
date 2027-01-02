#!/usr/bin/env node
// lockstep-fallarmor-real -- #14472 (DMG-FALL-c, slice C of #13964): a zombie dropped 10 blocks wearing (a) full iron (fall damage ignores armour points: 7)
// and (b) iron boots with Feather Falling IV (EPF 12 -> 7 x 0.52) vs the REAL 1.18.2 server. Lanes fallzombiearmordamage / fallzombieffdamage, pilot salts 0-2.
// The golden is READ from tools/referee/lockstep/pilot-results/<sha>/<lane>-<salt>.json. Compared per tick on health and hurtTime up to the end of the hurt window.
import { engineZombieTrace, harnessM } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url)), PR = join(TD, 'referee', 'lockstep', 'pilot-results');
const IRON = { iron_boots: null, iron_leggings: null, iron_chestplate: null, iron_helmet: null };
const LANES = { fallzombiearmordamage: IRON, fallzombieffdamage: { iron_boots: 'feather_falling' } };
const SLOT = { boots: 'FEET', leggings: 'LEGS', chestplate: 'CHEST', helmet: 'HEAD' };
const LAND = 18, WIN = LAND + 11, F = ['health', 'hurtTime'];
let bad = 0, breaks = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const results = (lane) => { const o = [];
  for (const d of readdirSync(PR)) for (const f of readdirSync(join(PR, d))) { const m = f.match(new RegExp('^' + lane + '-(\\d+)\\.json$')); if (m) { const r = JSON.parse(readFileSync(join(PR, d, f), 'utf8')); if (r.trace && r.same) o.push({ salt: +m[1], t: JSON.parse(r.trace).hurt, pos: JSON.parse(r.trace).pos }); } }
  return o.sort((a, b) => a.salt - b.salt); };
const ys = (r) => r.pos.slice(0, WIN).map((p) => p[1]);
const rows = (t) => t.hp.map((h, i) => ({ tick: i, health: h, hurtTime: t.ht[i] })).slice(0, WIN);
const engineFull = (gear, up = 10) => engineZombieTrace(0, { mob: 'zombie', up, T: WIN + 1,
  onTick: (t, EL, h) => { if (t !== 1) return; const M = harnessM();
    const e = EL.list.find((x) => x.type === 'zombie'), IT = M.Items;
    for (const s of Object.values(SLOT)) M.Equip.setEquipped(e, IT[s], null);
    for (const [item, ench] of Object.entries(gear)) M.Equip.setEquipped(e, IT[SLOT[item.split('_')[1]]], { i: IT.of(item), n: 1, ...(ench ? { t: { Enchantments: [{ id: 'minecraft:' + ench, lvl: 4 }] } } : null) }); } })
const engine = (gear, up = 10) => engineFull(gear, up).map((r) => ({ tick: r.tick, health: r.health, hurtTime: r.hurtTime })).slice(0, WIN);
for (const [lane, gear] of Object.entries(LANES)) {
  const rs = results(lane); ok(rs.length >= 2, lane + ': need >= 2 stable salts, have ' + rs.length); if (rs.length < 2) continue;
  const hp0 = rs[0].t.hp[0], G = rows(rs[0].t);
  for (const r of rs) ok(JSON.stringify(rows(r.t)) === JSON.stringify(G), lane + ': salt ' + r.salt + ' differs from salt ' + rs[0].salt);
  const E = engine(gear), d = compareTraces(G, E, { fields: F });
  ok(d === null, lane + ' diverged from the real server: ' + JSON.stringify(d));
  // position per tick (the fall and landing, no knockback in a pure fall): the engine y must follow the real server's
  const EF = engineFull(gear), dy = ys(rs[0]).map((y, t) => Math.abs(y - (EF[t].pos ? EF[t].pos[1] : NaN)));
  ok(Math.max(...dy) < 1e-3, lane + ': y per tick differs from the real server, worst ' + Math.max(...dy));
  for (const r of rs) ok(JSON.stringify(ys(r)) === JSON.stringify(ys(rs[0])), lane + ': salt ' + r.salt + ' y differs');
  caught(Math.max(...dy.map((v, t) => (t === LAND ? v + 0.01 : v))) >= 1e-3, lane + ': a 0.01 y shift at landing is seen');
  console.log(`${lane}: salts ${rs.map((r) => r.salt)} server damage ${hp0 - G[WIN - 1].health} engine damage ${hp0 - E[WIN - 1].health}, ${d === null ? 'per-tick match' : 'DIVERGES'}`);
  caught(compareTraces(G, E.map((r, t) => (t === LAND + 2 ? { ...r, health: r.health + 1 } : r)), { fields: F })?.field === 'health', lane + ': health moves');
  caught(compareTraces(G, E.map((r, t) => (t === LAND + 2 ? { ...r, hurtTime: r.hurtTime + 1 } : r)), { fields: F })?.field === 'hurtTime', lane + ': hurt timer moves');
  caught(compareTraces(G, engine({})) !== null === (lane === 'fallzombieffdamage'), lane + ': dropping the gear is reported only where it matters');
  caught(compareTraces(G, engine(gear, 11)) !== null, lane + ': a 1-block longer fall changes the trace');
}
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`fallarmor-real: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
