// NS.WorldExport (#13574 slice 6): the on-disk layout of a vanilla 1.18.2 world folder as a Map(path -> bytes):
//   level.dat (gzip, LevelDat.toBytes) + region/r.X.Z.mca (Anvil, one chunk compound per ChunkSerializer.chunk).
// export(p) -> Map; import(files) -> { levelDat: root compound, chunks: Map("x,z" -> chunk compound) }. Needs 16bs_region, 16bl_leveldat.
(function (NS) {
  'use strict';
  var W = NS.WorldExport = {}, R = NS.RegionStore, N = NS.Nbt;
  // p: { level: LevelDat params, chunks: [{x, z, nbt}] }
  W.export = function (p) {
    var dir = new Map(), st = new R.VersionedChunkStorage(dir), out = new Map();
    (p.chunks || []).forEach(function (c) { st.setNbt({ x: c.x, z: c.z }, c.nbt); });
    st.completeAll(); st.close();
    // entities/r.X.Z.mca: one compound per chunk {DataVersion, Position:[I x,z], Entities:[...]} (EntityStorage / EntityChunk)
    var ed = new Map(), es = new R.VersionedChunkStorage(ed);
    (p.entities || []).forEach(function (e) {
      var t = N.compound();
      N.put(t, 'DataVersion', N.int(NS.ChunkSerializer.DATA_VERSION));
      N.put(t, 'Position', N.intArray([e.x, e.z]));
      N.put(t, 'Entities', N.list(e.list));
      es.setNbt({ x: e.x, z: e.z }, t);
    });
    es.completeAll(); es.close();
    ed.forEach(function (bytes, name) { out.set('entities/' + name, bytes); });
    out.set('level.dat', NS.LevelDat.toBytes(p.level || {}));
    dir.forEach(function (bytes, name) { out.set('region/' + name, bytes); });
    return out;
  };
  W.import = function (files) {
    var r = { levelDat: null, chunks: new Map(), entities: new Map() }, dir = new Map(), names = [];
    var ld = files.get('level.dat');
    if (ld) r.levelDat = N.read(R.ChunkStreamVersion.GZIP.unwrap(ld));
    files.forEach(function (bytes, path) { var m = /^region\/(r\.-?\d+\.-?\d+\.mca)$/.exec(path); if (m) { dir.set(m[1], bytes); names.push(m[1]); } });
    var st = new R.VersionedChunkStorage(dir);
    names.forEach(function (n) {
      var m = /^r\.(-?\d+)\.(-?\d+)\.mca$/.exec(n), rx = +m[1], rz = +m[2], x, z, t;
      for (x = 0; x < 32; x++) for (z = 0; z < 32; z++) { t = st.getNbt({ x: rx * 32 + x, z: rz * 32 + z }); if (t) r.chunks.set((rx * 32 + x) + ',' + (rz * 32 + z), t); }
    });
    var ed = new Map(), en = [];
    files.forEach(function (bytes, path) { var m = /^entities\/(r\.-?\d+\.-?\d+\.mca)$/.exec(path); if (m) { ed.set(m[1], bytes); en.push(m[1]); } });
    var es = new R.VersionedChunkStorage(ed);
    en.forEach(function (n) {
      var m = /^r\.(-?\d+)\.(-?\d+)\.mca$/.exec(n), rx = +m[1], rz = +m[2], x, z, t;
      for (x = 0; x < 32; x++) for (z = 0; z < 32; z++) { t = es.getNbt({ x: rx * 32 + x, z: rz * 32 + z }); if (t) r.entities.set((rx * 32 + x) + ',' + (rz * 32 + z), t); }
    });
    return r;
  };
})(MCL);
