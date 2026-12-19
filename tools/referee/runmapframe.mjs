#!/usr/bin/env node
// runmapframe.mjs -- #14279 (part of #13616): SERVER side of the map lane's FRAME-marker part. Real 1.18.2 server, a growbot player stands next to
// an item frame holding a filled map (ServerEntity.sendChanges ticks a framed map only for a player tracking the frame), then map_N.dat
// `frames` is read back: [{Pos:{X,Y,Z}, Rotation, EntityId}]. Rows: { salt, facing, pos, entityId, frames }.
//   node tools/referee/runmapframe.mjs --salts 0,1,2
import { writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { startServer } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { readNbt } from './runmap.mjs';
import { stream } from './lockstep/maplane.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const FACINGS = ['south', 'west', 'north', 'east'];   // Direction.get2DDataValue 0..3; the engine's frame.facing is this index
export const frameSpot = (salt) => { const r = stream(salt + 4242); return { x: Math.floor(r() * 40) - 20 + 100 * salt, y: 70, z: Math.floor(r() * 40) - 20, facing: salt % 4 }; };

export async function runFrameSalts(salts) {
  const workDir = join(process.env.MCLITE_MAP_WORKDIR || tmpdir(), 'mclite-runmapframe-' + process.pid);
  rmSync(workDir, { recursive: true, force: true });
  const dp = join(workDir, 'world', 'datapacks', 'mclitemap'), ld = join(dp, 'data', 'mclitemap', 'loot_tables');
  mkdirSync(ld, { recursive: true });
  writeFileSync(join(dp, 'pack.mcmeta'), JSON.stringify({ pack: { pack_format: 9, description: 'mclite map frame lane' } }));
  writeFileSync(join(ld, 'blank.json'), JSON.stringify({ pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:map', functions: [{ function: 'minecraft:exploration_map', destination: 'minecraft:on_ocean_explorer_maps', decoration: 'monument', zoom: 2, search_radius: 100, skip_existing_chunks: false }] }] }] }));
  const server = await startServer({ workDir, xmx: '1536M', properties: { 'level-type': 'default', 'generator-settings': null, 'level-seed': '14279', 'generate-structures': 'true', 'spawn-protection': 0 } });
  const rows = []; let rcon, bot, loop;
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 40) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    await C('gamerule doMobSpawning false');
    bot = await connectFakePlayer({ port: server.port, name: 'mf0', confirmTeleports: true });
    await sleep(1500);
    let at = [0, 80, 0];
    loop = setInterval(() => { if (!bot.closed) bot.sendPos(at[0] + 0.5, at[1], at[2] + 0.5, true); }, 50);
    for (const s of salts) {
      const f = frameSpot(s);
      await C(`forceload add ${f.x} ${f.z}`);
      await C(`fill ${f.x - 2} 69 ${f.z - 2} ${f.x + 2} 72 ${f.z + 2} minecraft:air`);
      await C(`setblock ${f.x} 69 ${f.z} minecraft:stone`);
      at = [f.x, 70, f.z + 3]; await C(`tp mf0 ${f.x + 0.5} 70 ${f.z + 3.5}`);
      await sleep(1500);
      // a fresh filled map (id from `give` + map data via the first holder tick): framed copy gets the same map id
      await C(`setblock ${f.x} 100 ${f.z} minecraft:chest`);
      await C(`loot replace block ${f.x} 100 ${f.z} container.0 loot mclitemap:blank`);
      const mm = /map:\s*(\d+)/.exec(await C(`data get block ${f.x} 100 ${f.z} Items`)); f.mapId = mm ? +mm[1] : null;
      const D = [[0, 1], [-1, 0], [0, -1], [1, 0]][f.facing];   // the frame faces D, so its wall block is behind it
      await C(`setblock ${f.x - D[0]} 70 ${f.z - D[1]} minecraft:stone`);
      const e = await C(`summon minecraft:item_frame ${f.x} 70 ${f.z} {Facing:${[3, 4, 2, 5][f.facing] === undefined ? 3 : [3, 4, 2, 5][f.facing]}b,Item:{id:"minecraft:filled_map",Count:1b,tag:{map:${f.mapId}}}}`);
      const ent = await C(`data get entity @e[type=minecraft:item_frame,limit=1,sort=nearest,x=${f.x},y=70,z=${f.z}] Facing`);
      await sleep(2500);
      rows.push({ salt: s, ...f, mapId: f.mapId, summon: e.slice(0, 80), facingRaw: ent.slice(0, 80) });
    }
    // read back per salt, re-flushing until the framed map has ticked for the tracking player (a late salt can take longer than the fixed sleep)
    for (const r of rows) {
      const fp = join(workDir, 'world', 'data', 'map_' + r.mapId + '.dat');
      for (let t = 0; t < 6; t++) {
        await C('save-all flush'); await sleep(1500);
        if (existsSync(fp)) { const d = readNbt(gunzipSync(readFileSync(fp))).data; r.frames = d.frames; r.missing = false; if (r.frames && r.frames.length) break; } else r.missing = true;
        await sleep(2000);
      }
    }
  } finally { clearInterval(loop); try { bot && bot.close(); } catch (e) { /* gone */ } try { rcon && rcon.close(); } catch (e) { /* gone */ } await server.stop(); rmSync(workDir, { recursive: true, force: true }); }
  return rows;
}
if (process.argv[1] && process.argv[1].endsWith('runmapframe.mjs')) {
  const i = process.argv.indexOf('--salts');
  for (const r of await runFrameSalts((i < 0 ? '0,1' : process.argv[i + 1]).split(',').map(Number))) console.log(JSON.stringify(r));
}
