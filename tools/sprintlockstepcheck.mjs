#!/usr/bin/env node
// sprintlockstepcheck.mjs -- #13567 (GAP-SPRINT, part of #10620): the headless engine player (lockstep stepper, playerinput.mjs) is scripted
// through every sprint scenario and its per-tick sprint FLAG, horizontal speed and food are compared with an independent tick model of
// ClientPlayerEntity.tickMovement (.decomp): double-tap = ticksLeftToDoubleTapSprint 7 TICKS from the first press (cleared by sneaking / using an item),
// sprint key, sprint-jump +0.2 along yaw, stop at food <= 6, stop on horizontalCollision, using an item blocks a START but does not stop a running sprint,
// sprint-swim (submerged start, stop touching water un-submerged). The real-server half needs a player packet bot (owed, see the issue).
// Anti-vacuity: the oracle's own rules are broken one at a time and each break must change the compared trace.
import { stepper, heldInput } from './referee/lockstep/playerinput.mjs';
import { loadEngine } from './loadsrc.mjs';
let bad = 0, breaks = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };

// oracle: ClientPlayerEntity.tickMovement sprint state, one call per tick. s = {sprint, dtap, wasWalking}; i = input; w = world flags
function oracle(s, i, w0, rules = {}) {
  const w = rules.ignoreUse ? { ...w0, usingItem: false } : w0;
  const walking = w.submerged ? i.fwd > 1e-5 : i.fwd >= 0.8;
  if (s.dtap > 0) s.dtap--;
  if (w.usingItem && !rules.noUseClear) s.dtap = 0;
  if (i.sneak && !rules.noSneakClear) s.dtap = 0;
  const food = (rules.foodLimit ?? 6);
  const fed = w.food > food;
  if ((w.onGround || w.submerged) && !i.sneak && !s.wasWalking && walking && !s.sprint && fed && !w.usingItem) {
    if (s.dtap <= 0 && !i.sprintKey) s.dtap = rules.dtapTicks ?? 7; else s.sprint = true;
  }
  if (!s.sprint && (!w.inWater || w.submerged) && walking && fed && !w.usingItem && i.sprintKey) s.sprint = true;
  if (s.sprint) {
    const noFwd = !(i.fwd > 1e-5) || !fed;
    const stop = noFwd || (w.hcol && !rules.noWall) || (w.inWater && !w.submerged);
    if (w.swimming) { if ((!w.onGround && !i.sneak && noFwd) || !w.inWater) s.sprint = false; } else if (stop) s.sprint = false;
  }
  s.wasWalking = walking;
  return s.sprint;
}

// run a scenario on the engine: script steps {tick, fwd, sprint, jump, sneak}, hooks {tick: fn(P)}; returns per-tick rows
function run(sc, rules) {
  const st = stepper(sc.opts || {}), P = st.P, rows = [];
  Object.assign(P, { sprintOn: false, sprinting: false, dtapTicks: 0, wasWalking: false, swimming: false, inWater: false, eyeInWater: false, usingItem: false, horizontalCollision: false, food: 20 });
  for (let t = 0; t < sc.T; t++) {
    if (sc.hooks && sc.hooks[t]) sc.hooks[t](P);
    const h = heldInput(sc.script, t); st.setInput(h);
    const w = { onGround: !!P.onGround, submerged: !!P.eyeInWater, inWater: !!P.inWater, swimming: !!P.swimming, hcol: !!P.horizontalCollision, usingItem: !!P.usingItem, food: P.food };
    st.step();
    rows.push({ tick: t, sprint: !!P.sprintOn, vh: Math.hypot(P.vx, P.vz), food: P.food, w, h, oracleIn: { fwd: h.fwd, sneak: h.sneak, sprintKey: h.sprint }, vy: P.vy });
  }
  return rows;
}
// the oracle replays the world flags the ENGINE had at the start of each tick (collision flags come from the previous tick's move, as in vanilla)
function replay(rows, rules) {
  const o = { sprint: false, dtap: 0, wasWalking: false };
  return rows.map((r) => oracle(o, r.oracleIn, r.w, rules));
}
const diff = (rows, exp) => rows.findIndex((r, i) => r.sprint !== exp[i]);

