#!/usr/bin/env node
// lockstep-fallkb-real -- #14472 (DMG-FALL-c, slice C of #13964): knockback on the dropped, armoured mob. A zombie in full iron is dropped 10 blocks and hit
// mid-fall by a plain arrow (+x). Real 1.18.2 server lane fallzombiearmorkbdamage (pilot salts 0-2) vs the engine, per tick: pos x/y/z (1e-3), health, hurtTime
// through the end of the hurt window (pos through tick 20: later the zombie's AI walks salt-dependently). Golden READ from tools/referee/lockstep/pilot-results/<sha>/fallzombiearmorkbdamage-<salt>.json.
import { engineZombieTrace, harnessM } from './referee/lockstep/zombielane.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const PR = join(dirname(fileURLToPath(import.meta.url)), 'referee', 'lockstep', 'pilot-results'), LANE = 'fallzombiearmorkbdamage';
const SLOT = { boots: 'FEET', leggings: 'LEGS', chestplate: 'CHEST', helmet: 'HEAD' }, WIN = 29, HIT = 3, POS = 20;   // pos is compared through tick 20 (the knockback, the landing, the slide): after it the zombie's own AI walks salt-dependently
let bad = 0, breaks = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const gold = []; for (const d of readdirSync(PR)) for (const f of readdirSync(join(PR, d))) { const m = f.match(new RegExp('^' + LANE + '-(\\d+)\\.json$')); if (m) { const r = JSON.parse(readFileSync(join(PR, d, f), 'utf8')); if (r.trace && r.same) { const t = JSON.parse(r.trace); gold.push({ salt: +m[1], rows: t.pos.slice(0, WIN).map((p, i) => ({ pos: p.slice(0, 3), hp: t.hurt.hp[i], ht: t.hurt.ht[i] })) }); } } }
ok(gold.length >= 2, 'need >= 2 stable salts, have ' + gold.length);
const run = (o = {}) => engineZombieTrace(0, { mob: 'zombie', up: 10, javaSeed: false, T: WIN,
  onStart: (EL) => { const M = harnessM(), IT = M.Items, z = EL.list.find((x) => x.type === 'zombie'); z.knockbackResistance = 0;
    for (const s of Object.values(SLOT)) M.Equip.setEquipped(z, IT[s], null);
    if (o.gear !== false) for (const s of Object.keys(SLOT)) M.Equip.setEquipped(z, IT[SLOT[s]], { i: IT.of('iron_' + s), n: 1 });
    if (!EL.spawn('arrow', 3.5, o.dy ?? 10.5, 0.5, { vx: o.speed ?? 2.5, vy: 0, vz: 0, crit: false })) throw new Error('no arrow'); } })
  .map((r) => ({ pos: r.pos, hp: r.health, ht: r.hurtTime })).slice(0, WIN);
const cut = (R) => R.map((r, t) => (t <= POS ? r : { ...r, pos: null }));
const diff = (G, E) => { for (let t = 0; t < WIN; t++) {
  if (t <= POS && G[t].pos.some((c, k) => Math.abs(c - E[t].pos[k]) > 1e-3)) return { tick: t, field: 'pos' };
  if (Math.abs(G[t].hp - E[t].hp) > 1e-3) return { tick: t, field: 'hp' };
  if (G[t].ht !== E[t].ht) return { tick: t, field: 'ht' }; } return null; };
if (gold.length) {
  const G = gold[0].rows, E = run();
  for (const g of gold) ok(JSON.stringify(cut(g.rows)) === JSON.stringify(cut(G)), 'salt ' + g.salt + ' differs from salt ' + gold[0].salt);
  const d = diff(G, E); ok(d === null, 'engine diverged from the real server: ' + JSON.stringify(d));
  ok(G[HIT + 2].pos[0] > G[HIT - 1].pos[0] + 0.3, 'the real server knocked the zombie away from the arrow (+x)');
  console.log(`${LANE}: salts ${gold.map((g) => g.salt)} hit tick ${G.findIndex((r) => r.ht > 0)} x@${POS} ${G[POS].pos[0]} (engine ${E[POS].pos[0]}) ${d === null ? 'per-tick match' : 'DIVERGES'}`);
  caught(diff(G, run({ gear: false })) !== null, 'dropping the armour changes the damage');
  caught(diff(G, run({ speed: 1.5 })) !== null, 'a slower arrow lands later');
  caught(diff(G, run({ dy: 20 })) !== null, 'an arrow that misses leaves no knockback');
  caught(diff(G, E.map((r, t) => (t === HIT + 3 ? { ...r, pos: [r.pos[0] + 0.01, r.pos[1], r.pos[2]] } : r)))?.field === 'pos', 'a 0.01 x shift is seen');
  caught(diff(G, E.map((r, t) => (t === HIT + 3 ? { ...r, ht: r.ht + 1 } : r)))?.field === 'ht', 'hurt timer moves');
}
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`fallkb-real: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
