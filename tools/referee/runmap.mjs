#!/usr/bin/env node
// runmap.mjs -- #14279 (part of #13616): the SERVER side of the map lane. Starts the real 1.18.2 server on a seeded default world, writes a
// datapack with exploration_map loot tables (destination mansion|monument, zoom 0-4, decoration), `loot spawn`s each at a salt-dependent
// position, saves, and reads world/data/map_N.dat (gzip NBT) back. Output rows have the SAME shape as maplane.mjs's engine rows:
//   { salt, kind, scale, xCenter, zCenter, locked, unlimitedTracking, trackingPosition, decorations:[{type,x,z,rot,id}], colorsLen, nonzero, sha }
//   node tools/referee/runmap.mjs --salts 0,1,2 [--out file.json]      (MCLITE_JARS=<dir with 1.18.2/server.jar> if the jar is not under ./jars)
import { writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { startServer } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { saltPos, KINDS, mapKind } from './lockstep/maplane.mjs';

// minimal NBT reader (big-endian, named root) -> plain JS; byte arrays stay Buffers, long arrays/longs become BigInt arrays/BigInt
export function readNbt(buf) {
  let p = 0;
  const rd = {
    1: () => buf.readInt8(p++), 2: () => { const v = buf.readInt16BE(p); p += 2; return v; }, 3: () => { const v = buf.readInt32BE(p); p += 4; return v; },
    4: () => { const v = buf.readBigInt64BE(p); p += 8; return v; }, 5: () => { const v = buf.readFloatBE(p); p += 4; return v; }, 6: () => { const v = buf.readDoubleBE(p); p += 8; return v; },
    7: () => { const n = buf.readInt32BE(p); p += 4; const b = buf.subarray(p, p + n); p += n; return b; },
    8: () => { const n = buf.readUInt16BE(p); p += 2; const s = buf.toString('utf8', p, p + n); p += n; return s; },
    9: () => { const t = buf[p++], n = buf.readInt32BE(p); p += 4; return Array.from({ length: n }, () => rd[t]()); },
    10: () => { const o = {}; for (;;) { const t = buf[p++]; if (t === 0) return o; const k = rd[8](); o[k] = rd[t](); } },
    11: () => { const n = buf.readInt32BE(p); p += 4; return Array.from({ length: n }, () => rd[3]()); },
    12: () => { const n = buf.readInt32BE(p); p += 4; return Array.from({ length: n }, () => rd[4]()); },
  };
  if (buf[p++] !== 10) throw new Error('nbt: root is not a compound');
  rd[8]();
  return rd[10]();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function runMapSalts(salts, { seed = 14279 } = {}) {
  const workDir = join(process.env.MCLITE_MAP_WORKDIR || tmpdir(), 'mclite-runmap-' + process.pid);
  rmSync(workDir, { recursive: true, force: true });
  const dp = join(workDir, 'world', 'datapacks', 'mclitemap'), ld = join(dp, 'data', 'mclitemap', 'loot_tables');
  mkdirSync(ld, { recursive: true });
  writeFileSync(join(dp, 'pack.mcmeta'), JSON.stringify({ pack: { pack_format: 9, description: 'mclite map lane' } }));
  const need = new Map();
  for (const s of salts) { const m = mapKind(s); need.set(m.kind + '_' + m.scale, m); }
  for (const [id, m] of need) writeFileSync(join(ld, id + '.json'), JSON.stringify({ pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:map', functions: [{ function: 'minecraft:exploration_map', destination: KINDS[m.kind].dest, decoration: KINDS[m.kind].decoration, zoom: m.scale, search_radius: 100, skip_existing_chunks: false }] }] }] }));
  const server = await startServer({ workDir, xmx: '1536M', properties: { 'level-type': 'default', 'generator-settings': null, 'level-seed': String(seed), 'generate-structures': 'true', 'spawn-protection': 0 } });
  const rows = [];
  try {
    let rcon;
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 40) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    for (const s of salts) {
      const m = mapKind(s), { x, z } = saltPos(s);
      await C(`forceload add ${x} ${z}`);
      for (let w = 0, q = ''; w < 60; w++) { await sleep(500); q = await C(`setblock ${x} 100 ${z} minecraft:chest`); if (/Changed/i.test(q)) break; if (w === 59) throw new Error('setblock: ' + q); }
      const r = await C(`loot replace block ${x} 100 ${z} container.0 loot mclitemap:${m.kind}_${m.scale}`);
      const d = await C(`data get block ${x} 100 ${z} Items`);
      const id = /map:\s*(\d+)/.exec(d);
      const dec = await C(`data get block ${x} 100 ${z} Items[0].tag.Decorations`);
      const dm = /type:\s*(-?\d+)b?.*?x:\s*(-?[\d.]+)d?.*?z:\s*(-?[\d.]+)d?|x:\s*(-?[\d.]+)d?.*?z:\s*(-?[\d.]+)d?.*?type:\s*(-?\d+)/.exec(dec);
      const T = (o) => ({ type: +o[0], x: +o[1], z: +o[2], rot: +((/rot:\s*(-?[\d.]+)/.exec(dec) || [])[1] ?? NaN) });
      rows.push({ salt: s, kind: m.kind, scale: m.scale, pos: { x, z }, mapId: id ? +id[1] : null, decoration: dm ? (dm[1] != null ? T([dm[1], dm[2], dm[3]]) : T([dm[6], dm[4], dm[5]])) : null, decRaw: dec.slice(0, 200), lootReply: r.slice(0, 120), item: d.slice(0, 300) });
    }
    await C('save-all flush'); await sleep(1500);
    for (const r of rows) {
      const f = join(workDir, 'world', 'data', 'map_' + r.mapId + '.dat');
      if (r.mapId == null || !existsSync(f)) { r.missing = true; continue; }
      const d = readNbt(gunzipSync(readFileSync(f))).data;
      r.xCenter = d.xCenter; r.zCenter = d.zCenter; r.dimension = d.dimension; r.locked = !!d.locked; r.unlimitedTracking = !!d.unlimitedTracking; r.trackingPosition = !!d.trackingPosition;
      r.banners = d.banners; r.frames = d.frames; r.colorsLen = d.colors.length; r.nonzero = d.colors.reduce((n, b) => n + (b ? 1 : 0), 0);
      r.scaleNbt = d.scale; r.colors = Buffer.from(d.colors).toString('base64');
    }
  } finally { await server.stop(); rmSync(workDir, { recursive: true, force: true }); }
  return rows;
}
if (process.argv[1] && process.argv[1].endsWith('runmap.mjs')) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
  const salts = arg('--salts', '0,1').split(',').map(Number);
  const rows = await runMapSalts(salts);
  const out = arg('--out', null); if (out) writeFileSync(out, JSON.stringify(rows));
  for (const r of rows) console.log(JSON.stringify({ ...r, colors: undefined, item: r.missing ? r.item : undefined }));
}
