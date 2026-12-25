#!/usr/bin/env node
// lockstep-villager -- #5332: engine-side villager chase lane (chasescen LOCKSTEP_ONLY villager) x 20 salts + compareTraces anti-vacuity. SERVER comparison (rep0, salt 0): real villager first moves at tick 7, engine at tick 1 (bug filed); server reps are NOT repeatable per salt (#5108) so the distribution test is the fallback.
// SlimeEntity has no melee goal (FaceTowardTarget/SlimeMoveControl hops; damage is contact-based), so attackTicks is constant 0.
// every row carries pos/yaw/pitch/target/attackTicks/health, same salt = same trace, the villager closes on the 11-block-away survival
// player and starts striking, and compareTraces reports a tampered row. Server rep0 comparison is the pilot's job (#5341); #5095 found
// salt 18 diverging between two SERVER runs (filed), so the server is not assumed repeatable per salt.
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { T } from './referee/chasescen.mjs';

let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const SALTS = Array.from({ length: 20 }, (_, i) => i);
const traces = SALTS.map((s) => engineZombieTrace(s, { mob: "villager" }));
traces.forEach((R, i) => {
  ok(R.length === T, `salt ${SALTS[i]}: ${R.length} rows`);
  ok(R.every((r, t) => r.tick === t && r.pos && Number.isFinite(r.yaw) && r.pitch != null && r.health > 0 && r.attackTicks >= 0), `salt ${SALTS[i]}: row fields`);
  ok(R[0].pos[0] === 11.5, `salt ${SALTS[i]}: summon at 11.5, got ${R[0].pos[0]}`);
});
const again = engineZombieTrace(SALTS[0], { mob: "villager" });
ok(compareTraces(traces[0], again, { fields: ['pos', 'yaw', 'pitch', 'target', 'attackTicks', 'health'] }) === null, 'same salt, same trace');
ok(traces.some((R) => R[T - 1].pos[0] > 11.5), 'no salt ever moves the villager');
// faults folded in from the deleted lockstep_villager (-20) stage (#12874): each reported at the injected tick and field.
const F = ['pos', 'yaw', 'pitch', 'rng', 'target', 'attackTicks', 'health'];
const mut = (f, fn, at = 77) => traces[0].map((r, t) => (t === at ? { ...r, [f]: fn(r[f]) } : r));
const at = (m, tick, field, name) => { const r = compareTraces(traces[0], m, { fields: F }); caught(r?.tick === tick && r?.field === field, `${name}: got ${JSON.stringify(r && { tick: r.tick, field: r.field })}`); };
at(mut('health', (h) => h - 1), 77, 'health', 'wrong attribute (health)');
at(mut('pos', (p) => [p[0] + 1e-9, p[1], p[2]], 40), 40, 'pos', 'pos 1e-9');
at(mut('attackTicks', (a) => a + 1, 90), 90, 'attackTicks', 'goal tick off by one');
at(mut('yaw', (y) => y + 1e-6, 12), 12, 'yaw', 'RNG order (yaw)');
at(mut('rng', (v) => String(BigInt(v) + 1n), 55), 55, 'rng', 'RNG order (rng state)');
caught(compareTraces(traces[0], traces[0].slice(1), { fields: F }) !== null, 'row shift');
console.log(`${SALTS.length * 2 + 7} assertions, ${bad} failures, ${breaks} breaks caught (${SALTS.length} salts x ${T} ticks)`);
process.exit(bad ? 1 : 0);
