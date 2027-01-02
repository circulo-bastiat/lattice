#!/usr/bin/env node
// sneakserverlockstepcheck.mjs -- #13572 (real-server half of the sneak/swim lockstep, part of #10620): the engine player's sneak and swim scenarios
// (sneakWalk, sneakLedge = clipAtLedge, sneakWater, swimSurface) replayed as Player Position/Command packets on the real 1.18.2 server
// (tools/referee/runsneaklock.mjs; golden tools/referee/lockstep/golden/player-sneak.json). The server's Pos matches the engine EXACTLY (1e-6) every
// tick, and its hunger spend equals the engine's plus a BOUNDED, non-shrinking server-own-tick artifact (same ruling as #13682: the real server also
// runs its own tick on its stored velocity between packets). Anti-vacuity: tampered rows, a non-sneaking control that falls off the ledge, a dropped sneak edge.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SCENARIOS, engineTrace, packetPlan, compareServer, SPEND_TOL, FLOOR, OX } from './referee/lockstep/sneakserver.mjs';
let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const golden = JSON.parse(readFileSync(fileURLToPath(new URL('./referee/lockstep/golden/player-sneak.json', import.meta.url)), 'utf8'));
ok(golden.version === '1.18.2' && Object.keys(SCENARIOS).every((n) => golden.cases[n] && golden.cases[n].length === SCENARIOS[n].T), 'golden covers every scenario, one row per tick');
const ART_MAX = 0.06;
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
for (const n of Object.keys(SCENARIOS)) { const d = artifact(eng[n], golden.cases[n], ART_MAX); ok(!d, `${n}: engine vs real server diverge ${JSON.stringify(d)}`); }
// scenario sanity: the engine really sneaks, clips at the ledge (centre stops >= 0.3 past the edge z=-1.0, never falls), and swims up
ok(eng.sneakWalk.some((r) => r.sneak) && eng.sneakWalk[39].pos[2] > -2.5 && eng.sneakWalk[39].pos[2] < -1.0, `sneak speed: ${eng.sneakWalk[39].pos[2]}`);
ok(eng.sneakLedge.every((r) => r.pos[1] === 0) && eng.sneakLedge[59].pos[2] >= -1.3 - 1e-9 && eng.sneakLedge[59].pos[2] < -1.2, `ledge clip: z ${eng.sneakLedge[59].pos[2]}`);
ok(golden.cases.sneakLedge[59].pos[1] === 0 && golden.cases.sneakLedge[59].pos[2] === eng.sneakLedge[59].pos[2], 'server holds the same ledge position');
ok(eng.swimSurface[49].pos[1] > 3 && eng.swimSurface[20].pos[1] < 1, 'swimSurface: swims, then surfaces');
// control: same walk without sneaking falls off the ledge
const ctl = (() => { const sc = SCENARIOS.sneakLedge, keep = sc.script; sc.script = [{ tick: 2, op: 'input', fwd: 1 }]; try { return engineTrace('sneakLedge'); } finally { sc.script = keep; } })();
caught(ctl[59].pos[1] < -1, `control without sneak falls off (y ${ctl[59].pos[1]})`);
caught(artifact(ctl, golden.cases.sneakLedge, ART_MAX) !== null, 'non-sneaking control differs from the server');
const plan = packetPlan(eng.sneakWalk);
ok(plan[2][0].mode === 'press_shift_key' && plan[2][1].type === 'player_position' && plan[0].length === 1, 'packet plan: sneak edge first');
caught(packetPlan(eng.sneakWalk.map((r) => ({ ...r, edge: null }))).every((p) => p.length === 1), 'dropping the sneak edge changes the plan');
caught(plan[5][0].x === 0.5 + OX && plan[0][0].y === FLOOR, 'server offsets applied');
const tamper = (rows, f, at = 20) => rows.map((r, t) => (t === at ? f(r) : r));
for (const n of Object.keys(SCENARIOS)) caught(artifact(eng[n], tamper(golden.cases[n], (r) => ({ ...r, pos: [r.pos[0], r.pos[1], r.pos[2] + 1e-3] })), ART_MAX)?.why === 'pos', `${n}: golden pos 1 mm`);
caught(artifact(eng.sneakWalk, golden.cases.sneakWalk.map((r) => ({ ...r, spend: r.spend + 0.2 })), ART_MAX) !== null, 'golden spend +0.2');
caught(artifact(eng.sneakWater, golden.cases.sneakWater.map((r, t) => ({ ...r, spend: r.spend - (t > 20 ? 0.05 : 0) })), ART_MAX) !== null, 'server spends LESS than the engine');
caught(artifact(eng.sneakWalk.slice(1), golden.cases.sneakWalk, ART_MAX) !== null, 'row shift');
caught(compareServer(engineTrace('sneakWalk', { tamper: (rows) => rows.map((r) => ({ ...r, pos: [r.pos[0] + 1e-3, r.pos[1], r.pos[2]] })) }), golden.cases.sneakWalk)?.field === 'pos', 'engine pos 1 mm');
console.log(`${bad ? 'FAILED ' : ''}${Object.keys(SCENARIOS).length * 2 + 8} assertions, ${bad} failures, ${breaks} breaks caught (4 scenarios: Pos exact, spend = engine + bounded server-own-tick artifact)`);
process.exit(bad ? 1 : 0);
