#!/usr/bin/env node
// runadvstory.mjs - #13578: the real 1.18.2 server's story/nether/end advancements for advstoryscen.mjs (a growbot survival player;
// events by /give and /execute in <dim> run tp). golden -> tools/referee/golden/advstory.json.   node tools/referee/runadvstory.mjs
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { PROBES, SCENARIOS } from './advstoryscen.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const workDir = process.env.MCLITE_ADVSTORY_WORKDIR || join(homedir(), '.mclite-referee-advstory');
  rmSync(join(workDir, 'world', 'playerdata'), { recursive: true, force: true });
  const server = await startServer({ workDir, port: 25676, rconPort: 26676, xmx: '1024M' });
  const cases = {}, notes = [];
  let rcon, bot, loop;
  try {
    for (let attempt = 1; ; attempt++) {
      try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; }
      catch (e) { if (attempt >= 15) throw e; await sleep(500); }
    }
    const C = (c) => rcon.command(c);
    bot = await connectFakePlayer({ port: server.port, name: 'adv0', confirmTeleports: true });
    await sleep(1500);
    await C('gamemode survival adv0');
    await C('tp adv0 0.5 -60 0.5');
    loop = setInterval(() => { if (!bot.closed) bot.sendPos(0.5, -60, 0.5, true); }, 50);
    await sleep(2500);
    for (const s of SCENARIOS) {
      await C('execute in minecraft:overworld run tp adv0 0.5 -60 0.5');
      await sleep(300);
      await C('advancement revoke adv0 everything');
      await C('clear adv0');
      await sleep(150);
      for (const e of s.events) {
        if (e.give) await C(`give adv0 minecraft:${e.give}`);
        if (e.dim) await C(`execute in minecraft:${e.dim} run tp adv0 0.5 100 0.5`);
        await sleep(250);
      }
      await sleep(500);
      const got = [];
      for (const p of PROBES) if (/Test passed/.test(await C(`execute if entity @a[name=adv0,advancements={minecraft:${p}=true}]`))) got.push(p);
      cases[s.id] = got;
      console.log(`  ${s.id.padEnd(30)} ${got.join(' ') || '-'}`);
    }
  } finally {
    if (loop) clearInterval(loop);
    if (bot) { try { bot.close(); } catch (e) { /* gone */ } }
    if (rcon) rcon.close();
    await server.stop();
  }
  const golden = { pack: 'advstory', version: '1.18.2', clock: 'growbot survival; per scenario: revoke everything, clear, events by /give or /execute in <dim> run tp, probe each advancement',
    probes: PROBES, generatedAt: new Date().toISOString(), cases, notes };
  const dir = fileURLToPath(new URL('./golden', import.meta.url));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'advstory.json'), JSON.stringify(golden, null, 1) + '\n');
  console.log(`referee/runadvstory: -> ${join(dir, 'advstory.json')}`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
