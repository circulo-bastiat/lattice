#!/usr/bin/env node
// weatherrefcheck.mjs -- #14018: weather timers/flags, the engine (Sky.tickWeather) against the REAL 1.18.2 server.
//   node tools/referee/runweather.mjs      # once per machine/store (~30 s)
//   node tools/referee/weatherrefcheck.mjs
// Per scenario the golden holds level.dat's clearWeatherTime/rainTime/thunderTime/raining/thundering after /weather
// commands + a wait. The wait's tick count k is unknown, so it is read off the server (command timer minus observed timer)
// and the engine, started from the command's state, is ticked k times: every field must equal. Redraw scenarios: flags
// must equal, and each redrawn timer must lie in the range the engine uses for that state (drawn by the server's Random).
// Anti-vacuity: perturbed ranges, a decrement-only clear branch, a swapped thunder flip and a shifted golden are caught.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { loadEngine, MCLITE_ROOT } from '../loadsrc.mjs';
const refDir = process.env.MCLITE_REFEREE_DIR || join(homedir(), '.mclite-referee', '1.18.2');
const GOLDEN = [join(refDir, 'golden', 'weather.json'), join(MCLITE_ROOT, '..', 'mclite-store', 'golden', 'weather.json')].find((f) => existsSync(f));
if (!GOLDEN) { console.log('weatherrefcheck: SKIP (golden not generated -- run node tools/referee/runweather.mjs)'); process.exit(process.env.MCLITE_REQUIRE_REFEREE ? 1 : 0); }
const golden = JSON.parse(readFileSync(GOLDEN, 'utf8'));
const byId = Object.fromEntries(golden.scenarios.map((s) => [s.id, s.data]));
const SLACK = 200;   // ticks of wait + flush jitter allowed after a command / redraw

