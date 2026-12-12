#!/usr/bin/env node
// lockstep-parrot -- #5440 (G17-L4): parrot chase lane (chasescen LOCKSTEP_ONLY) engine trace, 20 salts (0..19), row fields, summon at 11.5, deterministic per salt, tampered pos 1e-9/yaw/attack/health/shift caught. Server rep0 comparison is the pilot job; server traces are not assumed repeatable per salt (#5108), the distribution test is the fallback.
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { T } from './referee/chasescen.mjs';
let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const SALTS = Array.from({ length: 20 }, (_, i) => i);
const F = ['pos', 'vel', 'yaw', 'pitch', 'target', 'attackTicks', 'health'];
const run = (s) => engineZombieTrace(s, { mob: 'parrot' });
run(0);   // cold start run is discarded (first run in a process differs)
const traces = SALTS.map(run);
traces.forEach((R, i) => {
  ok(R.length === T, `salt ${SALTS[i]}: ${R.length} rows`);
  ok(R.every((r, t) => r.tick === t && r.pos && Number.isFinite(r.yaw) && r.pitch != null && r.health > 0 && r.attackTicks >= 0), `salt ${SALTS[i]}: row fields`);
  ok(R[0].pos[0] === 11.5, `salt ${SALTS[i]}: summon at 11.5, got ${R[0].pos[0]}`);
  const d = compareTraces(R, run(i), { fields: F });
  if (d) { bad++; console.log(`DIVERGENCE salt ${i} tick ${d.tick} field ${d.field}`); }
});
ok(traces.some((R) => R[T - 1].pos[0] > 11.5), 'parrot never moves');
ok(compareTraces(traces[0], run(0), { fields: F }) === null, 'same salt, same trace');
const mut = (f, fn, at = 77) => traces[0].map((r, t) => (t === at ? { ...r, [f]: fn(r[f]) } : r));
const atk = (m, tick, field, name) => { const r = compareTraces(traces[0], m, { fields: F }); caught(r?.tick === tick && r?.field === field, `${name}: got ${JSON.stringify(r && { tick: r.tick, field: r.field })}`); };
caught(compareTraces(traces[0], mut('pos', (p) => [p[0] + 1e-9, p[1], p[2]]), { fields: F })?.tick === 77, 'pos 1e-9');
caught(compareTraces(traces[0], mut('yaw', (y) => y + 1), { fields: F })?.field === 'yaw', 'yaw');
caught(compareTraces(traces[0], mut('attackTicks', (a) => a + 1), { fields: F })?.field === 'attackTicks', 'attackTicks');
caught(compareTraces(traces[0], mut('health', (h) => h - 1), { fields: F })?.field === 'health', 'health');
atk(mut('vel', (v) => [v[0] + 1e-9, v[1], v[2]], 60), 60, 'vel', 'wrong attribute (vel)');
atk(mut('pos', (p) => [p[0], p[1], p[2] - 1e-9], 5), 5, 'pos', 'drift 1e-9 early');
atk(mut('pitch', (y) => y + 1e-6, 55), 55, 'pitch', 'RNG order (pitch)');
caught(compareTraces(traces[0], traces[0].slice(1), { fields: F }) !== null, 'row shift');
console.log(`${SALTS.length * 7 + 6} assertions, ${bad} failures, ${breaks} breaks caught (${SALTS.length} salts x ${T} ticks)`);
process.exit(bad ? 1 : 0);
