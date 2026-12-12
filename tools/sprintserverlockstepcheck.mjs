#!/usr/bin/env node
// sprintserverlockstepcheck.mjs -- #13673 (real-server half of #13567): the engine player's sprint scenarios replayed as Player Position/Command
// packets on the real 1.18.2 server (tools/referee/runsprintlock.mjs; golden tools/referee/lockstep/golden/player-sprint.json) and the server's Pos and
// cumulative hunger spend compared with the engine's, per tick. 1.18.2 has no player_input packet (movement is client-authoritative), so the server
// half is what it derives from the packets. EXACT: keyStart, food6, bow, wall. KNOWN GAPS (pinned, follow-up filed): sprintJump +0.002 spend
// at tick 20 (server charges a 2 cm sprint step the engine does not), water spend from tick 0 (server counts movement the engine does not).
// #13682 RULING (docs/decisions/13682-sprint-server-own-tick-travel.md): the two "gaps" are not engine bugs. The real server's player ALSO runs its own tick
// (LivingEntity.tickMovement -> PlayerEntity.travel -> increaseTravelMotionStats) on its stored velocity between the client's packets, which the packet bot
// cannot suppress (client-authoritative movement, no player_input in 1.18.2). That extra spend is small, never negative and only grows with time, so
// the check now pins it as a BOUNDED ARTIFACT (server - engine in [0, ART_MAX], nondecreasing) instead of a moved-tick gap.
// Anti-vacuity: tampered golden/engine rows, and a packet plan with a dropped sprint edge, must all be caught.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SPEND_TOL, SCENARIOS, engineTrace, packetPlan, compareServer, FLOOR, OX } from './referee/lockstep/sprintserver.mjs';
import { inputPackets } from './referee/lockstep/playerinput.mjs';
let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const golden = JSON.parse(readFileSync(fileURLToPath(new URL('./referee/lockstep/golden/player-sprint.json', import.meta.url)), 'utf8'));
ok(golden.version === '1.18.2' && Object.keys(SCENARIOS).every((n) => golden.cases[n] && golden.cases[n].length === SCENARIOS[n].T), 'golden covers every scenario, one row per tick');
const EXACT = ['keyStart', 'food6', 'bow', 'wall'], ART_MAX = { sprintJump: 0.004, water: 0.004 };
// server-own-tick artifact: pos must still match exactly; spend excess over the engine is in [0, max] and never shrinks
function artifact(engine, server, max) {
  let prev = 0;
  for (let t = 0; t < Math.max(engine.length, server.length); t++) {
    const a = engine[t], b = server[t];
    if (!a || !b) return { tick: t, why: 'length' };
    for (let i = 0; i < 3; i++) if (Math.abs(a.pos[i] - b.pos[i]) > 1e-6) return { tick: t, why: 'pos' };
    const d = b.spend - a.spend;
    if (d < -SPEND_TOL || d > max || d < prev - SPEND_TOL) return { tick: t, why: 'excess ' + d };
    prev = d;
  }
  return null;
}
const eng = {}; for (const n of Object.keys(SCENARIOS)) eng[n] = engineTrace(n);
for (const n of EXACT) { const d = compareServer(eng[n], golden.cases[n]); ok(!d, `${n}: engine vs real server diverge ${JSON.stringify(d)}`); }
for (const [n, m] of Object.entries(ART_MAX)) { const d = artifact(eng[n], golden.cases[n], m); ok(!d, `${n}: server-own-tick artifact out of bounds ${JSON.stringify(d)}`); ok(compareServer(eng[n], golden.cases[n]) !== null, `${n}: artifact vanished - the pin is stale`); }
ok(eng.keyStart.some((r) => r.sprint) && eng.keyStart[29].spend > 0.5 && eng.bow.every((r) => !r.sprint), 'engine scenarios really sprint (keyStart) / are blocked (bow)');
ok(eng.wall.some((r) => r.edge === 'stop_sprinting') && eng.sprintJump.some((r) => !r.onGround), 'wall stops the sprint; sprintJump leaves the ground');
// packets: one per tick; a sprint edge adds a player_command first; positions are in server coordinates
const plan = packetPlan(eng.keyStart);
ok(plan.length === 30 && plan[3][0].mode === 'start_sprinting' && plan[3][1].type === 'player_position' && plan[0].length === 1 && plan[0][0].y === FLOOR, 'packet plan shape');
ok(inputPackets(SCENARIOS.keyStart.script, 30)[3].some((p) => p.mode === 'start_sprinting'), 'playerinput.inputPackets agrees on the start edge tick');
// anti-vacuity
const tamper = (rows, f) => rows.map((r, t) => (t === 12 ? f(r) : r));
caught(compareServer(eng.keyStart, tamper(golden.cases.keyStart, (r) => ({ ...r, spend: r.spend + 0.01 })))?.field === 'spend', 'golden spend +0.01');
caught(compareServer(eng.keyStart, tamper(golden.cases.keyStart, (r) => ({ ...r, pos: [r.pos[0], r.pos[1], r.pos[2] + 1e-3] })))?.field === 'pos', 'golden pos 1 mm');
caught(compareServer(tamper(eng.wall, (r) => ({ ...r, spend: r.spend - 0.01 })), golden.cases.wall)?.tick === 12, 'engine spend -0.01');
caught(compareServer(eng.food6.slice(0, 39), golden.cases.food6)?.field === 'length', 'missing row');
caught(compareServer(engineTrace('keyStart', { tamper: (rows) => rows.map((r) => (r.tick >= 3 ? { ...r, spend: r.spend * 1.01 } : r)) }), golden.cases.keyStart) !== null, 'engine sprint cost 1% off');
const grow = (rows, f) => rows.map((r, t) => ({ ...r, spend: f(r, t) }));
caught(artifact(eng.sprintJump, grow(golden.cases.sprintJump, (r) => r.spend + 0.05), ART_MAX.sprintJump) !== null, 'artifact grows beyond bound');
caught(artifact(eng.water, grow(golden.cases.water, (r, t) => r.spend - (t > 20 ? 0.01 : 0)), ART_MAX.water) !== null, 'server spends LESS than the engine');
caught(artifact(eng.sprintJump, golden.cases.sprintJump.map((r, t) => (t === 30 ? { ...r, pos: [r.pos[0], r.pos[1] + 0.01, r.pos[2]] } : r)), 1) !== null, 'artifact with a position drift');
caught(packetPlan(eng.keyStart.map((r) => ({ ...r, edge: null }))).every((p) => p.length === 1) && plan[3].length === 2, 'dropping the sprint edge changes the plan');
caught(packetPlan(eng.keyStart)[5][0].x === 0.5 + OX, 'server x offset applied');
console.log(`26 assertions, ${bad} failures, ${breaks} breaks caught (${EXACT.length} exact scenarios, ${Object.keys(ART_MAX).length} bounded server-own-tick artifacts)`);
process.exit(bad ? 1 : 0);
