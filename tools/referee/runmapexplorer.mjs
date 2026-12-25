#!/usr/bin/env node
// runmapexplorer.mjs -- #13616: the SERVER side of the CARTOGRAPHER EXPLORER MAP lane. One real 1.18.2 server on a seeded default world; per probe position a
// NoAI cartographer is summoned at level 2 (ocean explorer map, SellMapFactory monument) and level 3 (woodland explorer map, mansion). Reading its Offers
// (`data get entity`) runs fillRecipes -> SellMapFactory.create -> ServerWorld.locateStructure(tag, villagerPos, 100, true) -> FilledMapItem.createMap(scale 2),
// so each offer's map item (tag.map, Decorations[], display.MapColor) and the map_N.dat (xCenter/zCenter/scale/locked) are the real answer.
//   node tools/referee/runmapexplorer.mjs [--out f.json]
import { writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { startServer } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { readNbt } from './runmap.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const POS = [[0, 0], [1500, -900], [-2400, 1800], [700, 3100], [-3500, -3300], [5200, 400]];
export async function runMapExplorer({ seed = 14279 } = {}) {
  const workDir = join(process.env.MCLITE_MAP_WORKDIR || tmpdir(), 'mclite-runmapexp-' + process.pid);
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(join(workDir, 'world'), { recursive: true });
  const server = await startServer({ workDir, xmx: '1536M', properties: { 'level-type': 'default', 'generator-settings': null, 'level-seed': String(seed), 'generate-structures': 'true', 'spawn-protection': 0 } });
  const rows = [];
  try {
    let rcon;
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 40) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    await C('gamerule doMobSpawning false');
    let n = 0;
    for (const [x, z] of POS) for (const level of [2, 3]) {
      await C(`forceload add ${x} ${z}`);
      const tag = 'e' + (n++);
      let q = '';
      for (let w = 0; w < 120; w++) { await sleep(500); q = await C(`setblock ${x} 100 ${z} minecraft:stone`); if (/Changed|Could not set/i.test(q)) break; }
      await sleep(1500);
      for (let w = 0; w < 60; w++) { await sleep(500); q = await C(`summon villager ${x} 120 ${z} {NoAI:1b,Invulnerable:1b,Tags:["${tag}"],VillagerData:{profession:"minecraft:cartographer",level:${level},type:"minecraft:plains"}}`); if (/Summoned/i.test(q)) break; }
      let o = '';
      for (let w = 0; w < 20; w++) { await sleep(500); o = await C(`data get entity @e[tag=${tag},limit=1] Offers`); if (!/No entity/.test(o)) break; }
      rows.push({ x, z, level, offers: o });
    }
    await C('save-all flush'); await sleep(1500);
    for (const r of rows) {
      r.maps = [];
      for (const m of r.offers.matchAll(/sell:\s*\{id:\s*"minecraft:filled_map"(.*?)\},\s*(?:uses|rewardExp|xp|buy|maxUses|demand|priceMultiplier|specialPrice)/gs)) {
        const t = m[1], id = /\bmap:\s*(\d+)/.exec(t);
        if (!id) continue;
        const f = join(workDir, 'world', 'data', 'map_' + id[1] + '.dat');
        const d = existsSync(f) ? readNbt(gunzipSync(readFileSync(f))).data : null;
        const dec = /Decorations:\s*\[\{(.*?)\}\]/s.exec(t);
        r.maps.push({ id: +id[1], raw: t.slice(0, 400), dec: dec && dec[1], color: +((/MapColor:\s*(-?\d+)/.exec(t) || [])[1] ?? NaN), name: (/Name:\s*'(.*?)'/.exec(t) || [])[1] || null,
          data: d && { scale: d.scale, xCenter: d.xCenter, zCenter: d.zCenter, locked: !!d.locked, unlimitedTracking: !!d.unlimitedTracking, trackingPosition: !!d.trackingPosition, dimension: d.dimension, nonzero: d.colors.reduce((k, b) => k + (b ? 1 : 0), 0) } });
      }
    }
  } finally { await server.stop(); rmSync(workDir, { recursive: true, force: true }); }
  return rows;
}
if (process.argv[1] && process.argv[1].endsWith('runmapexplorer.mjs')) {
  const rows = await runMapExplorer();
  const o = process.argv.indexOf('--out'); if (o > 0) writeFileSync(process.argv[o + 1], JSON.stringify(rows));
  for (const r of rows) console.log(JSON.stringify({ x: r.x, z: r.z, level: r.level, maps: r.maps, off: r.maps.length ? undefined : r.offers.slice(0, 500) }));
}
