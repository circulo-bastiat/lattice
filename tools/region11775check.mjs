#!/usr/bin/env node
// #11775: net/minecraft/world/storage (16bs_region.js): SectorMap, ChunkStreamVersion, RegionFile, RegionBasedStorage,
// StorageIoWorker, VersionedChunkStorage, ChunkDataList/Access, EntityChunkDataAccess. Reached from Save.anvilStorage.
import { loadEngine } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ extra: ['02n_nbt.js', '16bs_region.js'], dom: false, ...(patch ? { patch } : {}) });
  const R = M.RegionStore, N = M.Nbt, f = [], chk = (c, m) => { if (!c) f.push(m); };
  const sm = new R.SectorMap(); sm.allocate(0, 2);
  chk(sm.allocate(3) === 2 && sm.allocate(1) === 5 && (sm.free(2, 3), sm.allocate(2) === 2), 'sector map first fit');
  const sm2 = new R.SectorMap(); sm2.allocate(0, 2); sm2.allocate(4, 2);
  chk(sm2.allocate(2) === 2 && sm2.allocate(1) === 6, 'sector map gap fit');
  chk(R.ChunkStreamVersion.get(2) === R.ChunkStreamVersion.DEFLATE && !R.ChunkStreamVersion.exists(4) && R.ChunkStreamVersion.GZIP.getId() === 1, 'stream versions');
  const data = Uint8Array.from({ length: 70000 }, (_, i) => i * 7 & 255);
  for (const v of [1, 2, 3]) { const V = R.ChunkStreamVersion.get(v); const w = V.wrap(data); const b = V.unwrap(w); chk(b.length === data.length && b.every((x, i) => x === data[i]), 'wrap roundtrip v' + v); }
  const tag = (n) => { const c = N.compound(); N.put(c, 'DataVersion', N.int(2975)); N.put(c, 'n', N.int(n)); N.put(c, 'pad', N.byteArray(new Array(n).fill(5))); return c; };
  const dir = new Map(), st = new R.RegionBasedStorage(dir), p = { x: 33, z: -1 };
  st.write(p, tag(10));
  chk(dir.has('r.1.-1.mca') && dir.get('r.1.-1.mca').length > 8192, 'region file named and sized');
  chk(N.intValue(N.get(st.getTagAt(p), 'n')) === 10 && st.getTagAt({ x: 34, z: -1 }) === null, 'write/read, missing chunk null');
  st.write(p, tag(20)); chk(N.intValue(N.get(st.getTagAt(p), 'n')) === 20, 'overwrite');
  st.write({ x: 34, z: -1 }, tag(30)); st.close();
  const st2 = new R.RegionBasedStorage(dir);
  chk(N.intValue(N.get(st2.getTagAt({ x: 34, z: -1 }), 'n')) === 30 && dir.get('r.1.-1.mca').length % 4096 === 0, 'reopen from bytes, sector aligned');
  const big = tag(1200000); st2.write({ x: 40, z: -1 }, big);
  chk(dir.has('c.40.-1.mcc') && N.get(st2.getTagAt({ x: 40, z: -1 }), 'pad').value.length === 1200000, 'oversized chunk goes external');
  st2.write({ x: 40, z: -1 }, tag(3)); chk(!dir.has('c.40.-1.mcc'), 'external removed when small again');
  st2.write(p, null); chk(st2.getTagAt(p) === null, 'delete chunk');
  st2.write({ x: 41, z: -1 }, tag(1200000)); st2.write({ x: 41, z: -1 }, null); chk(!dir.has('c.41.-1.mcc') && st2.getTagAt({ x: 41, z: -1 }) === null, 'delete removes external file');
  const rf = new R.RegionFile('r.1.-1.mca', dir);
  chk(rf.hasChunk({ x: 34, z: -1 }) && rf.isChunkValid({ x: 34, z: -1 }) && !rf.hasChunk(p), 'hasChunk/isChunkValid');
  const bad = new Map(); const hb = new Uint8Array(8192); new DataView(hb.buffer).setInt32(0, (1 << 8) | 1); bad.set('r.0.0.mca', hb);
  chk(new R.RegionFile('r.0.0.mca', bad).warnings.length === 1 && !new R.RegionFile('r.0.0.mca', bad).hasChunk({ x: 0, z: 0 }), 'header-overlap sector dropped');
  const vd = new Map(), vs = new R.VersionedChunkStorage(vd), t = tag(4);
  R.VersionedChunkStorage.saveContextToNbt(t, 'minecraft:overworld', 'minecraft:noise');
  chk(R.VersionedChunkStorage.getDataVersion(t) === 2975 && R.VersionedChunkStorage.getDataVersion(N.compound()) === -1 && N.get(t, '__context') !== null, 'versioned helpers');
  vs.setNbt({ x: 0, z: 0 }, t); chk(vs.getWorker().pending() === 1 && N.intValue(N.get(vs.getNbt({ x: 0, z: 0 }), 'n')) === 4, 'pending result read back');
  vs.completeAll(); chk(vs.getWorker().pending() === 0 && vd.has('r.0.0.mca'), 'completeAll flushes'); vs.close();
  const ed = new Map(), ea = new R.EntityChunkDataAccess(ed, (c) => N.intValue(N.get(c, 'id')), (e, c) => (N.put(c, 'id', N.int(e)), e !== 99));
  ea.writeChunkData(new R.ChunkDataList({ x: 2, z: 3 }, [7, 8, 99])); ea.awaitAll(true);
  const rd = ea.readChunkData({ x: 2, z: 3 });
  chk(rd.stream().join() === '7,8' && R.EntityChunkDataAccess.getChunkPos(ea.worker.getNbt({ x: 2, z: 3 })).z === 3, 'entity chunk data round trip');
  ea.writeChunkData(new R.ChunkDataList({ x: 2, z: 3 }, [])); ea.awaitAll(true);
  chk(ea.worker.getNbt({ x: 2, z: 3 }) === null && ea.readChunkData({ x: 2, z: 3 }).isEmpty(), 'empty list deletes the chunk');
  chk(R.ChunkDataAccess.methods.every((m) => typeof ea[m] === 'function') && typeof ea.scanChunk === 'function' && R.NbtScannable.methods[0] === 'scanChunk', 'interfaces implemented');
  chk(ea.readChunkData({ x: 9, z: 9 }).isEmpty(), 'empty chunk'); ea.close();
  return f;
}
const bad = trial(); if (bad.length) { console.log('FAIL', bad.join('; ')); process.exit(1); }
const brk = [
  ['SectorMap', (s) => s.replace('if (s === -1 || s - c >= n)', 'if (s === -1)')],
  ['gzip', (s) => s.replace('p = 10;', 'p = 11;')],
  ['external', (s) => s.replace('if (cnt >= 256)', 'if (cnt >= 100000)')],
  ['header', (s) => s.replace('if (o < 2)', 'if (o < 0)')],
  ['delete', (s) => s.replace('this.dir.delete(extName(p));', '')],
  ['entities', (s) => s.replace("if (list.isEmpty())", 'if (false)')],
  ['valid', (s) => s.replace('inner > 4096 * z', 'inner > 0')],
];
let caught = 0;
for (const [n, fn] of brk) {
  let r; try { r = trial((file, src) => file === '16bs_region.js' ? fn(src) : src); } catch (e) { r = ['threw']; }
  if (r.length) { caught++; console.log('  ✓ break caught: ' + n); } else console.log('NOT CAUGHT', n);
}
console.log(`region11775check: 22 assertions, ${bad.length} failures, ${caught} breaks caught`);
process.exit(caught === brk.length ? 0 : 1);
