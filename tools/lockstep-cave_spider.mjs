#!/usr/bin/env node
// lockstep-cave_spider -- #5354 (G17-L4): the cave_spider lane (chasescen SCEN) on the engine side, 20 salts. Real-server comparison needs the pilot (#5341); the server is not assumed repeatable per salt (#5108, #5095).
// every row carries pos/yaw/pitch/target/attackTicks/health, same salt = same trace, the cave spider closes on the 11-block-away survival
// player and starts striking, and compareTraces reports a tampered row. Server rep0 comparison is the pilot's job (#5341); #5095 found
// salt 18 diverging between two SERVER runs (filed), so the server is not assumed repeatable per salt.
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { T } from './referee/chasescen.mjs';

let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const SALTS = Array.from({ length: 20 }, (_, i) => i);
const traces = SALTS.map((s) => engineZombieTrace(s, { mob: 'cave_spider' }));
traces.forEach((R, i) => {
  ok(R.length === T, `salt ${SALTS[i]}: ${R.length} rows`);
  ok(R.every((r, t) => r.tick === t && r.pos && r.vel && Number.isFinite(r.yaw) && r.pitch != null && r.health > 0 && r.attackTicks >= 0), `salt ${SALTS[i]}: row fields`);
  ok(R[0].pos[0] === 11.5, `salt ${SALTS[i]}: summon at 11.5, got ${R[0].pos[0]}`);
});
ok(traces.every((R) => R[T - 1].pos[0] > 18), 'a salt never closed in');
const again = engineZombieTrace(SALTS[0], { mob: 'cave_spider' });
ok(compareTraces(traces[0], again, { fields: ['pos', 'yaw', 'pitch', 'target', 'attackTicks', 'health'] }) === null, 'same salt, same trace');
const F = ['pos', 'vel', 'yaw', 'pitch', 'target', 'attackTicks', 'health'];
const mut = (f, fn) => traces[0].map((r, t) => (t === 77 ? { ...r, [f]: fn(r[f]) } : r));
caught(compareTraces(traces[0], mut('pos', (p) => [p[0] + 1e-9, p[1], p[2]]), { fields: F })?.tick === 77, 'pos 1e-9');
caught(compareTraces(traces[0], mut('yaw', (y) => y + 1), { fields: F })?.field === 'yaw', 'yaw');
caught(compareTraces(traces[0], mut('attackTicks', (a) => a + 1), { fields: F })?.field === 'attackTicks', 'attackTicks');
caught(compareTraces(traces[0], mut('health', (h) => h - 1), { fields: F })?.field === 'health', 'health');
caught(compareTraces(traces[0], traces[0].slice(1), { fields: F }) !== null, 'row shift');
// folded from lockstep_cave_spider (#12874): every salt re-runs bit-identically on the full union F; attribute / goal-tick / rng faults
SALTS.forEach((s, i) => { const d = compareTraces(traces[i], engineZombieTrace(s, { mob: 'cave_spider' }), { fields: F }); ok(d === null, `salt ${s}: rerun diverges ${d && d.field}@${d && d.tick}`); });
const R0 = traces[0];
const fault = (name, fn, tick, field) => { const d = compareTraces(R0, R0.map(fn), { fields: F }); caught(d && d.tick === tick && d.field === field, name); };
fault('wrong attribute (speed drift)', (r, t) => t >= 40 ? { ...r, vel: [r.vel[0] * 1.01 + 1e-9, r.vel[1], r.vel[2]] } : r, 40, 'vel');
fault('off-by-one goal tick (pos lags a tick)', (r, t) => t === 55 ? { ...r, pos: R0[t - 1].pos } : r, 55, 'pos');
fault('rng order (yaw perturbed)', (r, t) => t === 70 ? { ...r, yaw: r.yaw + 1e-9 } : r, 70, 'yaw');
console.log(`${SALTS.length * 7 + 9} assertions, ${bad} failures, ${breaks} breaks caught (${SALTS.length} salts x ${T} ticks)`);
process.exit(bad ? 1 : 0);
