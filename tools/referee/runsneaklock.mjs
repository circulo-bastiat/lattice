#!/usr/bin/env node
// runsprint.mjs -- #13572: the referee's SNEAK/SWIM player-packet bot. Replays the engine player's per-tick sprint scenarios (lockstep/sneakserver.mjs)
// as Player Position + Player Command packets on the real 1.18.2 server and records per tick the server's Pos and cumulative hunger spend.
//   node tools/referee/runsneaklock.mjs      -> <refereeWorkDir()>/golden/player-sneak.json   (own port 25771 / rcon 26771)
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startServer, refereeWorkDir } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { SCENARIOS, FLOOR, OX, OZ, laneFills, engineTrace, packetPlan } from './lockstep/sneakserver.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const workDir = process.env.MCLITE_SPRINT_WORKDIR || join(homedir(), '.mclite-referee-sneak');
  rmSync(join(workDir, 'world', 'playerdata'), { recursive: true, force: true });
  const server = await startServer({ workDir, port: 25771, rconPort: 26771, xmx: '1024M' });
  const t0 = Date.now(), cases = {};
  let rcon, bot;
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 15) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    for (const c of ['difficulty normal', 'gamerule doDaylightCycle false', 'time set 6000', 'gamerule doMobSpawning false', 'gamerule doWeatherCycle false', 'weather clear', 'gamerule naturalRegeneration false', 'forceload add -16 -16 32 16']) await C(c);
    await sleep(500);
    bot = await connectFakePlayer({ port: server.port, name: 'sn0', confirmTeleports: true });
    await sleep(1000);
    await C('gamemode survival sn0');
    const snap = async () => {
      const raw = await C('data get entity sn0'), g = (re) => { const m = re.exec(raw); return m ? m[1] : null; };
      const pos = /Pos:\s*\[([^\]]*)\]/.exec(raw)[1].split(',').map((s) => parseFloat(s));
      return { pos, food: parseInt(g(/foodLevel:\s*(-?[0-9]+)/), 10), sat: parseFloat(g(/foodSaturationLevel:\s*([-0-9.Ee]+)f/)), ex: parseFloat(g(/foodExhaustionLevel:\s*([-0-9.Ee]+)f/)) };
    };
    const total = (s) => -4 * (s.sat + s.food) + s.ex;
    for (const name of Object.keys(SCENARIOS)) {
      const sc = SCENARIOS[name], eng = engineTrace(name), plan = packetPlan(eng);
      for (const [b, x1, y1, z1, x2, y2, z2] of laneFills(sc)) await C(`fill ${x1 + OX} ${y1 + FLOOR} ${z1 + OZ} ${x2 + OX} ${y2 + FLOOR} ${z2 + OZ} minecraft:${b}`);
      await C('effect clear sn0');
      const start = eng[0].pos;
      bot.setSprinting(false); bot.setSneaking(false);
      await C(`tp sn0 ${0.5 + OX} ${(sc.water ? 0 : 0) + FLOOR} ${0.5 + OZ} 0 0`);
      await sleep(500);
      const base = total(await snap()), rows = [];
      for (let t = 0; t < plan.length; t++) {
        for (const p of plan[t]) { if (p.type === 'player_command') { if (p.mode === 'press_shift_key' || p.mode === 'release_shift_key') bot.setSneaking(p.mode === 'press_shift_key'); else bot.setSprinting(p.mode === 'start_sprinting'); } else bot.sendPos(p.x, p.y, p.z, p.onGround); }
        await sleep(150);   // the server handles a movement packet whole whenever it arrives: the row is "after this tick's packets", not a wall-clock tick
        const s = await snap();
        rows.push({ tick: t, pos: [s.pos[0] - OX, s.pos[1] - FLOOR, s.pos[2] - OZ], spend: Math.round((total(s) - base) * 1e6) / 1e6 });
      }
      cases[name] = rows;
      console.log(`  ${name.padEnd(12)} ${rows.length} ticks, final spend ${rows[rows.length - 1].spend} (engine ${eng[eng.length - 1].spend})`);
      bot.setSprinting(false); bot.setSneaking(false);
      void start;
    }
  } finally {
    if (bot) { try { bot.close(); } catch (e) { /* gone */ } }
    if (rcon) rcon.close();
    await server.stop();
  }
  const golden = { pack: 'player-sneak', version: '1.18.2', clock: 'one growbot survival player; per tick: Player Position (+Player Command on a sprint edge) then a settle wait, Pos and cumulative hunger spend read from the entity NBT', generatedAt: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), cases };
  const dir = fileURLToPath(new URL('./lockstep/golden', import.meta.url)); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'player-sneak.json'), JSON.stringify(golden) + '\n');
  console.log(`referee/runsprint: ${golden.seconds} s -> ${join(dir, 'player-sneak.json')}`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
