#!/usr/bin/env node
// #13574 (slice 8): the REAL 1.18.2 server loads engine-written entities (entities/r.0.0.mca: a tamed wolf + a villager with trades) and
// reports the same data; then the server saves a cow it made and NS.WorldExport.import reads it from entities/. Breaks its own expectations.
import './referee/lockstep/jdk.mjs';
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadEngine } from './loadsrc.mjs';
import { startServer } from './referee/server.mjs';
import { connectRcon } from './referee/rcon.mjs';

const M = loadEngine({ extra: ['02n_nbt.js', '16bs_region.js', '16bl_leveldat.js', '16bc_chunkser.js', '16bw_worldexport.js'], dom: false });
const N = M.Nbt, S = M.ChunkSerializer;
const wolf = S.entity({ type: 'wolf', pos: [2.5, 1, 2.5], uuid: '12345678-9abc-def0-8123-456789abcde1', health: 20, attributes: [{ name: 'generic.max_health', base: 20 }], owner: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', sitting: true, collarColor: 3, age: 0, onGround: true });
const vil = S.entity({ type: 'villager', pos: [6.5, 1, 6.5], uuid: '12345678-9abc-def0-8123-456789abcde2', health: 20, attributes: [], villagerData: { type: 'snow', profession: 'librarian', level: 3 }, xp: 25, foodLevel: 2, lastRestock: 24000, restocksToday: 1,
  offers: [{ buy: { n: 'paper', c: 24 }, sell: { n: 'emerald', c: 1 }, maxUses: 16, xp: 2, priceMultiplier: 0.05, uses: 3 }] });
const cells = new Array(4096).fill(0);
const stone = M.Reg.realFirst[M.Reg.names.indexOf('stone')] + M.Reg.defaultState[M.Reg.names.indexOf('stone')];
for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) cells[z * 16 + x] = stone;
const sec = S.section(0, cells, new Array(64).fill(0), ['minecraft:plains']);
const files = M.WorldExport.export({ level: { seed: 42, levelName: 'interop', spawnX: 8, spawnY: 2, spawnZ: 8 }, chunks: [{ x: 0, z: 0, nbt: S.chunk({ x: 0, z: 0, sections: [sec], blockEntities: [], time: 1 }) }], entities: [{ x: 0, z: 0, list: [wolf, vil] }] });
const dir = join(tmpdir(), 'mclite-saveent-' + process.pid);
rmSync(dir, { recursive: true, force: true });
mkdirSync(join(dir, 'world', 'region'), { recursive: true }); mkdirSync(join(dir, 'world', 'entities'), { recursive: true });
files.forEach((b, p) => writeFileSync(join(dir, 'world', p), b));

const srv = await startServer({ workDir: dir, properties: { 'level-type': 'minecraft\\:normal', 'generator-settings': null, 'spawn-monsters': 'false' } });
let rc;
for (let a = 1; ; a++) { try { rc = await connectRcon({ port: srv.rconPort, password: srv.rconPassword }); break; } catch (e) { if (a >= 20) { await srv.stop(); throw e; } await new Promise((r) => setTimeout(r, 500)); } }
const cmd = (c) => rc.command(c);
const got = {};
try {
  await cmd('forceload add 0 0');
  await new Promise((r) => setTimeout(r, 1500));
  got.wolf = await cmd('data get entity 12345678-9abc-def0-8123-456789abcde1');
  got.vil = await cmd('data get entity 12345678-9abc-def0-8123-456789abcde2');
  await cmd('summon minecraft:cow 12.5 1 12.5 {NoAI:1b,CustomName:\'"moo"\'}');
  await cmd('save-all flush');
} finally { rc.close(); await srv.stop(); }
const log = existsSync(join(dir, 'logs', 'latest.log')) ? readFileSync(join(dir, 'logs', 'latest.log'), 'utf8') : '';
const back = new Map();
for (const p of ['level.dat', 'region/r.0.0.mca', 'entities/r.0.0.mca']) { const f = join(dir, 'world', p); if (existsSync(f)) back.set(p, new Uint8Array(readFileSync(f))); }
rmSync(dir, { recursive: true, force: true });

function verify(g, e) {
  const f = [];
  if (!g.wolf.includes('Sitting: 1b') || !g.wolf.includes('CollarColor: ' + e.collar + 'b')) f.push('wolf ' + g.wolf.slice(0, 200));
  if (!g.vil.includes('profession: "minecraft:librarian"') || !g.vil.includes('level: ' + e.level) || !g.vil.includes('type: "minecraft:snow"') || !g.vil.includes('maxUses: 16') || !g.vil.includes('Xp: 25')) f.push('villager ' + g.vil.slice(0, 200));
  return f;
}
const fails = verify(got, { collar: 3, level: 3 });
if (/Failed to load|Exception|DataFixer|Failed to read|Couldn't load/.test(log)) fails.push('server log: ' + (log.match(/.*(Failed to load|Exception|Failed to read|Couldn't load).*/) || [''])[0]);
const w = M.WorldExport.import(back), ec = w.entities.get('0,0');
const list = ec && N.get(ec, 'Entities').value;
if (!list || !list.some((x) => N.get(x, 'id').value === 'minecraft:cow')) fails.push('server cow not read from entities/ by the engine');
if (fails.length) { console.log('FAIL: ' + fails.join('; ')); process.exit(1); }
let caught = 0;
for (const m of [{ collar: 4, level: 3 }, { collar: 3, level: 2 }]) if (verify(got, m).length) caught++;
if (verify({ ...got, wolf: got.wolf.replace('Sitting: 1b', 'Sitting: 0b') }, { collar: 3, level: 3 }).length) caught++;
if (verify({ ...got, vil: got.vil.replace('maxUses: 16', 'maxUses: 15') }, { collar: 3, level: 3 }).length) caught++;
if (caught !== 4) { console.log('FAIL: only ' + caught + '/4 breaks caught'); process.exit(1); }
console.log('server loads wolf+villager: 0 fails, ' + caught + ' breaks caught');
