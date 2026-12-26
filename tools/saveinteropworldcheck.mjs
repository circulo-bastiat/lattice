#!/usr/bin/env node
// #13574 (slice 6): NS.WorldExport lays a world out as vanilla does (level.dat gzip + region/r.X.Z.mca, negative chunk coords map to
// the right region) and reads it back with identical chunk NBT and level.dat. Breaks its own source.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ extra: ['02n_nbt.js', '16bs_region.js', '16bl_leveldat.js', '16bc_chunkser.js', '16bw_worldexport.js'], dom: false, ...(patch ? { patch } : {}) });
  const f = [];
  try { run(M, f); } catch (e) { f.push('threw ' + e.message); }
  return f;
}
function run(M, f) {
  const N = M.Nbt, S = M.ChunkSerializer, W = M.WorldExport;
  const pos = [[0, 0], [-1, -1], [33, 5], [-40, 70], [31, 31]];
  const chunks = pos.map(([x, z], i) => { const c = S.chunk({ x, z, time: 100 + i, sections: [] }); return { x, z, nbt: c }; });
  const files = W.export({ level: { seed: 42, levelName: 'T', spawnX: 8, spawnZ: -8 }, chunks });
  const names = [...files.keys()].sort().join(',');
  if (names !== 'level.dat,region/r.-1.-1.mca,region/r.-2.2.mca,region/r.0.0.mca,region/r.1.0.mca') f.push('files ' + names);
  const ld = files.get('level.dat'); if (!ld || ld[0] !== 0x1f || ld[1] !== 0x8b) f.push('level.dat not gzip');
  const back = W.import(files);
  if (back.chunks.size !== pos.length) f.push('chunk count ' + back.chunks.size);
  chunks.forEach((c) => { const b = back.chunks.get(c.x + ',' + c.z); if (!b || !N.equals(b, c.nbt)) f.push('chunk differs ' + c.x + ',' + c.z); });
  const D = back.levelDat && N.get(back.levelDat, 'Data');
  if (!D || N.get(D, 'LevelName').value !== 'T' || N.get(D, 'WorldGenSettings').value.get('seed').value !== 42n || N.get(D, 'SpawnZ').value !== -8) f.push('level.dat fields');
  if (!N.equals(back.levelDat, M.LevelDat.build({ seed: 42, levelName: 'T', spawnX: 8, spawnZ: -8 }))) f.push('level.dat differs');
}
const base = trial();
if (base.length) { console.log('FAIL: ' + base.join('; ')); process.exit(1); }
const src = readFileSync(new URL('../src/16bw_worldexport.js', import.meta.url), 'utf8');
const muts = [["'region/' + name", "name"], ["{ x: c.x, z: c.z }", "{ x: c.x & 31, z: c.z & 31 }"], ["NS.LevelDat.toBytes(p.level || {})", "NS.LevelDat.toBytes({})"],
  ["rx * 32 + x, z: rz * 32 + z", "rx * 32 + x, z: rz * 32 + z + 1"], ["files.get('level.dat')", "files.get('level.dat2')"], ["out.set('level.dat'", "out.set('level.dta'"]];
let caught = 0;
for (const [a, b] of muts) { if (!src.includes(a)) { console.log('FAIL: mutation target gone: ' + a); process.exit(1); } const r = trial((n, s2) => n === '16bw_worldexport.js' ? s2.replace(a, b) : s2); if (r.length) caught++; else console.log('uncaught', a); }
if (caught !== muts.length) { console.log('FAIL: only ' + caught + '/' + muts.length + ' breaks caught'); process.exit(1); }
console.log('world export/import: 0 failures, ' + caught + ' breaks caught');
