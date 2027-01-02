#!/usr/bin/env node
// runweathergrad.mjs -- #14018: what the REAL 1.18.2 server does over TICKS. A fake player records every gradient packet
// (rain/thunder level per tick, and RAIN_STARTED/STOPPED = isRaining flipping); level.dat is sampled repeatedly for the
// timers against Time; the player then really sleeps in a bed during a storm (with and without doWeatherCycle).
// Golden (GENERATED, never committed -- D-6): <referee dir>/golden/weathergrad.json
import { writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { startServer, refereeWorkDir } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { readNbt } from './runmap.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const workDir = join(tmpdir(), 'mclite-runweathergrad-' + process.pid);
  rmSync(workDir, { recursive: true, force: true });
  const server = await startServer({ workDir, xmx: '1024M' });
  const out = { pack: 'weathergrad', version: '1.18.2', generatedAt: new Date().toISOString(), ramps: {}, evolution: {}, defaults: {}, sleeps: {} };
  try {
    let rcon;
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 40) throw e; await sleep(500); } }
    const run = async (...cs) => { for (const c of cs) { await rcon.command(c); await sleep(60); } };
    const level = async () => {
      await rcon.command('save-all flush'); await sleep(1200);
      const d = readNbt(gunzipSync(readFileSync(join(workDir, 'world', 'level.dat')))).Data;
      return { time: Number(d.Time), dayTime: Number(d.DayTime), clear: d.clearWeatherTime, rain: d.rainTime, thunder: d.thunderTime, raining: d.raining, thundering: d.thundering };
    };
    await run('difficulty peaceful', 'gamerule doMobSpawning false', 'gamerule doWeatherCycle true', 'forceload add -16 -16 16 16', 'weather clear 30000');
    const bot = await connectFakePlayer({ port: server.port, name: 'wx', confirmTeleports: true, captureWeather: true });
    await run('fill -3 100 -3 3 100 3 minecraft:stone', 'tp wx 0.5 101 -0.5');
    await sleep(1000); bot.reportGround(0.5, 101, -0.5); await sleep(6000);   // any ramp left over from world creation dies out
    const ramp = async (id, ...cs) => { const n = bot.gameStates.length; await run(...cs); await sleep(7000); out.ramps[id] = bot.gameStates.slice(n); };
    await ramp('up', 'weather thunder 600');
    await ramp('down', 'weather clear 30000');
    await run('gamerule doWeatherCycle false');
    await ramp('offup', 'weather rain 600');
    await ramp('offdown', 'weather clear 600');
    await run('gamerule doWeatherCycle true');
    for (const kind of ['rain', 'thunder', 'clear']) {
      await run(`weather ${kind} 600`);
      const s = [];
      for (let i = 0; i < 4; i++) { s.push(await level()); await sleep(700 * (i + 1)); }
      out.evolution[kind] = s;
      await run(`weather ${kind}`);
      out.defaults[kind] = await level();
    }
    for (const [id, cycle] of [['cycle', 'true'], ['nocycle', 'false']]) {
      await run('time set 1000', `gamerule doWeatherCycle ${cycle}`, 'weather clear 30000');
      await sleep(6000);
      await run('weather thunder 600'); await sleep(7000);
      await run('setblock 0 101 1 minecraft:red_bed[part=head,facing=south]', 'setblock 0 101 0 minecraft:red_bed[part=foot,facing=south]', 'time set 13000', 'tp wx 0.5 101 -0.5');
      await sleep(500); bot.reportGround(0.5, 101, -0.5); await sleep(500);
      const before = await level(), n = bot.gameStates.length;
      bot.useBlock(0, 101, 0);
      await sleep(12000);
      out.sleeps[id] = { before, after: await level(), states: bot.gameStates.slice(n) };
    }
    bot.close(); rcon.close();
  } finally { await server.stop(); rmSync(workDir, { recursive: true, force: true }); }
  const dir = join(refereeWorkDir(), 'golden'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'weathergrad.json'), JSON.stringify(out) + '\n');
  for (const [k, v] of Object.entries(out.ramps)) console.log('  ramp ' + k + ': ' + v.length + ' packets ' + JSON.stringify(v.filter((p) => p[0] < 3)));
  console.log('  evolution', JSON.stringify(out.evolution));
  console.log('  defaults', JSON.stringify(out.defaults));
  for (const [k, v] of Object.entries(out.sleeps)) console.log('  sleep ' + k, JSON.stringify(v.before), JSON.stringify(v.after), v.states.length);
}
main().catch((e) => { console.error(e.stack || e); process.exit(1); });
