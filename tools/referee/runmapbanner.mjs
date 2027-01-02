#!/usr/bin/env node
// runmapbanner.mjs -- #14279 (part of #13616): SERVER side of the map lane's BANNER-marker part. Real 1.18.2 server; a growbot player holds a fresh
// map (empty map used once -> filled map centred on the player), right-clicks a named, coloured banner (Player Block Placement ->
// FilledMapItem.useOnBlock -> MapState.addBanner), then map_N.dat `banners` [{Pos,Color,Name?}] plus xCenter/zCenter/scale is read back.
// Rows: { salt, x, y, z, color, name, mapId, scale, xCenter, zCenter, banners }.
//   node tools/referee/runmapbanner.mjs --salts 0,1,2
import { mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { startServer } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { readNbt } from './runmap.mjs';
import { stream } from './lockstep/maplane.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const COLORS = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
export const bannerSpot = (salt) => { const r = stream(salt + 9191); return { x: Math.floor(r() * 30) - 15 + 300 * salt, y: 70, z: Math.floor(r() * 30) - 15, color: COLORS[(salt * 5 + 2) % 16], name: salt % 2 ? 'Home ' + salt : null }; };

export async function runBannerSalts(salts) {
  const workDir = join(process.env.MCLITE_MAP_WORKDIR || tmpdir(), 'mclite-runmapbanner-' + process.pid);
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });
  const server = await startServer({ workDir, xmx: '1536M', properties: { 'level-type': 'default', 'generator-settings': null, 'level-seed': '14279', 'generate-structures': 'false', 'spawn-protection': 0 } });
  const rows = []; let rcon, bot, loop;
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 40) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    await C('gamerule doMobSpawning false');
    bot = await connectFakePlayer({ port: server.port, name: 'mb0', confirmTeleports: true });
    await sleep(1500);
    let at = [0, 80, 0];
    loop = setInterval(() => { if (!bot.closed) bot.sendPos(at[0] + 0.5, at[1], at[2] + 0.5, true); }, 50);
    for (const s of salts) {
      const f = bannerSpot(s);
      await C(`forceload add ${f.x} ${f.z}`);
      await C(`fill ${f.x - 3} 69 ${f.z - 3} ${f.x + 3} 73 ${f.z + 3} minecraft:air`);
      await C(`fill ${f.x - 3} 69 ${f.z - 3} ${f.x + 3} 69 ${f.z + 3} minecraft:stone`);
      const nm = f.name ? `{CustomName:'{"text":"${f.name}"}'}` : '';
      await C(`setblock ${f.x} 70 ${f.z + 2} minecraft:${f.color}_banner${nm}`);
      at = [f.x, 70, f.z]; await C(`tp mb0 ${f.x + 0.5} 70 ${f.z + 0.5}`);
      await sleep(1200);
      await C('clear mb0'); await C('give mb0 minecraft:map 1'); await sleep(300);
      bot.useItem(0); await sleep(1500);   // empty map -> filled map centred on the player
      const inv = await C('data get entity mb0 Inventory');
      const mm = /map:\s*(\d+)/.exec(inv); f.mapId = mm ? +mm[1] : null; f.inv = inv.slice(0, 160);
      await C('clear mb0'); await C(`give mb0 minecraft:filled_map{map:${f.mapId}} 1`); await sleep(500);
      bot.useOnBlock(f.x, 70, f.z + 2, 1);   // top face of the banner's block
      await sleep(1500);
      rows.push({ salt: s, ...f });
    }
    await C('save-all flush'); await sleep(1500);
    for (const r of rows) {
      const fp = join(workDir, 'world', 'data', 'map_' + r.mapId + '.dat');
      if (r.mapId == null || !existsSync(fp)) { r.missing = true; continue; }
      const d = readNbt(gunzipSync(readFileSync(fp))).data;
      r.banners = d.banners; r.scale = d.scale; r.xCenter = d.xCenter; r.zCenter = d.zCenter;
    }
  } finally { clearInterval(loop); try { bot && bot.close(); } catch (e) { /* gone */ } try { rcon && rcon.close(); } catch (e) { /* gone */ } await server.stop(); rmSync(workDir, { recursive: true, force: true }); }
  return rows;
}
if (process.argv[1] && process.argv[1].endsWith('runmapbanner.mjs')) {
  const i = process.argv.indexOf('--salts');
  for (const r of await runBannerSalts((i < 0 ? '0,1' : process.argv[i + 1]).split(',').map(Number))) console.log(JSON.stringify(r));
}
