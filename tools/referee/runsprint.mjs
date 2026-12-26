#!/usr/bin/env node
// runsprint.mjs -- #13567/#13673: the SERVER half of the sprint lockstep. 1.18.2's server does NOT simulate player movement
// (ServerPlayNetworkHandler.onPlayerInput only stores sideways/forward for vehicles; the CLIENT is position-authoritative), so the
// server-observable sprint facts are: the Player Command start/stop-sprinting flag, and the exhaustion the server charges from the
// REPORTED positions (PlayerEntity.increaseTravelMotionStats: 0.1/m sprinting on ground, 0.0 walking; PlayerEntity.jump: 0.2 sprinting, 0.05 not).
// One growbot survival player on a flat stone lane; every scenario sends one Player Position packet per tick and reads the exhaustion delta.
//   node tools/referee/runsprint.mjs -> <referee workdir>/golden/player-sprint.json
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startServer, refereeWorkDir } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { SPRINT_SCEN } from './sprintscen.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const X0 = 0.5, Y0 = -16, Z0 = 0.5;
async function main() {
  const workDir = process.env.MCLITE_SPRINT_WORKDIR || join(homedir(), '.mclite-referee-sprint');
  rmSync(join(workDir, 'world', 'playerdata'), { recursive: true, force: true });
  const server = await startServer({ workDir, port: 25861, rconPort: 26861, xmx: '1024M' });
  const t0 = Date.now(), cases = {};
  let rcon, bot, loop;
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 15) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    for (const c of ['difficulty normal', 'gamerule doDaylightCycle false', 'time set 6000', 'gamerule doMobSpawning false', 'gamerule doWeatherCycle false', 'weather clear', 'forceload add -16 -16 40 16']) await C(c);
    await C('fill -12 -17 -12 34 -12 12 minecraft:air'); await C('fill -12 -17 -12 34 -17 12 minecraft:stone');
    await sleep(1000);
    bot = await connectFakePlayer({ port: server.port, name: 'sp0', confirmTeleports: true });
    await sleep(1000);
    await C('gamemode survival sp0'); await C(`tp sp0 ${X0} ${Y0} ${Z0} 0 0`);
    let px = X0, py = Y0, pz = Z0, mode = 'stand';
    loop = setInterval(() => { if (!bot.closed && mode === 'stand') bot.sendPos(px, py, pz, true); }, 50);
    await sleep(1500);
    const read = async () => {
      const raw = await C('data get entity sp0');
      const g = (re) => { const m = re.exec(raw); return m ? parseFloat(m[1]) : NaN; };
      const pm = /Pos:\s*\[([-0-9.Ee]+)d,\s*([-0-9.Ee]+)d,\s*([-0-9.Ee]+)d\]/.exec(raw);
      return { pos: pm ? [+pm[1], +pm[2], +pm[3]] : null, food: g(/foodLevel:\s*(-?\d+)/), sat: g(/foodSaturationLevel:\s*([-0-9.Ee]+)f/), exh: g(/foodExhaustionLevel:\s*([-0-9.Ee]+)f/) };
    };
    for (const s of SPRINT_SCEN) {
      mode = 'idle'; await C(`tp sp0 ${X0} ${Y0} ${Z0} 0 0`); px = X0; py = Y0; pz = Z0; await sleep(400);
      const before = await read();
      let x = X0, y = Y0, sprinting = false;
      for (const st of s.steps) {
        if (st.cmd === 'sprint' && st.on !== sprinting) { await bot.setSprinting(st.on); sprinting = st.on; await sleep(60); }
        if (st.cmd === 'walk') for (let i = 0; i < st.ticks; i++) { x += st.dx; bot.sendPos(x, y, pz, true); await sleep(50); }
        if (st.cmd === 'jump') { for (const dy of st.ys) { y = Y0 + dy; bot.sendPos(x, y, pz, dy === 0); await sleep(50); } }
      }
      if (sprinting) { await bot.setSprinting(false); sprinting = false; }
      await sleep(200);
      const after = await read();
      let d = after.exh - before.exh; if (d < -1e-6) d += 4;   // a 4.0 crossing drops food/saturation and wraps the counter
      px = x; py = y;
      cases[s.id] = { dist: s.dist, exhaustion: +d.toFixed(6), foodBefore: before.food, foodAfter: after.food, posAfter: after.pos };
      console.log(`  ${s.id.padEnd(18)} ${JSON.stringify(cases[s.id])}`);
    }
    mode = 'stand';
  } finally {
    if (loop) clearInterval(loop);
    if (bot) { try { bot.close(); } catch (e) { /* gone */ } }
    if (rcon) rcon.close();
    await server.stop();
  }
  const golden = { pack: 'player-sprint', version: '1.18.2', clock: 'growbot survival player, one Player Position packet per tick, exhaustion delta per scenario (data get entity)', generatedAt: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), cases };
  const dir = join(refereeWorkDir(), 'golden'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'player-sprint.json'), JSON.stringify(golden) + '\n');
  console.log(`referee/runsprint: ${golden.seconds} s -> ${join(dir, 'player-sprint.json')}`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
