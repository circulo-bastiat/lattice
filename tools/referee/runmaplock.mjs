#!/usr/bin/env node
// runmapmark.mjs -- #13616: the SERVER side of the LOCKED-MAP lane (a real cartography table: map + glass pane shift-clicked in, output shift-clicked out). One real 1.18.2 server on a seeded world, one survival fake player (growbot).
// An exploration_map (scale 0) is looted to get a real map_N.dat; then, in a forceloaded flat area inside that map:
//   banners   `setblock` named/coloured banners, the bot right-clicks each with the map in hand (FilledMapItem.useOnBlock -> MapState.addBanner), a repeat click toggles one off
//   frames    item frames holding the map (summoned with Item NBT), the bot carries the map: MapState.update frame branch
// then save-all, read map_N.dat: banners[] {Pos,Color,Name} and frames[] {Pos,Rotation,EntityId} + the colour bytes' marker-free state.
//   node tools/referee/runmapmark.mjs [--out f.json]
import { writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { startServer } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { readNbt } from './runmap.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function runMapLock() {
  const workDir = join(process.env.MCLITE_MAP_WORKDIR || tmpdir(), 'mclite-runmaplock-' + process.pid);
  rmSync(workDir, { recursive: true, force: true });
  const dp = join(workDir, 'world', 'datapacks', 'mclitemap'), ld = join(dp, 'data', 'mclitemap', 'loot_tables');
  mkdirSync(ld, { recursive: true });
  writeFileSync(join(dp, 'pack.mcmeta'), JSON.stringify({ pack: { pack_format: 9, description: 'mclite map lock lane' } }));
  writeFileSync(join(ld, 'm.json'), JSON.stringify({ pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:map', functions: [{ function: 'minecraft:exploration_map', destination: 'minecraft:on_ocean_explorer_maps', decoration: 'monument', zoom: 1, search_radius: 100, skip_existing_chunks: false }] }] }] }));
  const server = await startServer({ workDir, xmx: '1536M', properties: { 'level-type': 'default', 'generator-settings': null, 'level-seed': '14279', 'generate-structures': 'true', 'spawn-protection': 0 } });
  const out = { log: [] };
  let bot;
  try {
    let rcon;
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 40) throw e; await sleep(500); } }
    const C = async (c) => { const r = await rcon.command(c); out.log.push(c + ' => ' + r.slice(0, 160)); return r; };
    await C('gamerule doDaylightCycle false'); await C('gamerule doMobSpawning false');
    await C('forceload add -96 832');
    for (let w = 0, q = ''; w < 60; w++) { await sleep(500); q = await C('setblock -96 100 832 minecraft:chest'); if (/Changed/i.test(q)) break; if (w === 59) throw new Error('setblock: ' + q); }
    await C('loot replace block -96 100 832 container.0 loot mclitemap:m');
    const id = +(/map:\s*(\d+)/.exec(await C('data get block -96 100 832 Items')) || [])[1];
    await C('save-all flush'); await sleep(1500);
    const rdMap = (n) => readNbt(gunzipSync(readFileSync(join(workDir, 'world', 'data', 'map_' + n + '.dat')))).data;
    const d0 = rdMap(id); out.src = d0; out.mapId = id;
    await C('setblock -96 101 832 minecraft:cartography_table');
    bot = await connectFakePlayer({ port: server.port, name: 'mm0', confirmTeleports: true });
    await sleep(4000);
    await C('gamemode survival mm0');
    await C('tp mm0 -95.5 100 834.5'); await sleep(800);
    await C('item replace entity mm0 hotbar.0 from block -96 100 832 container.0');
    await C('item replace entity mm0 hotbar.1 with minecraft:glass_pane 1');
    bot.useOnBlock(-96, 101, 832, 1); await sleep(1500);
    bot.clickSlot(1, 30); await sleep(500);   // map -> slot 0
    bot.clickSlot(1, 31); await sleep(500);   // glass pane -> slot 1
    bot.clickSlot(1, 2); await sleep(1000);   // output (locked copy) -> inventory
    out.inv = await C('data get entity mm0 Inventory');
    await C('save-all flush'); await sleep(1500);
    const ids = [...out.inv.matchAll(/\bmap:\s*(\d+)/g)].map((m) => +m[1]);
    out.ids = ids;
    const nid = ids.find((n) => n !== id);
    if (nid !== undefined) out.copy = rdMap(nid);
    out.srcAfter = rdMap(id);   // the source map as it was when consumed (the held map keeps updating until the lock)
  } finally { try { bot && bot.close(); } catch {} await server.stop(); rmSync(workDir, { recursive: true, force: true }); }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('runmaplock.mjs')) {
  const r = await runMapLock();
  const o = process.argv.indexOf('--out'); if (o > 0) writeFileSync(process.argv[o + 1], JSON.stringify(r));
  const { src, srcAfter, copy, ...rest } = r; console.log(JSON.stringify({ ...rest, srcKeys: Object.keys(src || {}), copy: copy && { ...copy, colors: copy.colors && copy.colors.length } }, null, 1));
}
