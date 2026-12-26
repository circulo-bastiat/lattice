#!/usr/bin/env node
// runrecipefill.mjs — #13705: the referee's PLACE-RECIPE runner (scenarios: recipefillscen.mjs). ONE growbot player in survival with its own
// inventory screen open: per scene `clear`, the scene's stacks via `item replace entity`, then each step = one Craft Recipe Request
// packet (0x18, syncId 0, minecraft:<recipe>, shift flag) and 0.4 s; after each step `data get entity br0 Inventory` (slot -> id x count).
//   node tools/referee/runrecipefill.mjs [--only <regex>]      -> <referee dir>/golden/recipefill.json (port 25880, own work dir)
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startServer, refereeWorkDir } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { SCEN } from './recipefillscen.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ONLY = process.argv.includes('--only') ? new RegExp(process.argv[process.argv.indexOf('--only') + 1]) : null;
export function parseInventory(txt) {
  const out = {};
  const str = String(txt); const parts = []; let depth = 0, start = -1;   // items nest {tag:{..}}: split at brace depth 1 -> 2
  for (let k = str.indexOf('['); k < str.length; k++) {
    if (str[k] === '{') { if (depth === 0) start = k; depth++; } else if (str[k] === '}' && --depth === 0) parts.push(str.slice(start, k + 1));
  }
  for (const part of parts) {
    const top = part.replace(/tag: \{.*\}(?=\})/s, ''), sl = /Slot: (-?\d+)b/.exec(top), id = /id: "minecraft:([a-z_0-9]+)"/.exec(top), n = /Count: (\d+)b/.exec(top);
    if (sl && id && n) out[+sl[1] === -106 ? 'off' : sl[1]] = `${id[1]}x${n[1]}`;
  }
  return out;
}
async function main() {
  const workDir = process.env.MCLITE_RECIPEFILL_WORKDIR || join(homedir(), '.mclite-referee-recipefill');
  rmSync(join(workDir, 'world'), { recursive: true, force: true });
  const server = await startServer({ workDir, port: 25880, rconPort: 26880, xmx: '1024M' });
  const t0 = Date.now(), cases = {};
  let rcon, bot, loop;
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 15) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    for (const c of ['difficulty peaceful', 'gamerule doMobSpawning false', 'forceload add -16 -16 16 16']) await C(c);
    bot = await connectFakePlayer({ port: server.port, name: 'br0', confirmTeleports: true });
    await sleep(1500);
    await C('gamemode survival br0'); await C('tp br0 0.5 -58 0.5 0 0');
    loop = setInterval(() => { if (!bot.closed) bot.sendPos(0.5, -58, 0.5, true); }, 50);
    await sleep(2000);
    await C('recipe give br0 *');
    for (const s of SCEN.filter((q) => !ONLY || ONLY.test(q.id))) {
      await C('clear br0'); await sleep(150);
      for (const [slot, [item, n, nbt]] of Object.entries(s.inv)) await C(`item replace entity br0 ${slot === 'off' ? 'weapon.offhand' : 'container.' + slot} with minecraft:${item}${nbt || ''} ${n}`);
      await sleep(250);
      const after = [];
      for (const [rec, all] of s.steps) { bot.craftRequest('minecraft:' + rec, all); await sleep(450); after.push(parseInventory(await C('data get entity br0 Inventory'))); }
      cases[s.id] = after;
      console.log(`  ${s.id.padEnd(28)} ${JSON.stringify(after[after.length - 1])}`);
    }
  } finally {
    if (loop) clearInterval(loop);
    if (bot) { try { bot.close(); } catch (e) { /* gone */ } }
    if (rcon) rcon.close();
    await server.stop();
  }
  const dir = join(refereeWorkDir(), 'golden'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'recipefill.json'), JSON.stringify({ pack: 'recipefill', version: '1.18.2', generatedAt: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), cases }) + '\n');
  console.log(`referee/runrecipefill: ${Math.round((Date.now() - t0) / 1000)} s -> ${join(dir, 'recipefill.json')}`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