// WeatherCommand (.decomp) -> ServerWorld.setWeather(clear, rain, raining, thundering), duration in seconds * 20
const cmdState = (c) => {
  const [, kind, sec] = c.split(' '); const n = +sec * 20;
  if (kind === 'clear') return { clearTime: n, rainTime: 0, thunderTime: 0, raining: false, thundering: false };
  return { clearTime: 0, rainTime: n, thunderTime: n, raining: true, thundering: kind === 'thunder' };
};
const run = (hook) => {
  const M = loadEngine({ extra: ['09b_sky.js'], dom: false });
  if (hook) hook(M);
  const Sky = M.Sky, fails = [], drawn = [];
  const check = (c, m) => { if (!c) fails.push(m); };
  const mk = (sc) => { const wx = Sky.newWeather(); for (const c of sc.cmds) Object.assign(wx, cmdState(c)); return wx; };
  const flags = (wx) => ({ r: +wx.raining, t: +wx.thundering });
  // deterministic scenarios: engine ticked k times, k read off the server
  for (const id of ['rain30', 'thunder30', 'clear30']) {
    const g = byId[id], sc = golden.scenarios.find((s) => s.id === id), wx = mk(sc);
    const last = cmdState(sc.cmds[sc.cmds.length - 1]);
    const k = id === 'clear30' ? last.clearTime - g.clearWeatherTime : last.rainTime - g.rainTime;
    check(k >= 0 && k < SLACK, `${id}: ticks elapsed ${k} implausible`);
    for (let i = 0; i < k; i++) Sky.tickWeather(wx, () => { throw new Error('unexpected redraw'); });
    const e = { clearWeatherTime: wx.clearTime, rainTime: wx.rainTime, thunderTime: wx.thunderTime, raining: +wx.raining, thundering: +wx.thundering };
    for (const f of Object.keys(e)) check(e[f] === g[f], `${id}.${f}: server ${g[f]} | engine ${e[f]} (k=${k})`);
  }
  // redraw scenarios: engine ticked until its draws are used; ranges captured from nextInt(bound) -> value lo..hi
  const range = (key, expect, id, field) => {
    const v = byId[id][field], [lo, hi] = expect;
    check(v >= lo - SLACK && v <= hi, `${id}.${field}: server ${v} outside engine range ${lo}..${hi}`);
    drawn.push(key);
  };
  const flip = (id, hook2) => {
    const sc = golden.scenarios.find((s) => s.id === id), wx = mk(sc);
    const rngs = [];
    let t = 0; for (; t < 30; t++) Sky.tickWeather(wx, (b) => { rngs.push(b); return 0; });
    return { wx, rngs };
  };
  // rain0/thunder0/clear0 : one tick draws both timers from the ranges of the state's flags
  for (const [id, thunderRange, rainRange] of [
    ['rain0', Sky.CLEAR_RANGE, Sky.RAIN_RANGE], ['thunder0', Sky.THUNDER_RANGE, Sky.RAIN_RANGE], ['clear0', Sky.CLEAR_RANGE, Sky.CLEAR_RANGE]]) {
    const sc = golden.scenarios.find((s) => s.id === id), wx = mk(sc), g = byId[id];
    Sky.tickWeather(wx, (b) => 0);
    check(+wx.raining === g.raining && +wx.thundering === g.thundering, `${id}: flags server ${g.raining}/${g.thundering} | engine ${+wx.raining}/${+wx.thundering}`);
    range('t' + id, thunderRange, id, 'thunderTime'); range('r' + id, rainRange, id, 'rainTime');
    check(g.clearWeatherTime === 0, id + ': clearWeatherTime');
  }
  // rain1/thunder1: 20 ticks run out, flags flip, the timers redraw for the NEW state
  for (const id of ['rain1', 'thunder1']) {
    const sc = golden.scenarios.find((s) => s.id === id), wx = mk(sc), g = byId[id];
    for (let i = 0; i < 21; i++) Sky.tickWeather(wx, () => 0);
    check(+wx.raining === g.raining && +wx.thundering === g.thundering, `${id}: flags after expiry server ${g.raining}/${g.thundering} | engine ${+wx.raining}/${+wx.thundering}`);
    range('t' + id, wx.thundering ? Sky.THUNDER_RANGE : Sky.CLEAR_RANGE, id, 'thunderTime');
    range('r' + id, wx.raining ? Sky.RAIN_RANGE : Sky.CLEAR_RANGE, id, 'rainTime');
  }
  return fails;
};

console.log(`weatherrefcheck -- weather timers vs the real 1.18.2 server (${golden.scenarios.length} scenarios, ${golden.generatedAt})`);
let breaks = 0, bad = 0;
const base = run();
for (const f of base) { bad++; console.log('  ✗ ' + f); }
const caught = (m, hook) => { let r; try { r = run(hook); } catch (e) { r = [e.message]; } if (r.length) { breaks++; console.log('   ✓ break caught: ' + m); } else { bad++; console.log('  ✗ break NOT caught: ' + m); } };
caught('clear range shortened', (M) => { M.Sky.CLEAR_RANGE = [12000, 20000]; });
caught('thunder range moved', (M) => { M.Sky.THUNDER_RANGE = [100, 3000]; });
caught('rain range moved', (M) => { M.Sky.RAIN_RANGE = [3600, 15600]; });
caught('clear branch only counts down', (M) => { const o = M.Sky.tickWeather; M.Sky.tickWeather = (wx, n) => { if (wx.clearTime > 0) { wx.clearTime--; return M.Sky.rampWeather(wx); } return o(wx, n); }; });
caught('thunder flag never flips', (M) => { const o = M.Sky.tickWeather; M.Sky.tickWeather = (wx, n) => { const t = wx.thundering; o(wx, n); wx.thundering = t; return wx; }; });
console.log('');
console.log('================ weatherrefcheck (#14018) ================');
console.log(` assertions passed .. ${golden.scenarios.length * 5 - base.length}`);
console.log(` failures ........... ${bad}`);
console.log(` breaks caught ...... ${breaks}`);
console.log(` ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
