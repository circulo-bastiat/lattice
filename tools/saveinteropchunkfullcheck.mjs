#!/usr/bin/env node
// #13574 (slice 3): NS.ChunkSerializer.chunk = the top-level compound of ChunkSerializer.serialize for a full LevelChunk: key set/order,
// DataVersion 2975, yPos -4, Status full, 24 PostProcessing lists, Heightmaps (POST_CARVER only, 9 bits -> 37 longs), Tick.toNbt keys. Breaks its own source.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ extra: ['02n_nbt.js', '16bc_chunkser.js'], dom: false, ...(patch ? { patch } : {}) });
  const f = [];
  try { run(M, f); } catch (e) { f.push('threw ' + e.message); }
  return f;
}
function run(M, f) {
  const N = M.Nbt, S = M.ChunkSerializer;
  const hm = new Array(256).fill(0).map((_, i) => i + 1);
  const c = S.chunk({ x: -3, z: 7, time: 12345, inhabited: 99, isLightOn: true, heightmaps: { WORLD_SURFACE: hm, MOTION_BLOCKING: hm, OCEAN_FLOOR_WG: hm },
    blockEntities: [N.compound()], blockTicks: [{ id: 'minecraft:stone', x: 1, y: 2, z: 3, t: 4, p: -1 }], fluidTicks: [] });
  const keys = [...c.value.keys()].join(',');
  if (keys !== 'DataVersion,xPos,yPos,zPos,LastUpdate,InhabitedTime,Status,sections,isLightOn,block_entities,block_ticks,fluid_ticks,PostProcessing,Heightmaps,structures') f.push('keys ' + keys);
  const g = (k) => N.get(c, k);
  if (g('DataVersion').value !== 2975 || g('xPos').value !== -3 || g('yPos').value !== -4 || g('zPos').value !== 7) f.push('ints');
  if (g('LastUpdate').type !== 4 || g('LastUpdate').value !== 12345n || g('InhabitedTime').value !== 99n) f.push('longs');
  if (g('Status').value !== 'full') f.push('status');
  if (g('isLightOn').type !== 1 || g('isLightOn').value !== 1) f.push('isLightOn byte');
  if (g('PostProcessing').value.length !== 24) f.push('postprocessing');
  const H = g('Heightmaps'), hk = [...H.value.keys()].join(',');
  if (hk !== 'WORLD_SURFACE,MOTION_BLOCKING') f.push('heightmaps ' + hk);
  const ws = N.get(H, 'WORLD_SURFACE').value;
  if (ws.length !== 37 || Number(ws[0] & 511n) !== 1 || Number((ws[0] >> 9n) & 511n) !== 2 || Number((ws[36] >> 27n) & 511n) !== 256) f.push('heightmap pack');
  const t = g('block_ticks').value[0], tk = [...t.value.keys()].join(',');
  if (tk !== 'i,x,y,z,t,p' || N.get(t, 'p').value !== -1 || N.get(t, 't').value !== 4 || N.get(t, 'i').value !== 'minecraft:stone') f.push('tick ' + tk);
  if (g('block_entities').value.length !== 1) f.push('block_entities');
  const st = g('structures');
  if (!N.get(st, 'starts') || !N.get(st, 'References')) f.push('structures');
  if (S.chunk({ x: 0, z: 0 }).value.has('isLightOn')) f.push('isLightOn should be absent');
}
const base = trial();
if (base.length) { console.log('FAIL: ' + base.join('; ')); process.exit(1); }
const src = readFileSync(new URL('../src/16bc_chunkser.js', import.meta.url), 'utf8');
const muts = [["CS.DATA_VERSION = 2975", "CS.DATA_VERSION = 2860"], ["N.int(minSec)", "N.int(0)"], ["N.string('full')", "N.string('empty')"],
  ["if (o.isLightOn) N.put(c, 'isLightOn', N.byte(1))", "N.put(c, 'isLightOn', N.byte(1))"], ["i < nsec", "i < 16"], ["CS.pack(h[k], 9)", "CS.pack(h[k], 8)"],
  ["WORLD_SURFACE: 1, OCEAN_FLOOR: 1", "WORLD_SURFACE: 1, OCEAN_FLOOR_WG: 1"], ["N.put(c, 't', N.int(t.t | 0)); N.put(c, 'p', N.int(t.p | 0));", "N.put(c, 'p', N.int(t.p | 0)); N.put(c, 't', N.int(t.t | 0));"],
  ["N.long(o.inhabited || 0)", "N.int(o.inhabited || 0)"]];
let caught = 0;
for (const [a, b] of muts) { if (!src.includes(a)) { console.log('FAIL: mutation target gone: ' + a); process.exit(1); } const r = trial((n, s2) => n === '16bc_chunkser.js' ? s2.replace(a, b) : s2); if (r.length) caught++; else console.log('uncaught', a); }
if (caught !== muts.length) { console.log('FAIL: only ' + caught + '/' + muts.length + ' breaks caught'); process.exit(1); }
console.log('full chunk compound: 0 failures, ' + caught + ' breaks caught');
