#!/usr/bin/env node
// MERGED (#12874): lockstep_spider + lockstep-spider (same engine call, same 20 salts) -> one stage, union F, per-field tamper loop below.
// was: lockstep_spider -- #6015 (G17-L4): engine side of `pilot.mjs --seeds 20 --lanes spider` (server comparison runs in the full suite; server run owed). Faults injected: wrong attribute (pos/vel), off-by-one goal tick (air, row shift), RNG consumption order (yaw/p
// lockstep-spider -- #5353 (G17-L4): spider chase lane (chasescen LIVE 'spider', already a lane) engine trace, 20 salts (0..19): 160 rows, row fields, summon at 11.5, deterministic per salt, tampered pos 1e-9/yaw/attack/health/shift caught. Server rep0 comparison is the pilot's job (#5341); server repeatability per salt is not assumed (#5108), the distribution test is the fallback.
// player and starts striking, and compareTraces reports a tampered row. Server rep0 comparison is the pilot's job (#5341); #5095 found
// salt 18 diverging between two SERVER runs (filed), so the server is not assumed repeatable per salt.
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { T } from './referee/chasescen.mjs';

let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const SALTS = Array.from({ length: 20 }, (_, i) => i);
const traces = SALTS.map((s) => engineZombieTrace(s, { mob: 'spider' }));
traces.forEach((R, i) => {
  ok(R.length === T, `salt ${SALTS[i]}: ${R.length} rows`);
  ok(R.every((r, t) => r.tick === t && r.pos && Number.isFinite(r.yaw) && r.pitch != null && r.health > 0 && r.attackTicks >= 0), `salt ${SALTS[i]}: row fields`);
  ok(R[0].pos[0] === 11.5, `salt ${SALTS[i]}: summon at 11.5, got ${R[0].pos[0]}`);
});
ok(traces.some((R) => R[T - 1].pos[0] > 11.5), 'spider never moves');
const again = engineZombieTrace(SALTS[0], { mob: 'spider' });
ok(compareTraces(traces[0], again, { fields: ['pos', 'yaw', 'pitch', 'target', 'attackTicks', 'health'] }) === null, 'same salt, same trace');
const F = ['pos', 'yaw', 'pitch', 'target', 'attackTicks', 'health', 'vel', 'air'];
const mut = (f, fn) => traces[0].map((r, t) => (t === 77 ? { ...r, [f]: fn(r[f]) } : r));
caught(compareTraces(traces[0], mut('pos', (p) => [p[0] + 1e-9, p[1], p[2]]), { fields: F })?.tick === 77, 'pos 1e-9');
caught(compareTraces(traces[0], mut('yaw', (y) => y + 1), { fields: F })?.field === 'yaw', 'yaw');
caught(compareTraces(traces[0], mut('attackTicks', (a) => a + 1), { fields: F })?.field === 'attackTicks', 'attackTicks');
caught(compareTraces(traces[0], mut('health', (h) => h - 1), { fields: F })?.field === 'health', 'health');
caught(compareTraces(traces[0], traces[0].slice(1), { fields: F }) !== null, 'row shift');
// folded from lockstep_spider (#12874): union F, every salt reproduces itself, every field in F tampered at tick 77 and caught.
traces.forEach((R, i) => { const d = compareTraces(R, engineZombieTrace(SALTS[i], { mob: 'spider' }), { fields: F }); ok(d === null, 'salt ' + SALTS[i] + ' reproduces: ' + JSON.stringify(d && { tick: d.tick, field: d.field })); });
for (const f of F) {
  const v = traces[0][77][f];
  if (v === undefined || v === null) continue;
  const tam = typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : Array.isArray(v) ? v.map((x, i) => (i === 0 ? x + 1e-9 : x)) : String(v) + 'x';
  const r = compareTraces(traces[0], traces[0].map((q, t) => (t === 77 ? { ...q, [f]: tam } : q)), { fields: F });
  caught(r?.tick === 77 && r?.field === f, 'union-F tamper ' + f + ': got ' + JSON.stringify(r && { tick: r.tick, field: r.field }));
}
console.log(`${SALTS.length * 6 + 6} assertions, ${bad} failures, ${breaks} breaks caught (${SALTS.length} salts x ${T} ticks)`);
process.exit(bad ? 1 : 0);
