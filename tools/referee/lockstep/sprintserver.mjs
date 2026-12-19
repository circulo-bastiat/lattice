// lockstep/sprintserver.mjs -- #13673 (G17, part of #13567): the REAL-SERVER half of the sprint lockstep.
// 1.18.2 (protocol 758) has no player_input packet: player movement is CLIENT-authoritative, so the real server's contribution is what it
// derives from the packets (ServerPlayNetworkHandler.onPlayerMove / onClientCommand): Pos (after collision), jump() on a dy>0 off-ground
// packet (0.05, sprint 0.2), increaseTravelMotionStats (0.1/0.01 per block in cm steps, sprinting / swimming) and the food/saturation/
// exhaustion that follows. So the bot replays the ENGINE player's per-tick (pos, onGround, sprint flag) as Player Position + Player Command
// packets, and the server's cumulative hunger SPEND and Pos per tick are compared with the engine's own. Scenarios mirror
// sprintlockstepcheck.mjs (keyStart, sprintJump, wall, food6, bow, water). One row = the state after tick t's packets were processed.
import { stepper, heldInput } from './playerinput.mjs';
import { compareTraces } from './trace.mjs';
import { loadEngine } from '../../loadsrc.mjs';

export const FLOOR = -60, OX = 10, OZ = 0;   // engine (x, 0, z) -> server (x + OX, FLOOR, z + OZ)
export const SPEND_TOL = 2e-4;                // the server's exhaustion is a float
export const SCENARIOS = {
  keyStart: { T: 30, script: [{ tick: 3, op: 'input', fwd: 1, sprint: true }] },
  sprintJump: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }, { tick: 14, op: 'input', fwd: 1, sprint: true, jump: true }, { tick: 15, op: 'input', fwd: 1, sprint: true }] },
  food6: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }], food: { 15: 6 } },   // engine-only food hook: the server keeps sprinting (its start/stop is the client's rule)
  bow: { T: 30, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }], using: true },
  wall: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }], wall: true },
  water: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }], water: true },
};
// server lane commands for a scenario, in ENGINE block coordinates (the runner adds the offsets): fills over x -6..6
export function laneFills(sc) {
  const f = [['air', -6, -6, -6, 6, 8, 8], ['stone', -6, sc.water ? -5 : -1, -8, 6, sc.water ? -5 : -1, 8]];
  if (sc.wall) f.push(['stone', -6, 0, 6, 6, 2, 8], ['stone', -6, 0, -8, 6, 2, -6]);
  if (sc.water) f.push(['water', -6, -4, -8, 6, 3, 8]);
  return f;
}
export function engineTrace(name, rules = {}) {
  const sc = SCENARIOS[name];
  let M0 = null;
  const opts = { yaw: 0 };
  if (sc.wall || sc.water) {
    M0 = loadEngine({ extra: ['02f_tags.js', '14b_physics.js'], dom: false, initReg: true });
    const stone = M0.States.stateOf('stone'), water = M0.States.stateOf('water');
    if (sc.wall) opts.world = (x, y, z) => (y < 0 ? stone : ((z >= 6 || z <= -6) && y < 3 ? stone : 0));
    if (sc.water) { opts.world = (x, y, z) => (y < -4 ? stone : (y < 4 ? water : 0)); opts.floorY = -4; }
  }
  const st = stepper(opts), P = st.P, rows = [];
  Object.assign(P, { sprintOn: false, sprinting: false, dtapTicks: 0, wasWalking: false, swimming: false, inWater: false, eyeInWater: false, usingItem: !!sc.using, horizontalCollision: false, food: 20 });
  if (sc.water) Object.assign(P, { y: 0, onGround: false });
  const total = () => 4 * (P.saturation + P.food) * -1 + P.exhaustion;   // spend = -(4*(sat+food)) + exhaustion, relative below
  let spend = 0, prevSprint = false;
  for (let t = 0; t < sc.T; t++) {
    if (sc.food && sc.food[t] !== undefined) P.food = sc.food[t];
    st.setInput(heldInput(sc.script, t));
    const before = total(); st.step(); spend += total() - before;
    const sprint = !!P.sprintOn;
    rows.push({ tick: t, pos: [P.x, P.y, P.z], onGround: !!P.onGround, sprint, edge: sprint !== prevSprint ? (sprint ? 'start_sprinting' : 'stop_sprinting') : null, spend: Math.round(spend * 1e6) / 1e6 });
    prevSprint = sprint;
  }
  return rules.tamper ? rules.tamper(rows) : rows;
}
// per-tick server packets: [{ type:'player_command', mode }] on a sprint edge, then the Player Position (server coordinates)
export function packetPlan(rows) {
  return rows.map((r) => {
    const p = []; if (r.edge) p.push({ type: 'player_command', mode: r.edge });
    p.push({ type: 'player_position', x: r.pos[0] + OX, y: r.pos[1] + FLOOR, z: r.pos[2] + OZ, onGround: r.onGround });
    return p;
  });
}
// the comparable shape of one side's rows: cumulative spend and (engine coords) position
export const asRows = (rows) => rows.map((r) => ({ tick: r.tick, pos: r.pos, spend: r.spend }));
// first divergence between the engine rows and the server rows (same shape); spend within SPEND_TOL, pos within 1e-6
export function compareServer(engine, server) {
  const near = (a, b, e) => Math.abs(a - b) <= e;
  const n = Math.max(engine.length, server.length);
  for (let t = 0; t < n; t++) {
    const a = engine[t], b = server[t];
    if (!a || !b) return { tick: t, field: 'length', a: engine.length, b: server.length };
    if (!near(a.spend, b.spend, SPEND_TOL)) return { tick: t, field: 'spend', a: a.spend, b: b.spend };
    for (let i = 0; i < 3; i++) if (!near(a.pos[i], b.pos[i], 1e-6)) return { tick: t, field: 'pos', a: a.pos, b: b.pos };
  }
  return null;
}
export { compareTraces };
