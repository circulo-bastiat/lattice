// NS.RegionStore: net/minecraft/world/storage (#11775), ported from .decomp 1.18.2. Cited classes (Yarn names, all in this file):
//   SectorMap, ChunkStreamVersion, RegionFile, RegionBasedStorage, StorageIoWorker, VersionedChunkStorage,
//   ChunkDataAccess, ChunkDataList, EntityChunkDataAccess, NbtScannable.
// file:// has no filesystem, so a "directory" is a Map(name -> Uint8Array) the caller persists (e.g. an Anvil export of a save).
// The byte layout is vanilla's Anvil: 8192-byte header (1024 offset<<8|count ints, 1024 timestamps), 4096-byte sectors, chunk =
// int length, byte version, payload; chunks of 256+ sectors go to an external c.X.Z.mcc file. Writes use STORED deflate blocks
// (valid zlib/gzip, no compressor needed); reads accept any deflate via NS.Z.inflateRaw. Async tasks are run to completion at once.
(function (NS) {
  'use strict';
  var R = NS.RegionStore = {};

  // ---- SectorMap (BitSet of 4 KiB sectors)
  R.SectorMap = function () {
    var bits = [];
    this.allocateRange = function (a, n) { for (var i = a; i < a + n; i++) bits[i] = 1; };
    this.free = function (a, n) { for (var i = a; i < a + n; i++) bits[i] = 0; };
    function nextClear(i) { while (bits[i]) i++; return i; }
    function nextSet(i) { for (; i < bits.length; i++) if (bits[i]) return i; return -1; }
    this.allocate = function (n) {
      if (arguments.length === 2) { this.allocateRange(arguments[0], arguments[1]); return undefined; }
      var from = 0;
      for (;;) {
        var c = nextClear(from), s = nextSet(c);
        if (s === -1 || s - c >= n) { this.allocateRange(c, n); return c; }
        from = s;
      }
    };
    this.getAllocatedBits = function () { var o = []; bits.forEach(function (b, i) { if (b) o.push(i); }); return o; };
  };

  // ---- deflate/gzip wrappers
  var CRC = null;
  function crc32(u) {
    if (!CRC) { CRC = new Int32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; CRC[n] = c; } }
    var c2 = -1; for (var i = 0; i < u.length; i++) c2 = CRC[(c2 ^ u[i]) & 255] ^ (c2 >>> 8); return (~c2) >>> 0;
  }
  function adler32(u) { var a = 1, b = 0; for (var i = 0; i < u.length; i++) { a = (a + u[i]) % 65521; b = (b + a) % 65521; } return ((b << 16) | a) >>> 0; }
  function storedBlocks(u) {
    var parts = [], p = 0;
    do {
      var n = Math.min(65535, u.length - p), h = new Uint8Array(5);
      h[0] = p + n >= u.length ? 1 : 0; h[1] = n & 255; h[2] = n >> 8; h[3] = ~n & 255; h[4] = (~n >> 8) & 255;
      parts.push(h, u.subarray(p, p + n)); p += n;
    } while (p < u.length);
    return parts;
  }
  function concat(parts) { var n = 0; parts.forEach(function (x) { n += x.length; }); var o = new Uint8Array(n), p = 0; parts.forEach(function (x) { o.set(x, p); p += x.length; }); return o; }
  function be32(v) { return Uint8Array.of(v >>> 24, v >>> 16 & 255, v >>> 8 & 255, v & 255); }
  function le32(v) { return Uint8Array.of(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255); }
  function inflateUnknown(raw, hint) {
    var size = hint || Math.max(64, raw.length * 4);
    for (var t = 0; t < 40; t++) {
      try { return NS.Z.inflateRaw(raw, size); } catch (e) {
        var m = /produced (\d+) bytes/.exec(e.message);
        if (m) size = +m[1]; else if (/overr/.test(e.message)) size *= 2; else throw e;
      }
    }
    throw new Error('inflate: size search failed');
  }

  // ---- ChunkStreamVersion
  function CSV(id, unwrap, wrap) { this.id = id; this.unwrap = unwrap; this.wrap = wrap; }
  CSV.prototype.getId = function () { return this.id; };
  var VERSIONS = {};
  function add(v) { VERSIONS[v.id] = v; return v; }
  R.ChunkStreamVersion = CSV;
  CSV.GZIP = add(new CSV(1, function (u) {
    var flg = u[3], p = 10;
    if (flg & 4) p += 2 + (u[p] | u[p + 1] << 8);
    if (flg & 8) { while (u[p++]); } if (flg & 16) { while (u[p++]); } if (flg & 2) p += 2;
    var isz = (u[u.length - 4] | u[u.length - 3] << 8 | u[u.length - 2] << 16 | u[u.length - 1] << 24) >>> 0;
    return inflateUnknown(u.subarray(p, u.length - 8), isz);
  }, function (u) { return concat([Uint8Array.of(31, 139, 8, 0, 0, 0, 0, 0, 0, 255)].concat(storedBlocks(u), [le32(crc32(u)), le32(u.length)])); }));
  CSV.DEFLATE = add(new CSV(2, function (u) { return inflateUnknown(u.subarray(2, u.length), 0); },
    function (u) { return concat([Uint8Array.of(0x78, 0x01)].concat(storedBlocks(u), [be32(adler32(u))])); }));
  CSV.UNCOMPRESSED = add(new CSV(3, function (u) { return u; }, function (u) { return u; }));
  CSV.get = function (id) { return VERSIONS[id] || null; };
  CSV.exists = function (id) { return !!VERSIONS[id]; };

  // ---- ChunkPos helpers ({x,z})
  function ridx(p) { return (p.x & 31) + (p.z & 31) * 32; }
  function extName(p) { return 'c.' + p.x + '.' + p.z + '.mcc'; }
  function epoch() { return Math.floor(Date.now() / 1000) | 0; }
  function sectorsFor(n) { return Math.floor((n + 4095) / 4096); }
  function offsetOf(v) { return (v >>> 8) & 0xFFFFFF; }
  function sizeOf(v) { return v & 255; }

  // ---- RegionFile over a Map directory (the "channel" is the Uint8Array at dir.get(name))
  var RF = R.RegionFile = function (name, dir, version) {
    this.name = name; this.dir = dir; this.version = version || CSV.DEFLATE;
    this.sectors = new R.SectorMap(); this.warnings = [];
    var ex = dir.get(name);
    this.buf = ex ? ex : new Uint8Array(0);
    this.header = new Int32Array(2048);   // 0..1023 sector data, 1024..2047 save times (host order; file is big-endian)
    this.sectors.allocate(0, 2);
    if (this.buf.length > 0) {
      var dv = new DataView(this.buf.buffer, this.buf.byteOffset, this.buf.byteLength);
      var n = Math.min(this.buf.length, 8192);
      if (n !== 8192) this.warnings.push('truncated header: ' + n);
      for (var i = 0; i < 2048 && i * 4 + 4 <= n; i++) this.header[i] = dv.getInt32(i * 4);
      for (var k = 0; k < 1024; k++) {
        var s = this.header[k];
        if (s === 0) continue;
        var o = offsetOf(s), z = sizeOf(s);
        if (o < 2) { this.warnings.push('sector overlaps header at ' + k); this.header[k] = 0; }
        else if (z === 0) { this.warnings.push('size 0 at ' + k); this.header[k] = 0; }
        else if (o * 4096 > this.buf.length) { this.warnings.push('out of bounds at ' + k); this.header[k] = 0; }
        else this.sectors.allocate(o, z);
      }
    }
  };
  RF.prototype._ensure = function (n) { if (this.buf.length < n) { var b = new Uint8Array(n); b.set(this.buf); this.buf = b; } };
  RF.prototype._write = function (pos, u8) { this._ensure(pos + u8.length); this.buf.set(u8, pos); this._publish(); };
  RF.prototype._publish = function () { this.dir.set(this.name, this.buf); };
  RF.prototype._writeHeader = function () {
    this._ensure(8192); var dv = new DataView(this.buf.buffer, this.buf.byteOffset, this.buf.byteLength);
    for (var i = 0; i < 2048; i++) dv.setInt32(i * 4, this.header[i]);
    this._publish();
  };
  RF.prototype.hasChunk = function (p) { return this.header[ridx(p)] !== 0; };
  RF.prototype._external = function (p, ver) {
    var f = this.dir.get(extName(p)); if (!f) return null;
    return this._unwrap(ver, f);
  };
  RF.prototype._unwrap = function (ver, u) { var v = CSV.get(ver); return v ? v.unwrap(u) : null; };
  /** getChunkInputStream -> the decompressed NBT bytes, or null (every vanilla null/warn path). */
  RF.prototype.getChunkInputStream = function (p) {
    var sd = this.header[ridx(p)]; if (sd === 0) return null;
    var off = offsetOf(sd) * 4096, cap = sizeOf(sd) * 4096;
    var blk = this.buf.subarray(off, Math.min(off + cap, this.buf.length));
    if (blk.length < 5) return null;
    var len = (blk[0] << 24 | blk[1] << 16 | blk[2] << 8 | blk[3]) | 0, ver = blk[4];
    if (len === 0) return null;
    var inner = len - 1;
    if (ver & 128) return this._external(p, ver & ~128 & 255);
    if (inner > blk.length - 5 || inner < 0) return null;
    return this._unwrap(ver, blk.subarray(5, 5 + inner));
  };
  RF.prototype.isChunkValid = function (p) {
    var sd = this.header[ridx(p)]; if (sd === 0) return false;
    var off = offsetOf(sd) * 4096, z = sizeOf(sd);
    if (off + 5 > this.buf.length) return false;
    var len = (this.buf[off] << 24 | this.buf[off + 1] << 16 | this.buf[off + 2] << 8 | this.buf[off + 3]) | 0, ver = this.buf[off + 4];
    if (ver & 128) return CSV.exists(ver & 127) && this.dir.has(extName(p));
    if (!CSV.exists(ver) || len === 0) return false;
    var inner = len - 1; return !(inner < 0 || inner > 4096 * z);
  };
  /** getChunkOutputStream: ChunkBuffer { write(u8), close() }; close() compresses and stores the chunk. */
  RF.prototype.getChunkOutputStream = function (p) {
    var self = this, parts = [];
    return { write: function (u) { parts.push(u); }, close: function () { self.writeChunk(p, self.version.wrap(concat(parts))); } };
  };
  /** writeChunk(pos, wrapped payload): vanilla's 5-byte header + payload, oversized to the .mcc file. */
  RF.prototype.writeChunk = function (p, payload) {
    var idx = ridx(p), old = this.header[idx], oo = offsetOf(old), os = sizeOf(old);
    var total = payload.length + 5, cnt = sectorsFor(total), at, after;
    var h = new Uint8Array(5); h.set(be32(payload.length + 1)); h[4] = this.version.id;
    if (cnt >= 256) {
      cnt = 1; at = this.sectors.allocate(cnt);
      var ext = payload.slice(), name = extName(p), dir = this.dir;
      h[4] = this.version.id | 128; h.set(be32(1));
      this._write(at * 4096, h);
      after = function () { dir.set(name, ext); };
    } else {
      at = this.sectors.allocate(cnt); var dir2 = this.dir, nm = extName(p);
      this._write(at * 4096, concat([h, payload]));
      after = function () { dir2.delete(nm); };
    }
    this.header[idx] = (at << 8) | cnt; this.header[1024 + idx] = epoch();
    this._writeHeader(); after();
    if (old !== 0) this.sectors.free(oo, os);
  };
  RF.prototype.removeChunk = function (p) {
    var idx = ridx(p), old = this.header[idx];
    if (old !== 0) { this.header[idx] = 0; this.header[1024 + idx] = epoch(); this._writeHeader(); this.dir.delete(extName(p)); this.sectors.free(offsetOf(old), sizeOf(old)); }
  };
  RF.prototype.sync = function () { this._publish(); };
  RF.prototype.close = function () {
    var n = sectorsFor(this.buf.length) * 4096;
    if (this.buf.length !== n) this._ensure(n);   // fillLastSector
    this._publish();
  };

  // ---- RegionBasedStorage (LRU of 256 region files)
  R.RegionBasedStorage = function (dir) {
    var cache = new Map(), self = this; this.dir = dir; this.MAX = 256;
    function get(p) {
      var rx = p.x >> 5, rz = p.z >> 5, key = rx + ',' + rz, f = cache.get(key);
      if (f) { cache.delete(key); cache.set(key, f); return f; }
      if (cache.size >= self.MAX) { var last = cache.keys().next().value; cache.get(last).close(); cache.delete(last); }
      f = new RF('r.' + rx + '.' + rz + '.mca', dir); cache.set(key, f); return f;
    }
    this.cacheSize = function () { return cache.size; };
    this.getTagAt = function (p) { var u = get(p).getChunkInputStream(p); return u ? NS.Nbt.read(u) : null; };
    this.scan = function (p, scanner) { var u = get(p).getChunkInputStream(p); if (u) NS.Nbt.scan(u, scanner); };
    this.write = function (p, tag) {
      var f = get(p);
      if (tag == null) f.removeChunk(p); else { var o = f.getChunkOutputStream(p); o.write(NS.Nbt.write(tag)); o.close(); }
    };
    this.close = function () { cache.forEach(function (f) { f.close(); }); };
    this.sync = function () { cache.forEach(function (f) { f.sync(); }); };
  };

  // ---- StorageIoWorker (results map, flushed in order; the executor is synchronous here)
  R.StorageIoWorker = function (dir) {
    var storage = new R.RegionBasedStorage(dir), results = new Map(), closed = false;
    function key(p) { return p.x + ',' + p.z; }
    this.storage = storage;
    this.pending = function () { return results.size; };
    this.setResult = function (p, tag) { var r = results.get(key(p)); if (!r) results.set(key(p), r = { pos: p }); r.nbt = tag; };
    this.getNbt = function (p) { var r = results.get(key(p)); return r ? r.nbt : storage.getTagAt(p); };
    this.readChunkData = this.getNbt;
    this.scanChunk = function (p, scanner) {
      var r = results.get(key(p));
      if (r) { if (r.nbt) NS.Nbt.scan(NS.Nbt.write(r.nbt), scanner); } else storage.scan(p, scanner);
    };
    this.completeAll = function (sync) { results.forEach(function (r) { storage.write(r.pos, r.nbt); }); results.clear(); if (sync) storage.sync(); };
    this.close = function () { if (closed) return; closed = true; this.completeAll(false); storage.close(); };
  };

  // ---- VersionedChunkStorage
  var VCS = R.VersionedChunkStorage = function (dir) { this.worker = new R.StorageIoWorker(dir); };
  VCS.getDataVersion = function (tag) { var v = NS.Nbt.get(tag, 'DataVersion'); return v && NS.Nbt.isNumber(v) ? NS.Nbt.intValue(v) : -1; };
  VCS.saveContextToNbt = function (tag, dimension, generator) {
    var c = NS.Nbt.compound(); NS.Nbt.put(c, 'dimension', NS.Nbt.string(dimension));
    if (generator) NS.Nbt.put(c, 'generator', NS.Nbt.string(generator));
    NS.Nbt.put(tag, '__context', c);
  };
  VCS.prototype.getNbt = function (p) { return this.worker.getNbt(p); };
  VCS.prototype.setNbt = function (p, t) { this.worker.setResult(p, t); };
  VCS.prototype.completeAll = function () { this.worker.completeAll(true); };
  VCS.prototype.close = function () { this.worker.close(); };
  VCS.prototype.getWorker = function () { return this.worker; };

  // ---- ChunkDataList / ChunkDataAccess / EntityChunkDataAccess
  R.ChunkDataList = function (pos, list) { this.pos = pos; this.list = list; };
  R.ChunkDataList.prototype.getChunkPos = function () { return this.pos; };
  R.ChunkDataList.prototype.stream = function () { return this.list.slice(); };
  R.ChunkDataList.prototype.isEmpty = function () { return this.list.length === 0; };
  /** ChunkDataAccess<T> interface: readChunkData(pos), writeChunkData(list), awaitAll(sync), close(). */
  R.ChunkDataAccess = { methods: ['readChunkData', 'writeChunkData', 'awaitAll', 'close'] };
  /** NbtScannable interface: scanChunk(pos, scanner). */
  R.NbtScannable = { methods: ['scanChunk'] };
  // entityFromNbt(tag) -> entity|null; entityToNbt(entity, tag) -> bool (EntityType.streamFromNbt / Entity.saveNbt, injected)
  R.EntityChunkDataAccess = function (dir, entityFromNbt, entityToNbt) {
    this.worker = new R.StorageIoWorker(dir); this.empty = new Set(); this.fromNbt = entityFromNbt; this.toNbt = entityToNbt;
  };
  var EC = R.EntityChunkDataAccess; EC.ENTITIES = 'Entities'; EC.POSITION = 'Position';
  EC.getChunkPos = function (tag) { var a = NS.Nbt.get(tag, EC.POSITION).value; return { x: a[0], z: a[1] }; };
  EC.putChunkPos = function (tag, p) { NS.Nbt.put(tag, EC.POSITION, NS.Nbt.intArray([p.x, p.z])); };
  EC.prototype.readChunkData = function (p) {
    var k = p.x + ',' + p.z; if (this.empty.has(k)) return new R.ChunkDataList(p, []);
    var tag = this.worker.readChunkData(p);
    if (tag == null) { this.empty.add(k); return new R.ChunkDataList(p, []); }
    var ents = NS.Nbt.get(tag, EC.ENTITIES), out = [], self = this;
    (ents ? ents.value : []).forEach(function (t) { var e = self.fromNbt(t); if (e) out.push(e); });
    return new R.ChunkDataList(p, out);
  };
  EC.prototype.writeChunkData = function (list) {
    var p = list.getChunkPos(), k = p.x + ',' + p.z;
    if (list.isEmpty()) { if (!this.empty.has(k)) { this.empty.add(k); this.worker.setResult(p, null); } return; }
    var arr = [], self = this;
    list.stream().forEach(function (e) { var c = NS.Nbt.compound(); if (self.toNbt(e, c)) arr.push(c); });
    var root = NS.Nbt.compound();
    NS.Nbt.put(root, 'DataVersion', NS.Nbt.int(2975)); NS.Nbt.put(root, EC.ENTITIES, NS.Nbt.list(arr)); EC.putChunkPos(root, p);
    this.worker.setResult(p, root); this.empty.delete(k);
  };
  EC.prototype.awaitAll = function (sync) { this.worker.completeAll(sync); };
  EC.prototype.scanChunk = function (p, s) { this.worker.scanChunk(p, s); };
  EC.prototype.close = function () { this.worker.close(); };
})(MCL);
