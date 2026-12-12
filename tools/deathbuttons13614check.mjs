#!/usr/bin/env node
// deathbuttons13614check.mjs — #13614: DeathScreen buttons inactive for 20 ticks, hit-test, hardcore -> spectator on respawn (ServerPlayNetworkHandler), with source breaks.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const R = (f) => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8');
const HUD = R('src/15_hud.js'), MAIN = R('src/17_main.js');
const grab = (s, re) => { const m = re.exec(s); if (!m) throw new Error('missing ' + re); return m[0]; };
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(ph, pm) {
  const h = ph ? ph(HUD) : HUD, m = pm ? pm(MAIN) : MAIN, o = {}, H = {}, NS = { Diff: { hardcore: false } };
  const src = grab(h, /H\.deathLayout = function[\s\S]*?\n  \};/) + grab(h, /H\.DEATH_DELAY = [^\n]*/) + grab(h, /H\.deathHardcore = [^\n]*/) + grab(h, /H\.deathActive = [^\n]*/) + grab(h, /H\.deathHit = function[\s\S]*?\n  \};/);
  new Function('H', 'NS', src)(H, NS);
  const L = H.deathLayout(640, 480, 2), b = L.buttons[0], t = L.buttons[1];
  o.delay = !H.deathActive({ deathTicks: 19 }) && H.deathActive({ deathTicks: 20 }) && !H.deathActive(null);
  o.inactive = H.deathHit({ deathTicks: 19 }, b.x + 5, b.y + 5, 640, 480, 2) === null;
  o.hit = H.deathHit({ deathTicks: 20 }, b.x + 5, b.y + 5, 640, 480, 2) === 'respawn' && H.deathHit({ deathTicks: 20 }, t.x + 5, t.y + 5, 640, 480, 2) === 'title' && H.deathHit({ deathTicks: 20 }, 1, 1, 640, 480, 2) === null;
  NS.Diff.hardcore = true; o.hc = H.deathHardcore() === true; NS.Diff.hardcore = false; o.hc = o.hc && H.deathHardcore() === false;
  o.click = /dh === 'respawn'[^\n]*Main\.action\('respawn'\)/.test(h) && /dh === 'title'[^\n]*toTitle/.test(h);
  o.gate = /P\.deathTicks >= 20/.test(m) && /if \(!I\.locked && !P\.dead\) return;/.test(m);
  o.spec = /hcRespawn && NS\.Gamemode\) \{ NS\.Gamemode\.set\(P, 3\)/.test(m) && /spectatorsGenerateChunks', 'false'/.test(m);
  return o;
}
for (const [k, v] of Object.entries(trial())) ok(v, 'baseline ' + k);
const BR = [
  ['d20', 'H.DEATH_DELAY = 20', 'H.DEATH_DELAY = 5', 'h', ['delay']], ['gate0', 'if (!H.deathActive(P)) return null;', '', 'h', ['inactive']],
  ['idx', "return i ? 'title' : 'respawn'", "return i ? 'respawn' : 'title'", 'h', ['hit']], ['hc', '!!(NS.Diff && NS.Diff.hardcore)', 'false', 'h', ['hc']],
  ['clk', "dh === 'title' && NS.Main", "dh === 'x' && NS.Main", 'h', ['click']], ['mgate', 'P.deathTicks >= 20', 'true', 'm', ['gate']],
  ['mlock', 'if (!I.locked && !P.dead) return;', 'if (!I.locked) return;', 'm', ['gate']], ['spec', 'NS.Gamemode.set(P, 3)', 'void 0', 'm', ['spec']],
];
for (const [key, a, b, w, ex] of BR) {
  breaks++; let hit = false, X;
  const p = (s) => { const j = s.indexOf(a); if (j >= 0) { hit = true; return s.slice(0, j) + b + s.slice(j + a.length); } return s; };
  try { X = w === 'h' ? trial(p) : trial(null, p); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  ok(ex.some((q) => !X[q]), 'anti-vacuity: break ' + key);
}
console.log(`deathbuttons13614check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
