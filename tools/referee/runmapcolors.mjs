#!/usr/bin/env node
// runmapcolors.mjs -- #13616: SERVER side of the held-map lane. A real 1.18.2 server on a flat world; the scene (lockstep/mapcolorsscene.mjs) is built
// with fill commands; blank unlocked maps (scale 0/1/2, centre 0,0) are written to world/data before start; a fake player holds each in its main hand
// for ~4 s of ticks (FilledMapItem.inventoryTick -> updateColors); map_N.dat is read back.  rows: [{id, scale, colors(base64)}]
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync, gunzipSync } from 'node:zlib';
import { startServer } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { readNbt } from './runmap.mjs';
import { commands, MAPS, BOT } from './lockstep/mapcolorsscene.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nm = (n) => { const b = Buffer.from(n); const l = Buffer.alloc(2); l.writeUInt16BE(b.length); return Buffer.concat([l, b]); };
const tag = (t, name, payload) => Buffer.concat([Buffer.from([t]), nm(name), payload]);
const i32 = (v) => { const b = Buffer.alloc(4); b.writeInt32BE(v); return b; };
const blankMap = (scale) => gzipSync(Buffer.concat([Buffer.from([10]), nm(''),
  tag(3, 'DataVersion', i32(2975)),
  tag(10, 'data', Buffer.concat([tag(1, 'scale', Buffer.from([scale])), tag(8, 'dimension', Buffer.concat([nm('minecraft:overworld')])), tag(1, 'trackingPosition', Buffer.from([0])), tag(1, 'unlimitedTracking', Buffer.from([0])), tag(1, 'locked', Buffer.from([0])),
    tag(3, 'xCenter', i32(0)), tag(3, 'zCenter', i32(0)), tag(7, 'colors', Buffer.concat([i32(16384), Buffer.alloc(16384)])), tag(9, 'banners', Buffer.concat([Buffer.from([10]), i32(0)])), tag(9, 'frames', Buffer.concat([Buffer.from([10]), i32(0)])), Buffer.from([0])])),
  Buffer.from([0])]));
export async function runMapColors({ seed = 13616, holdMs = 4500 } = {}) {
  const workDir = join(process.env.MCLITE_MAP_WORKDIR || tmpdir(), 'mclite-mapcolors-' + process.pid);
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(join(workDir, 'world', 'data'), { recursive: true });
  for (const m of MAPS) writeFileSync(join(workDir, 'world', 'data', `map_${m.id}.dat`), blankMap(m.scale));
  const server = await startServer({ workDir, xmx: '1536M', properties: { 'level-type': 'flat', 'generator-settings': null, 'level-seed': String(seed), 'generate-structures': 'false', 'spawn-protection': 0, 'spawn-monsters': 'false', 'spawn-animals': 'false' } });
  const rows = []; let bot, loop;
  try {
    let rcon;
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 40) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    for (const c of ['gamerule doDaylightCycle false', 'gamerule doMobSpawning false', 'forceload add -80 -80 80 80']) await C(c);
    await sleep(2500);
    for (const c of commands()) { const q = await C(c); if (!/Successfully|Changed|No blocks were filled/i.test(q)) throw new Error('scene: ' + c + ' -> ' + q); }
    bot = await connectFakePlayer({ port: server.port, name: 'mapbot', confirmTeleports: true });
    await sleep(1000);
    await C('gamemode survival mapbot');
    await C(`tp mapbot ${BOT.x} ${BOT.y} ${BOT.z} 0 0`);
    loop = setInterval(() => { if (!bot.closed) bot.sendPos(BOT.x, BOT.y, BOT.z, true); }, 50);
    await sleep(1500);
    for (const m of MAPS) {
      await C('clear mapbot');
      await C(`give mapbot minecraft:filled_map{map:${m.id}} 1`);
      await sleep(holdMs);
      await C('save-all flush'); await sleep(1500);
      const d = readNbt(gunzipSync(readFileSync(join(workDir, 'world', 'data', `map_${m.id}.dat`)))).data;
      rows.push({ id: m.id, scale: d.scale, locked: !!d.locked, nonzero: d.colors.reduce((n, b) => n + (b ? 1 : 0), 0), colors: Buffer.from(d.colors).toString('base64') });
    }
  } finally { clearInterval(loop); try { bot && bot.close(); } catch { /* ignore */ } await server.stop(); rmSync(workDir, { recursive: true, force: true }); }
  return rows;
}
if (process.argv[1] && process.argv[1].endsWith('runmapcolors.mjs')) { const rows = await runMapColors(); for (const r of rows) console.log(JSON.stringify({ ...r, colors: undefined })); }
