#!/usr/bin/env node
// weathergradrefcheck.mjs -- #14018: engine vs the REAL 1.18.2 server over ticks -- every rain/thunder gradient value and
// the tick isRaining flips, timer evolution, /weather default durations, and the sleeping weather reset.
//   node tools/referee/runweathergrad.mjs   # once per machine/store (~2 min);  then this check
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { loadEngine, MCLITE_ROOT } from '../loadsrc.mjs';
const refDir = process.env.MCLITE_REFEREE_DIR || join(homedir(), '.mclite-referee', '1.18.2');
const GOLDEN = [join(refDir, 'golden', 'weathergrad.json'), join(MCLITE_ROOT, '..', 'mclite-store', 'golden', 'weathergrad.json')].find((f) => existsSync(f));
if (!GOLDEN) { console.log('weathergradrefcheck: SKIP (golden not generated -- run node tools/referee/runweathergrad.mjs)'); process.exit(process.env.MCLITE_REQUIRE_REFEREE ? 1 : 0); }
const G = JSON.parse(readFileSync(GOLDEN, 'utf8'));
let n = 0;
const run = (hook) => {
  const M = loadEngine({ extra: ['09b_sky.js', '14m_sleep.js'], dom: false });
  if (hook) hook(M);
  const Sky = M.Sky, fails = [];
  n = 0;
  const check = (c, m) => { n++; if (!c) fails.push(m); };
  const same = (a, b) => Math.abs(a - b) < 1e-12;
  // ramps: the server's packets (7 rain, 8 thunder, one per CHANGED tick; 1/2 = isRaining flipped, sent after that tick's value)
  const ramp = (id, wx, flags) => {
    const pk = G.ramps[id], rain = [], thunder = [];
    let flipAt = -1;
    const start = { 7: wx.rainLevel, 8: wx.thunderLevel };   // the flip re-sends an unchanged level
    for (const [r, v] of pk) {
      if (r === 1 || r === 2) flipAt = rain.length;
      const a = r === 7 ? rain : r === 8 ? thunder : null;
      if (a && (a.length ? a[a.length - 1] : start[r]) !== v) a.push(v);
    }
    Object.assign(wx, flags);
    const got = { rain: [], thunder: [] }; let was = Sky.isRaining(wx), mine = -1;
    for (let t = 0; t < 130; t++) {
      Sky.rampWeather(wx);
      if (wx.rainLevel !== wx.oRainLevel) got.rain.push(wx.rainLevel);
      if (wx.thunderLevel !== wx.oThunderLevel) got.thunder.push(wx.thunderLevel);
      if (Sky.isRaining(wx) !== was) { was = !was; mine = got.rain.length; }
    }
    check(mine === flipAt && flipAt > 0, `${id}: isRaining flips after ramp tick: server ${flipAt} | engine ${mine}`);
    for (const [k, srv] of [['rain', rain], ['thunder', thunder]]) {
      const i = srv.findIndex((v, j) => !same(v, got[k][j]));
      check(i < 0 && srv.length === got[k].length, `${id}.${k}: ${srv.length} server values | engine ${got[k].length}, first differs at ${i}: ${srv[i]} | ${got[k][i]}`);
    }
  };
  const wx = Sky.newWeather();   // carried from ramp to ramp like the server's world
  ramp('up', wx, { raining: true, thundering: true });
  ramp('down', wx, { raining: false, thundering: false });
  ramp('offup', wx, { raining: true, thundering: false });
  ramp('offdown', wx, { raining: false, thundering: false });
  // timers against level.dat's own Time: ticking the engine by the server's elapsed ticks must give the next sample
  const state = (s) => Object.assign(Sky.newWeather(), { clearTime: s.clear, rainTime: s.rain, thunderTime: s.thunder, raining: !!s.raining, thundering: !!s.thundering });
  const eq = (w, s, id) => check(w.clearTime === s.clear && w.rainTime === s.rain && w.thunderTime === s.thunder && +w.raining === s.raining && +w.thundering === s.thundering,
    `${id}: server ${s.clear}/${s.rain}/${s.thunder} | engine ${w.clearTime}/${w.rainTime}/${w.thunderTime}`);
  for (const [kind, s] of Object.entries(G.evolution)) {
    const w = state(s[0]);
    for (let i = 1; i < s.length; i++) {
      for (let t = s[i - 1].time; t < s[i].time; t++) Sky.tickWeather(w, () => { throw new Error('unexpected redraw'); });
      eq(w, s[i], `evolution ${kind}[${i}]`);
    }
  }
  for (const [kind, s] of Object.entries(G.defaults)) {   // no duration = 6000 ticks; a few have passed by the save
    const left = kind === 'clear' ? s.clear : s.rain;
    check(left <= 6000 && left > 5900, `default ${kind}: server ${left}`);
  }
  // sleeping: the engine's own Sleep.tick from the server's state, bed used right after the `before` sample
  for (const [id, sl] of Object.entries(G.sleeps)) {
    Sky.weatherCycle = id === 'cycle';
    Sky.weather = state(sl.before); Sky.weather.rainLevel = Sky.weather.thunderLevel = 1;
    Sky.dayTime = sl.before.dayTime;
    M.Sleep.ready = true;
    const P = { x: 0.5, y: 101, z: 0.5, sleeping: true, sleepPos: null, sleepTimer: 0 };
    for (let t = 0; t < 130; t++) { Sky.tick(); M.Sleep.tick(P); }
    const a = sl.after, w = Sky.weather;
    check(!P.sleeping && a.dayTime >= 24000 && Sky.dayTime >= 24000, `sleep ${id}: night skipped`);
    check(+w.raining === a.raining && +w.thundering === a.thundering, `sleep ${id}: flags server ${a.raining}/${a.thundering} | engine ${+w.raining}/${+w.thundering}`);
    if (id === 'cycle') check(a.rain > 11000 && a.thunder > 11000 && w.rainTime > 11000 && w.thunderTime > 11000, `sleep ${id}: timers redrawn from the clear range: server ${a.rain}/${a.thunder} engine ${w.rainTime}/${w.thunderTime}`);
    else check(a.rain === sl.before.rain && w.rainTime === a.rain && w.thunderTime === a.thunder, `sleep ${id}: timers untouched: server ${a.rain} engine ${w.rainTime}`);
  }
  return fails;
};
console.log(`weathergradrefcheck -- weather over ticks vs the real 1.18.2 server (${G.generatedAt})`);
let breaks = 0, bad = 0;
for (const f of run()) { bad++; console.log('  ✗ ' + f); }
const total = n;
const caught = (m, hook) => { let r; try { r = run(hook); } catch (e) { r = [e.message]; } if (r.length) { breaks++; console.log('   ✓ break caught: ' + m); } else { bad++; console.log('  ✗ break NOT caught: ' + m); } };
caught('gradients in doubles (the old ramp)', (M) => { M.Sky.rampWeather = (w) => { const c = (v) => Math.max(0, Math.min(1, v)); w.oRainLevel = w.rainLevel; w.oThunderLevel = w.thunderLevel; w.rainLevel = c(w.rainLevel + (w.raining ? 0.01 : -0.01)); w.thunderLevel = c(w.thunderLevel + (w.thundering ? 0.01 : -0.01)); return w; }; });
caught('rain threshold 0.25', (M) => { M.Sky.isRaining = (w) => (w || M.Sky.weather).rainLevel > 0.25; });
caught('timers count down by 2', (M) => { const o = M.Sky.tickWeather; M.Sky.tickWeather = (w, r) => { if (w.rainTime > 1) w.rainTime--; return o(w, r); }; });
caught('sleep leaves the storm running', (M) => { const o = M.Sleep.tick; M.Sleep.tick = (P) => { const w = M.Sky.weather, k = Object.assign({}, w); o(P); Object.assign(w, k); }; });
console.log(`weathergradrefcheck: ${total} assertions, ${bad} failures`);
console.log(` ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
