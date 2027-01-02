#!/usr/bin/env node
// deadinput14608check.mjs — #14608: a dead player cannot walk, look, use, attack or press game keys (DeathScreen). Runs the real source
// of P.tick's input block, P.act, Input.applyLook and Main.action's gate with stubs; then breaks each gate.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const R = (f) => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8');
const S = { p: R('src/14_player.js'), i: R('src/13_input.js'), m: R('src/17_main.js') };
const grab = (s, re) => { const x = re.exec(s); if (!x) throw new Error('missing ' + re); return x[0]; };
function trial(s, dead) {
  const o = {};
  // movement commands and the screen closing
  const block = grab(s.p, /var Hd = NS\.Hud;[\s\S]*?cmd\.sprint = I\.sprintOn\(cmd\.fwd\);\n    \}/);
  const I = { uiOpen: false, locked: true, bdown: () => true, sneakOn: () => true, sprintOn: () => true, mouse: [true, false, true], mousePressed: [true, true, true] };
  let closed = 0; const cmd = {};
  new Function('NS', 'P', 'I', 'cmd', block)({ Hud: { screen: 'inventory', close: () => closed++ } }, { dead }, I, cmd);
  o.move = cmd.jump === false && cmd.sneak === false && cmd.sprint === false && cmd.fwd === 0 && cmd.strafe === 0;
  o.screen = closed === 1;
  // use / attack / pick
  let did = 0;
  const P = { dead, hasTarget: false, missTime: 0, MISS_TIME: 10, placeCooldown: 0, breakCooldown: 0, usingItem: false, retargetEntity() {}, pick() { did++; } };
  const NS = { Input: I, Use: { ready: true, rightClick: () => { did++; return 'use'; } }, Hand: { swing: () => did++, resetAttackStrength() {}, stopBreaking() {} } };
  new Function('NS', 'P', grab(s.p, /P\.act = function \(dt\) \{[\s\S]*?\n  \};/))(NS, P);
  P.act(0.05);
  o.use = did === 0;
  // mouse look
  const In = { locked: true, uiOpen: false, dx: 50, dy: 20, sensitivity: 0.01, noLock: false, down: () => false };
  new Function('NS', 'I', grab(s.i, /I\.applyLook = function \(player\) \{[\s\S]*?\n  \};/))({ Cam: { PITCH_LIMIT: 1.5 } }, In);
  const pl = { yaw: 0, pitch: 0, dead }; In.applyLook(pl);
  o.look = pl.yaw === 0 && pl.pitch === 0;
  // key actions
  const gate = grab(s.m, /if \(P && P\.dead && \(name\.indexOf\('slot'\)[^\n]*return;/);
  const Main = {}; new Function('Main', grab(s.m, /Main\.DEAD_BLOCKED = [^\n]*/))(Main);
  const passes = (name, screen) => new Function('P', 'H', 'name', 'Main', gate + '\nreturn true;')({ dead }, { screen }, name, Main) === true;
  o.keys = ['slot3', 'drop', 'swapOffhand', 'inventory', 'chat', 'fly', 'creative', 'unlock', 'pause'].every((n) => !passes(n, null));
  o.allowed = ['respawn', 'uiclick', 'debug', 'lock'].every((n) => passes(n, null)) && passes('pause', 'chat');
  return o;
}
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
for (const [k, v] of Object.entries(trial(S, true))) ok(v, 'dead: ' + k);
const live = trial(S, false);
ok(!live.move && !live.use && !live.look && !live.keys && !live.screen, 'a living player is not gated');
const BR = [
  ['p', "!I.locked || P.dead) {\n      cmd", "!I.locked) {\n      cmd", 'move'], ['p', 'if (P.dead && Hd', 'if (false && Hd', 'screen'],
  ['p', '!I.locked || P.dead) {   // #14608', '!I.locked) {   // #14608', 'use'], ['i', '&& !player.dead && (I.dx', '&& (I.dx', 'look'],
  ['m', 'Main.DEAD_BLOCKED.test(name)', 'false', 'keys'],
];
for (const [w, a, b, ex] of BR) {
  breaks++;
  if (!S[w].includes(a)) { fails.push('no-op break: ' + ex); continue; }
  let X; try { X = trial({ ...S, [w]: S[w].replace(a, b) }, true); } catch (e) { X = {}; }
  ok(!X[ex], 'anti-vacuity: ' + ex);
}
console.log(`deadinput14608check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
