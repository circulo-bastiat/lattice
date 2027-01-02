#!/usr/bin/env node
// runmaplocked.mjs -- #14279 (part of #13616): SERVER side of the map lane's LOCKED-copy part. Real 1.18.2 server; a growbot player makes a filled map,
// opens a cartography table, shift-clicks the map and a glass pane in, shift-clicks the output out (CartographyTableScreenHandler -> map_to_lock ->
// FilledMapItem.onCraft -> copyMap). Rows: { salt, srcId, copyId, src:{locked,scale,xCenter,zCenter,sha}, copy:{...} } read from map_N.dat.
//   node tools/referee/runmaplocked.mjs --salts 0,1
import { mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { startServer } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { readNbt } from './runmap.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const lockSpot = (salt) => ({ x: 300 * salt + 5, y: 70, z: 7 * salt });
export async function runLockedSalts(salts) {
  const workDir = join(process.env.MCLITE_MAP_WORKDIR || tmpdir(), 'mclite-runmaplocked-' + process.pid);
  rmSync(workDir, { recursive: true, force: true }); mkdirSync(workDir, { recursive: true });
  const server = await startServer({ workDir, xmx: '1536M', properties: { 'level-type': 'default', 'generator-settings': null, 'level-seed': '14279', 'generate-structures': 'false', 'spawn-protection': 0 } });
  const rows = []; let rcon, bot, loop;
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 40) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    await C('gamerule doMobSpawning false');
    bot = await connectFakePlayer({ port: server.port, name: 'ml0', confirmTeleports: true });
    await sleep(1500);
    let at = [0, 80, 0];
    loop = setInterval(() => { if (!bot.closed) bot.sendPos(at[0] + 0.5, at[1], at[2] + 0.5, true); }, 50);
    for (const s of salts) {
      const f = lockSpot(s);
      await C(`forceload add ${f.x} ${f.z}`);
      await C(`fill ${f.x - 3} 69 ${f.z - 3} ${f.x + 3} 73 ${f.z + 3} minecraft:air`);
      await C(`fill ${f.x - 3} 69 ${f.z - 3} ${f.x + 3} 69 ${f.z + 3} minecraft:stone`);
      await C(`setblock ${f.x} 70 ${f.z + 2} minecraft:cartography_table`);
      at = [f.x, 70, f.z]; await C(`tp ml0 ${f.x + 0.5} 70 ${f.z + 0.5}`); await sleep(1200);
      await C('clear ml0'); await C('give ml0 minecraft:map 1'); await sleep(300);
      bot.useItem(0); await sleep(1500);
      const inv = await C('data get entity ml0 Inventory'); const mm = /map:\s*(\d+)/.exec(inv); const srcId = mm ? +mm[1] : null;
      await C('give ml0 minecraft:glass_pane 1'); await sleep(300);
      bot.useOnBlock(f.x, 70, f.z + 2, 1); await sleep(1000);   // open the table (window id 1)
      const inv1 = await C('data get entity ml0 Inventory');
      const slotOf = (id) => { const m = new RegExp('Slot: (\\d+)b, id: "minecraft:' + id + '"').exec(inv1); return m ? +m[1] : null; };
      const wid = (salts.indexOf(s) % 100) + 1, sm = slotOf('filled_map'), sp = slotOf('glass_pane');   // each openMenu bumps the sync id
      const win = (n) => (n < 9 ? 30 + n : n - 6);   // player inventory slot -> cartography window slot
      bot.clickWindow(wid, win(sm), 1); await sleep(300);   // the map -> slot 0
      bot.clickWindow(wid, win(sp), 1); await sleep(300);   // the pane -> slot 1
      bot.clickWindow(wid, 2, 1); await sleep(800);    // output -> inventory
      const inv2 = await C('data get entity ml0 Inventory');
      const ids = [...inv2.matchAll(/map:\s*(\d+)/g)].map((m) => +m[1]);
      rows.push({ salt: s, srcId, ids, inv: inv2.slice(0, 300) });
    }
    await C('save-all flush'); await sleep(1500);
    const rd = (id) => { const fp = join(workDir, 'world', 'data', 'map_' + id + '.dat'); if (!existsSync(fp)) return null; const d = readNbt(gunzipSync(readFileSync(fp))).data; return { locked: d.locked, scale: d.scale, xCenter: d.xCenter, zCenter: d.zCenter, sha: createHash('sha1').update(Buffer.from(d.colors)).digest('hex').slice(0, 12) }; };
    for (const r of rows) { r.copyId = r.ids.find((i) => i !== r.srcId) ?? null; r.src = rd(r.srcId); r.copy = r.copyId == null ? null : rd(r.copyId); }
  } finally { clearInterval(loop); try { bot && bot.close(); } catch (e) { /* gone */ } try { rcon && rcon.close(); } catch (e) { /* gone */ } await server.stop(); rmSync(workDir, { recursive: true, force: true }); }
  return rows;
}
if (process.argv[1] && process.argv[1].endsWith('runmaplocked.mjs')) {
  const i = process.argv.indexOf('--salts');
  for (const r of await runLockedSalts((i < 0 ? '0,1' : process.argv[i + 1]).split(',').map(Number))) console.log(JSON.stringify(r));
}
