#!/usr/bin/env node
// #13574 (slice 7): the REAL 1.18.2 server opens a world folder the engine wrote (NS.WorldExport: level.dat + region/r.0.0.mca) with no
// errors and reads back the same blocks + block entities (chest items, furnace, sign); then the reverse: the server saves a chest it made
// and NS.WorldExport.import reads it back with the same items. Expectation mutations prove the comparison can fail.
import './referee/lockstep/jdk.mjs';
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadEngine } from './loadsrc.mjs';
import { startServer } from './referee/server.mjs';
import { connectRcon } from './referee/rcon.mjs';

const M = loadEngine({ extra: ['02n_nbt.js', '16bs_region.js', '16bl_leveldat.js', '16bc_chunkser.js', '16bw_worldexport.js'], dom: false });
const N = M.Nbt, S = M.ChunkSerializer, R = M.Reg;
const st = (name) => { const b = R.names.indexOf(name); if (b < 0) throw new Error('no block ' + name); return R.realFirst[b] + R.defaultState[b]; };
const cells = new Array(4096).fill(0), at = (x, y, z) => y * 256 + z * 16 + x;
for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) cells[at(x, 0, z)] = st('stone');
cells[at(1, 1, 1)] = st('chest'); cells[at(3, 1, 1)] = st('furnace'); cells[at(5, 1, 1)] = st('oak_sign');
const sec = S.section(0, cells, new Array(64).fill(0), ['minecraft:plains']);
const bes = [
  S.blockEntity({ x: 1, y: 1, z: 1, type: 'chest', items: [{ n: 'diamond', c: 3 }, null, { n: 'diamond_pickaxe', d: 137 }] }),
  S.blockEntity({ x: 3, y: 1, z: 1, type: 'furnace', burnTime: 100, cookTime: 50, cookTimeTotal: 200, items: [{ n: 'iron_ore', c: 5 }, { n: 'coal', c: 2 }] }),
  S.blockEntity({ x: 5, y: 1, z: 1, type: 'sign', lines: ['hello', 'world', '', ''] }),
];
// level.dat comes from a Save-shaped payload through LevelDat.fromSave (#13812): seed, spawn, time, rules, border
const level = { ...M.LevelDat.fromSave({ seed64: '-123456789012', spawn: { x: 8, y: 2, z: 8, angle: 0 }, sky: { t: 6000 }, difficulty: 1,
  gameRules: { doDaylightCycle: false, keepInventory: true }, border: { BorderSize: 500, BorderCenterX: 0, BorderCenterZ: 0 } }), levelName: 'interop' };
const files = M.WorldExport.export({ level, chunks: [{ x: 0, z: 0, nbt: S.chunk({ x: 0, z: 0, sections: [sec], blockEntities: bes, time: 1 }) }] });

const dir = join(tmpdir(), 'mclite-saveinterop-' + process.pid);
rmSync(dir, { recursive: true, force: true });
mkdirSync(join(dir, 'world', 'region'), { recursive: true });
files.forEach((b, p) => writeFileSync(join(dir, 'world', p), b));

const srv = await startServer({ workDir: dir, properties: { 'level-type': 'minecraft\\:normal', 'generator-settings': null, 'spawn-monsters': 'false' } });
let rc;
for (let a = 1; ; a++) { try { rc = await connectRcon({ port: srv.rconPort, password: srv.rconPassword }); break; } catch (e) { if (a >= 20) { await srv.stop(); throw e; } await new Promise((r) => setTimeout(r, 500)); } }
const cmd = (c) => rc.command(c);
const got = {};
try {
  await cmd('forceload add 0 0');
  for (const [k, c] of Object.entries({
    chest: 'data get block 1 1 1 Items', furnace: 'data get block 3 1 1', sign: 'data get block 5 1 1 Text1',
    seed: 'seed', daytime: 'time query daytime', keepInv: 'gamerule keepInventory', daylight: 'gamerule doDaylightCycle', border: 'worldborder get', diff: 'difficulty',
    stone: 'execute if block 4 0 4 minecraft:stone', chestBlock: 'execute if block 1 1 1 minecraft:chest',
    furnaceBlock: 'execute if block 3 1 1 minecraft:furnace', signBlock: 'execute if block 5 1 1 minecraft:oak_sign',
  })) got[k] = await cmd(c);
  // the reverse: a chest the server made, saved by the server, read by the engine
  await cmd('setblock 9 1 9 minecraft:chest{Items:[{Slot:4b,id:"minecraft:emerald",Count:7b}]}');
  await cmd('save-all flush');
} finally { rc.close(); await srv.stop(); }
const log = existsSync(join(dir, 'logs', 'latest.log')) ? readFileSync(join(dir, 'logs', 'latest.log'), 'utf8') : '';
const back = new Map(); for (const p of ['level.dat', 'region/r.0.0.mca']) { const f = join(dir, 'world', p); if (existsSync(f)) back.set(p, new Uint8Array(readFileSync(f))); }
rmSync(dir, { recursive: true, force: true });