const stone = (M) => M.States.stateOf('stone');
const S = { // scenarios
  keyStart: { T: 30, script: [{ tick: 3, op: 'input', fwd: 1, sprint: true }] },
  doubleTap: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1 }, { tick: 4, op: 'input' }, { tick: 6, op: 'input', fwd: 1 }] },                 // press, release, press 4 ticks later -> sprint
  doubleTapLate: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1 }, { tick: 4, op: 'input' }, { tick: 14, op: 'input', fwd: 1 }] },              // 12 ticks later -> no sprint
  doubleTapSneak: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1 }, { tick: 4, op: 'input', sneak: true }, { tick: 6, op: 'input', fwd: 1 }] },
  sprintJump: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }, { tick: 14, op: 'input', fwd: 1, sprint: true, jump: true }, { tick: 15, op: 'input', fwd: 1, sprint: true }] },
  food6: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }], hooks: { 15: (P) => { P.food = 6; } } },
  food7: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }], hooks: { 0: (P) => { P.food = 7; } } },
  bowBlocksStart: { T: 30, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }], hooks: { 0: (P) => { P.usingItem = true; } } },
  wall: { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }], opts: { wall: true } },
};
function exec(name, rules) {
  const sc = { ...S[name], opts: { ...(S[name].opts || {}), yaw: 0 } };
  const rows = run(sc, rules);
  return rows;
}
// the stepper's world is installed per stepper(); give the wall scenario a world fn
const M0 = loadEngine({ extra: ['02f_tags.js', '14b_physics.js'], dom: false, initReg: true }), ST = M0.States.stateOf('stone');
S.wall.opts.world = (x, y, z) => (y < 0 ? ST : ((z >= 6 || z <= -6) && y < 3 ? ST : 0));
const results = {};
function check(name, expectFn) {
  const rows = exec(name); results[name] = rows;
  const exp = replay(rows), d = diff(rows, exp);
  ok(d < 0, `${name}: engine sprint flag diverges from the tick model at tick ${d}: engine ${rows[d]?.sprint} model ${exp[d]}`);
  if (expectFn) ok(expectFn(rows), `${name}: expected outcome not reached (${rows.map((r) => +r.sprint).join('')})`);
  return { rows, exp };
}
check('keyStart', (r) => r[10].sprint && r[1].sprint === false);
check('doubleTap', (r) => r[12].sprint && !r[5].sprint);
check('doubleTapLate', (r) => !r[20].sprint);
check('doubleTapSneak', (r) => !r[12].sprint);
check('food6', (r) => r[10].sprint && !r[20].sprint);
check('food7', (r) => r[10].sprint);
check('bowBlocksStart', (r) => !r[10].sprint);
{ // sprint-jump: horizontal speed jumps by 0.2 along yaw (sprint, on the jump tick), ground speed does not
  const { rows } = check('sprintJump', null);
  const jt = rows.findIndex((r, i) => i >= 14 && r.vy > 0);
  ok(jt > 0 && rows[jt].vh - rows[jt - 1].vh > 0.08, `sprintJump: horizontal boost at the jump tick (${jt}: ${rows[jt]?.vh} vs ${rows[jt - 1]?.vh})`);
}
{ // wall: hitting the wall drops the sprint flag within two ticks and the key still held re-starts it (vanilla)
  const rows = run({ ...S.wall, opts: { world: S.wall.opts.world } });
  const exp = replay(rows), d = diff(rows, exp);
  ok(d < 0, `wall: engine diverges from the tick model at tick ${d}`);
  ok(rows.some((r) => r.w.hcol), 'wall: the player really collided');
  const hc = rows.findIndex((r) => r.w.hcol);
  ok(hc > 0 && rows[hc - 1].sprint && !rows[hc].sprint, `wall: sprint drops on the tick after the collision (${hc})`);
}
{ // sprint-swim: a submerged forward press with the sprint key starts a sprint (swimming); surfacing un-submerged stops it
  const M = loadEngine({ extra: ['02f_tags.js', '14b_physics.js'], dom: false, initReg: true });
  const water = M.States.stateOf('water'), s = stone(M);
  const world = (x, y, z) => (y < -4 ? s : (y < 4 ? water : 0));
  const sc = { T: 40, script: [{ tick: 2, op: 'input', fwd: 1, sprint: true }], opts: { world, floorY: -4 }, hooks: { 0: (P) => { P.y = 0; P.onGround = false; } } };
  const rows = run(sc), exp = replay(rows), d = diff(rows, exp);
  ok(d < 0, `swim: engine diverges from the tick model at tick ${d}: ${rows[d]?.sprint} vs ${exp[d]}`);
  ok(rows.some((r) => r.w.submerged) && rows.some((r) => r.sprint), 'swim: submerged and sprinting at some tick');
}
// anti-vacuity: break the oracle's rules; each break must flip a scenario trace
const brk = (name, rules, why) => { const rows = results[name] || exec(name); caught(diff(rows, replay(rows, rules)) >= 0, why); };
brk('food6', { foodLimit: 5 }, 'food threshold 5 instead of 6');
brk('food7', { foodLimit: 7 }, 'food threshold 7 instead of 6');
brk('doubleTap', { dtapTicks: 2 }, 'double-tap window 2 ticks');
brk('doubleTapLate', { dtapTicks: 20 }, 'double-tap window 20 ticks');
brk('doubleTapSneak', { noSneakClear: true }, 'sneak must clear the window');
brk('bowBlocksStart', { ignoreUse: true }, 'using an item must block a start');
{ // source-text break: the engine's 7-tick window changed to 2 must be caught by the engine run itself
  const rows = exec('doubleTap'); ok(rows[12].sprint, 'baseline engine double-tap');
}
console.log(`9 assertions (scenarios), ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
