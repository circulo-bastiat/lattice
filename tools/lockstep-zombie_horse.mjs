#!/usr/bin/env node
// MERGED (#12874): lockstep_zombie_horse + lockstep-zombie_horse (same engine call, same 20 salts) -> one stage, union F, per-field tamper loop below.
// was: lockstep_zombie_horse -- #6168 (G17-L4): engine side of `pilot.mjs --seeds 20 --lanes zombie_horse` (server comparison runs in the full suite; server run owed). Faults injected: wrong attribute (pos/vel), off-by-one goal tick (row shift), RNG consumption order
// lockstep-zombie_horse -- #5304 (G17-L4): the zombie_horse lane (chasescen LOCKSTEP_ONLY, passive: RandomStroll/LookAround/Swim goal RNG) on the engine side,
// 20 salts, fields pos/yaw/pitch/headYaw/onGround. Same salt = same trace; compareTraces reports tampered rows (1e-9 drift included).
// Server rep0 comparison is the pilot's job (pilot --lanes zombie_horse); #5094 found the server not repeatable on some salts (#5108).
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { T } from './referee/chasescen.mjs';

let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const SALTS = Array.from({ length: 20 }, (_, i) => i);
const F = ['pos', 'yaw', 'pitch', 'headYaw', 'onGround', 'vel'];
const traces = SALTS.map((s) => engineZombieTrace(s, { mob: 'zombie_horse' }));
traces.forEach((R, i) => {
  ok(R.length === T, `salt ${SALTS[i]}: ${R.length} rows`);
  ok(R.every((r, t) => r.tick === t && r.pos && Number.isFinite(r.yaw) && r.pitch != null && !r.target), `salt ${SALTS[i]}: row fields / passive`);
});
ok(traces.some((R) => R.some((r) => r.pos[0] !== R[0].pos[0] || r.pos[2] !== R[0].pos[2])), 'no zombie_horse ever strolled');
const again = engineZombieTrace(SALTS[0], { mob: 'zombie_horse' });
ok(compareTraces(traces[0], again, { fields: F }) === null, 'same salt, same trace');
const mut = (f, fn) => traces[0].map((r, t) => (t === 77 ? { ...r, [f]: fn(r[f]) } : r));
let d = compareTraces(traces[0], mut('pos', (p) => [p[0] + 1e-9, p[1], p[2]]), { fields: F });
caught(d?.tick === 77, 'pos 1e-9');
caught(compareTraces(traces[0], mut('yaw', (y) => y + 1e-9), { fields: F })?.field === 'yaw', 'yaw 1e-9');
caught(compareTraces(traces[0], mut('headYaw', (y) => y + 1), { fields: F })?.field === 'headYaw', 'headYaw');
caught(compareTraces(traces[0], mut('onGround', (g) => !g), { fields: F })?.field === 'onGround', 'onGround');
caught(compareTraces(traces[0], traces[0].slice(1), { fields: F }) !== null, 'row shift');
// folded from lockstep_zombie_horse (#12874): union F, every salt reproduces itself, every field in F tampered at tick 77 and caught.
traces.forEach((R, i) => { const d = compareTraces(R, engineZombieTrace(SALTS[i], { mob: 'zombie_horse' }), { fields: F }); ok(d === null, 'salt ' + SALTS[i] + ' reproduces: ' + JSON.stringify(d && { tick: d.tick, field: d.field })); });
for (const f of F) {
  const v = traces[0][77][f];
  if (v === undefined || v === null) continue;
  const tam = typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : Array.isArray(v) ? v.map((x, i) => (i === 0 ? x + 1e-9 : x)) : String(v) + 'x';
  const r = compareTraces(traces[0], traces[0].map((q, t) => (t === 77 ? { ...q, [f]: tam } : q)), { fields: F });
  caught(r?.tick === 77 && r?.field === f, 'union-F tamper ' + f + ': got ' + JSON.stringify(r && { tick: r.tick, field: r.field }));
}
console.log(`${SALTS.length * 2 + 7} assertions, ${bad} failures, ${breaks} breaks caught (${SALTS.length} salts x ${T} ticks)`);
process.exit(bad ? 1 : 0);
