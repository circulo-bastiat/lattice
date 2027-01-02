#!/usr/bin/env node
// runmapmark.mjs -- #13616: the SERVER side of the map MARKER lane. One real 1.18.2 server on a seeded world, one survival fake player (growbot).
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
export const BANNERS = [   // offsets from the map centre, colour (banner block id colour), name or null
  { dx: 3, dz: 2, color: 'white', name: null }, { dx: -5, dz: 4, color: 'red', name: 'Home' }, { dx: 10, dz: -6, color: 'lime', name: 'Mine' }, { dx: -12, dz: -9, color: 'black', name: null },
];
export const FRAMES = [{ dx: 2, dz: -3, facing: 'north' }, { dx: -4, dz: -3, facing: 'east' }];
export async function runMapMarkers() {
  const workDir = join(process.env.MCLITE_MAP_WORKDIR || tmpdir(), 'mclite-runmapmark-' + process.pid);
  rmSync(workDir, { recursive: true, force: true });
  const dp = join(workDir, 'world', 'datapacks', 'mclitemap'), ld = join(dp, 'data', 'mclitemap', 'loot_tables');
  mkdirSync(ld, { recursive: true });
  writeFileSync(join(dp, 'pack.mcmeta'), JSON.stringify({ pack: { pack_format: 9, description: 'mclite map marker lane' } }));
  writeFileSync(join(ld, 'm.json'), JSON.stringify({ pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:map', functions: [{ function: 'minecraft:exploration_map', destination: 'minecraft:on_ocean_explorer_maps', decoration: 'monument', zoom: 0, search_radius: 100, skip_existing_chunks: false }] }] }] }));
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
    const f = join(workDir, 'world', 'data', 'map_' + id + '.dat');
    const d0 = readNbt(gunzipSync(readFileSync(f))).data;
    const cx = d0.xCenter, cz = d0.zCenter; out.mapId = id; out.xCenter = cx; out.zCenter = cz; out.scale = d0.scale;
    // a flat stone platform under the map centre, loaded
    await C(`forceload add ${cx - 24} ${cz - 24} ${cx + 24} ${cz + 24}`); await sleep(3000);
    await C(`fill ${cx - 20} 100 ${cz - 20} ${cx + 20} 100 ${cz + 20} minecraft:stone`);
    await C(`fill ${cx - 20} 101 ${cz - 20} ${cx + 20} 106 ${cz + 20} minecraft:air`);
    bot = await connectFakePlayer({ port: server.port, name: 'mm0', confirmTeleports: true });
    await sleep(4000);
    await C('gamemode survival mm0');
    await C(`tp mm0 ${cx + 0.5} 101 ${cz + 0.5}`); await sleep(800);
    await C(`item replace entity mm0 weapon.mainhand from block -96 100 832 container.0`);
    await C('data get entity mm0 SelectedItem');
    // banners
    for (const b of BANNERS) {
      await C(`setblock ${cx + b.dx} 101 ${cz + b.dz} minecraft:${b.color}_banner${b.name ? `{CustomName:'{"text":"${b.name}"}'}` : ''}`);
      await C(`tp mm0 ${cx + b.dx + 0.5} 101 ${cz + b.dz + 2.5}`); await sleep(600);
      bot.useOnBlock(cx + b.dx, 101, cz + b.dz, 1); await sleep(600);
    }
    // toggle the first banner off again
    { const b = BANNERS[0]; await C(`tp mm0 ${cx + b.dx + 0.5} 101 ${cz + b.dz + 2.5}`); await sleep(600); bot.useOnBlock(cx + b.dx, 101, cz + b.dz, 1); await sleep(600); }
    // frames
    for (const fr of FRAMES) {
      await C(`summon minecraft:item_frame ${cx + fr.dx} 102 ${cz + fr.dz} {Facing:${{ down: 0, up: 1, north: 2, south: 3, west: 4, east: 5 }[fr.facing]}b,Item:{id:"minecraft:filled_map",Count:1b,tag:{map:${id}}}}`);
    }
    await C(`tp mm0 ${cx + 0.5} 101 ${cz + 0.5}`);
    await sleep(3000);
    await C('save-all flush'); await sleep(1500);
    const d = readNbt(gunzipSync(readFileSync(f))).data;
    out.banners = d.banners; out.frames = d.frames; out.locked = !!d.locked;
  } finally { try { bot && bot.close(); } catch {} await server.stop(); rmSync(workDir, { recursive: true, force: true }); }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('runmapmark.mjs')) {
  const r = await runMapMarkers();
  const o = process.argv.indexOf('--out'); if (o > 0) writeFileSync(process.argv[o + 1], JSON.stringify(r));
  console.log(JSON.stringify(r, null, 1));
}
