#!/usr/bin/env node
// runweather.mjs -- #14018: the REAL 1.18.2 server's weather timers. Each scenario sends /weather commands over rcon, waits,
// `save-all flush`, and reads world/level.dat (clearWeatherTime, rainTime, thunderTime, raining, thundering).
// Golden (GENERATED, never committed -- D-6): <referee dir>/golden/weather.json  { scenarios: [{ id, cmds, wait, data }] }
import { writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { startServer, refereeWorkDir } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { readNbt } from './runmap.mjs';

export const SCENARIOS = [
  { id: 'rain30', cmds: ['weather rain 30'] },
  { id: 'thunder30', cmds: ['weather thunder 30'] },
  { id: 'clear30', cmds: ['weather thunder 30', 'weather clear 30'] },
  { id: 'rain0', cmds: ['weather rain 0'] },          // timers 0 + raining: next tick redraws rain 12000..24000, thunder 12000..180000
  { id: 'thunder0', cmds: ['weather thunder 0'] },    // thundering: thunder redraw 3600..15600
  { id: 'clear0', cmds: ['weather thunder 0', 'weather clear 0'] },
  { id: 'rain1', cmds: ['weather rain 1'] },          // 20 ticks, then the flip to clear and a redraw 12000..180000
  { id: 'thunder1', cmds: ['weather thunder 1'] },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const workDir = join(tmpdir(), 'mclite-runweather-' + process.pid);
  rmSync(workDir, { recursive: true, force: true });
  const server = await startServer({ workDir, xmx: '1024M' });
  const out = [];
  const t0 = Date.now();
  try {
    let rcon;
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 40) throw e; await sleep(500); } }
    await rcon.command('gamerule doWeatherCycle true');
    for (const s of SCENARIOS) {
      for (const c of s.cmds) { await rcon.command(c); await sleep(100); }
      const wait = s.id.endsWith('1') ? 2500 : 1500;
      await sleep(wait);
      await rcon.command('save-all flush'); await sleep(1500);
      const d = readNbt(gunzipSync(readFileSync(join(workDir, 'world', 'level.dat')))).Data;
      out.push({ id: s.id, cmds: s.cmds, data: { clearWeatherTime: d.clearWeatherTime, rainTime: d.rainTime, thunderTime: d.thunderTime, raining: d.raining, thundering: d.thundering } });
    }
    rcon.close();
  } finally { await server.stop(); rmSync(workDir, { recursive: true, force: true }); }
  const dir = join(refereeWorkDir(), 'golden'); mkdirSync(dir, { recursive: true });
  const f = join(dir, 'weather.json');
  writeFileSync(f, JSON.stringify({ pack: 'weather', version: '1.18.2', generatedAt: new Date().toISOString(), scenarios: out }) + '\n');
  console.log(`referee/runweather: ${out.length} scenarios in ${Math.round((Date.now() - t0) / 1000)} s -> ${f}`);
  for (const o of out) console.log('  ' + o.id + ' ' + JSON.stringify(o.data));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