function verify(g, exp) {
  const f = [];
  if (!g.chest.includes('id: "minecraft:diamond"') || !g.chest.includes('Count: ' + exp.diamond + 'b') || !g.chest.includes('Damage: 137')) f.push('chest ' + g.chest);
  if (!g.furnace.includes('CookTimeTotal: 200s') || !g.furnace.includes('id: "minecraft:coal"')) f.push('furnace ' + g.furnace);
  if (!g.sign.includes(exp.sign)) f.push('sign ' + g.sign);
  for (const k of ['stone', 'chestBlock', 'furnaceBlock', 'signBlock']) if (!/Test passed/.test(g[k])) f.push(k + ' ' + g[k]);
  if (!g.seed.includes('-123456789012')) f.push('seed ' + g.seed);
  if (!g.daytime.includes(exp.day)) f.push('daytime ' + g.daytime);
  if (!g.keepInv.includes('true') || !g.daylight.includes('false')) f.push('rules ' + g.keepInv + g.daylight);
  if (!g.border.includes('500')) f.push('border ' + g.border);
  return f;
}
const exp = { diamond: 3, sign: 'hello', day: '6000' };
const fails = verify(got, exp);
if (/Failed to load|Exception|DataFixer|Failed to read|Couldn't load chunk/.test(log)) fails.push('server log has errors: ' + (log.match(/.*(Failed to load|Exception|Failed to read|Couldn't load chunk).*/) || [''])[0]);
// reverse read
const w = M.WorldExport.import(back), ch = w.chunks.get('0,0');
if (!ch) fails.push('server wrote no chunk 0,0');
else {
  const be = N.get(ch, 'block_entities').value.find((b) => N.get(b, 'x').value === 9 && N.get(b, 'z').value === 9);
  const it = be && N.get(be, 'Items').value[0];
  if (!it || N.get(it, 'id').value !== 'minecraft:emerald' || N.get(it, 'Count').value !== 7 || N.get(it, 'Slot').value !== 4) fails.push('server chest not read back by the engine');
  if (N.get(ch, 'DataVersion').value !== S.DATA_VERSION) fails.push('server DataVersion ' + N.get(ch, 'DataVersion').value);
}
if (!w.levelDat || N.get(N.get(w.levelDat, 'Data'), 'DataVersion').value !== S.DATA_VERSION) fails.push('server level.dat DataVersion');
if (fails.length) { console.log('FAIL: ' + fails.join('; ')); process.exit(1); }
const muts = [{ ...exp, day: '7000' }, { diamond: 4, sign: 'hello' }, { diamond: 3, sign: 'bye' }, { diamond: 2, sign: 'hello' }];
let caught = 0;
for (const m of muts) if (verify(got, m).length) caught++;
const bad = { ...got, stone: 'Test failed' }; if (verify(bad, exp).length) caught++;
const bad2 = { ...got, furnace: got.furnace.replace('CookTimeTotal: 200s', 'CookTimeTotal: 201s') }; if (verify(bad2, exp).length) caught++;
if (caught !== 6) { console.log('FAIL: only ' + caught + '/6 breaks caught'); process.exit(1); }
console.log('real server opens engine world: 0 failures, ' + caught + ' breaks caught');
