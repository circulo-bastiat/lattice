// lockstep/sneakserver.mjs -- #13572 (G17, part of #10620): the REAL-SERVER half of the sneak / swim lockstep, same method as sprintserver.mjs
// (1.18.2 has no player_input packet: the engine player's per-tick (pos, onGround, sneak/sprint flag) is replayed as Player Position + Player Command
// packets and the server's Pos and cumulative hunger spend are compared). Scenarios: sneakWalk (sneak speed on the floor), sneakLedge (sneak to the
// end of a block: clipAtLedge holds the player at the edge), sneakWater (sneak in water), swimSurface (sprint-swim, then hold jump to surface).
import { stepper, heldInput } from './playerinput.mjs';
import { loadEngine } from '../../loadsrc.mjs';
export { FLOOR, OX, OZ, SPEND_TOL } from './sprintserver.mjs';
export { compareServer } from './sprintserver.mjs';
export const SCENARIOS = {
  sneakWalk: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sneak: true }] },
  sneakLedge: { T: 60, script: [{ tick: 2, op: 'input', fwd: 1, sneak: true }], ledge: true },   // floor ends at z=-1.0: the sneaking player stops at the edge (no fall-off)
  sneakWater: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sneak: true }], water: true },
  swimSurface: { T: 50, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }, { tick: 25, op: 'input', fwd: 1, sprint: true, jump: true }], water: true },
};
export function laneFills(sc) {
  const f = [['air', -6, -6, -6, 6, 8, 8], ['stone', -6, sc.water ? -5 : -1, sc.ledge ? -1 : -8, 6, sc.water ? -5 : -1, sc.ledge ? 8 : 8]];
  if (sc.water) f.push(['water', -6, -4, -8, 6, 3, 8]);
  return f;
}
export function engineTrace(name, rules = {}) {
  const sc = SCENARIOS[name], opts = { yaw: 0 };
  const M0 = loadEngine({ extra: ['02f_tags.js', '14b_physics.js'], dom: false, initReg: true });
  const stone = M0.States.stateOf('stone'), water = M0.States.stateOf('water');
  if (sc.ledge) opts.world = (x, y, z) => (y < 0 && z >= -1 ? stone : 0);
  if (sc.water) { opts.world = (x, y, z) => (y < -4 ? stone : (y < 4 ? water : 0)); opts.floorY = -4; }
  const st = stepper(opts), P = st.P, rows = [];
  Object.assign(P, { sprintOn: false, sprinting: false, dtapTicks: 0, wasWalking: false, swimming: false, inWater: false, eyeInWater: false, usingItem: false, horizontalCollision: false, food: 20 });
  if (sc.water) Object.assign(P, { y: 0, onGround: false });
  const total = () => 4 * (P.saturation + P.food) * -1 + P.exhaustion;
  let spend = 0, prevSprint = false, prevSneak = false;
  for (let t = 0; t < sc.T; t++) {
    st.setInput(heldInput(sc.script, t));
    const before = total(); st.step(); spend += total() - before;
    const sprint = !!P.sprintOn, sneak = !!P.crouching;
    const edge = sneak !== prevSneak ? (sneak ? 'press_shift_key' : 'release_shift_key') : sprint !== prevSprint ? (sprint ? 'start_sprinting' : 'stop_sprinting') : null;
    rows.push({ tick: t, pos: [P.x, P.y, P.z], onGround: !!P.onGround, sprint, sneak, edge, spend: Math.round(spend * 1e6) / 1e6 });
    prevSprint = sprint; prevSneak = sneak;
  }
  return rules.tamper ? rules.tamper(rows) : rows;
}
export function packetPlan(rows) {
  return rows.map((r) => {
    const p = []; if (r.edge) p.push({ type: 'player_command', mode: r.edge });
    p.push({ type: 'player_position', x: r.pos[0] + 10, y: r.pos[1] - 60, z: r.pos[2], onGround: r.onGround });
    return p;
  });
}
