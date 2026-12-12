// 02r0 is net/minecraft/world/entity (#11772): EntityTrackingStatus, EntityLike, EntityChangeListener, EntityHandler,
// EntityLookup, EntityIndex, EntityTrackingSection, SectionedEntityCache, SimpleEntityLookup. Main only.
// Interfaces (EntityLike/EntityLookup/EntityHandler/EntityChangeListener) are duck-typed members, checked by the helpers below.
// ServerWorld.trackingFromLevelType (02r) and ServerEntityManager's tracked/ticking tests read EntityTrackingStatus from here.
(function (NS) {
  'use strict';
  var EC = NS.EntityCache = NS.EntityCache || {};
  // EntityTrackingStatus: HIDDEN(false,false) TRACKED(true,false) TICKING(true,true)
  EC.EntityTrackingStatus = { HIDDEN: { name: 'HIDDEN', tracked: false, tick: false }, TRACKED: { name: 'TRACKED', tracked: true, tick: false }, TICKING: { name: 'TICKING', tracked: true, tick: true } };
  EC.shouldTrack = function (s) { return !!EC.EntityTrackingStatus[s].tracked; };
  EC.shouldTick = function (s) { return !!EC.EntityTrackingStatus[s].tick; };
  EC.fromLevelType = function (isAfter) { return isAfter('ENTITY_TICKING') ? 'TICKING' : isAfter('BORDER') ? 'TRACKED' : 'HIDDEN'; };

  function need(o, names, what) { names.forEach(function (n) { if (!o || typeof o[n] !== 'function') throw new Error(what + ' needs ' + n); }); return o; }
  EC.EntityLike = function (o) { return need(o, ['getId', 'getUuid', 'getBoundingBox'], 'EntityLike'); };
  EC.EntityChangeListener = function (o) { return need(o, ['updateEntityPosition', 'remove'], 'EntityChangeListener'); };
  EC.EntityChangeListener.NONE = { updateEntityPosition: function () {}, remove: function () {} };
  EC.EntityHandler = function (o) { return need(o, ['create', 'destroy', 'startTicking', 'stopTicking', 'startTracking', 'stopTracking'], 'EntityHandler'); };
  EC.EntityLookup = function (o) { return need(o, ['get', 'getByUuid', 'iterate', 'forEach', 'forEachIntersects'], 'EntityLookup'); };

  // box: {minX,minY,minZ,maxX,maxY,maxZ}; intersects is strict like Box.intersects
  function intersects(a, b) { return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY && a.minZ < b.maxZ && a.maxZ > b.minZ; }
  EC.intersects = intersects;
  function sec(v) { return Math.floor(v) >> 4; }

  // EntityIndex: id -> entity (insertion order) and uuid -> entity; a duplicate UUID is refused
  function EntityIndex() { this.idToEntity = new Map(); this.uuidToEntity = new Map(); this.warnings = []; }
  EntityIndex.prototype.forEach = function (filter, fn) { this.idToEntity.forEach(function (e) { var u = filter.downcast(e); if (u != null) fn(u); }); };
  EntityIndex.prototype.iterate = function () { return Array.from(this.idToEntity.values()); };
  EntityIndex.prototype.add = function (e) {
    var u = e.getUuid();
    if (this.uuidToEntity.has(u)) { this.warnings.push('Duplicate entity UUID ' + u); return; }
    this.uuidToEntity.set(u, e); this.idToEntity.set(e.getId(), e);
  };
  EntityIndex.prototype.remove = function (e) { this.uuidToEntity.delete(e.getUuid()); this.idToEntity.delete(e.getId()); };
  EntityIndex.prototype.get = function (id) { return this.idToEntity.has(id) ? this.idToEntity.get(id) : null; };
  EntityIndex.prototype.getByUuid = function (u) { return this.uuidToEntity.has(u) ? this.uuidToEntity.get(u) : null; };
  EntityIndex.prototype.size = function () { return this.uuidToEntity.size; };
  EC.EntityIndex = EntityIndex;

  // EntityTrackingSection
  function EntityTrackingSection(status) { this.collection = []; this.status = status; }
  EntityTrackingSection.prototype.add = function (e) { this.collection.push(e); };
  EntityTrackingSection.prototype.remove = function (e) { var i = this.collection.indexOf(e); if (i < 0) return false; this.collection.splice(i, 1); return true; };
  EntityTrackingSection.prototype.forEach = function (box, fn) { this.collection.slice().forEach(function (e) { if (intersects(e.getBoundingBox(), box)) fn(e); }); };
  EntityTrackingSection.prototype.forEachTyped = function (filter, box, fn) {
    this.collection.slice().forEach(function (e) { var u = filter.downcast(e); if (u != null && intersects(e.getBoundingBox(), box)) fn(u); });
  };
  EntityTrackingSection.prototype.isEmpty = function () { return this.collection.length === 0; };
  EntityTrackingSection.prototype.stream = function () { return this.collection.slice(); };
  EntityTrackingSection.prototype.getStatus = function () { return this.status; };
  EntityTrackingSection.prototype.swapStatus = function (s) { var o = this.status; this.status = s; return o; };
  EntityTrackingSection.prototype.size = function () { return this.collection.length; };
  EC.EntityTrackingSection = EntityTrackingSection;

  // SectionedEntityCache: section key = x,y,z section coords; iteration in ChunkSectionPos.asLong order (signed x in the top bits, then unsigned z, then unsigned y; #12910: x was compared unsigned, so negative x came last)
  function u22(v) { return v & 0x3FFFFF; }
  function SectionedEntityCache(posToStatus) { this.posToStatus = posToStatus; this.trackingSections = new Map(); }
  SectionedEntityCache.key = function (x, y, z) { return x + ',' + y + ',' + z; };
  function parse(k) { var p = k.split(','); return [+p[0], +p[1], +p[2]]; }
  function order(a, b) { return (a[0] - b[0]) || (u22(a[2]) - u22(b[2])) || ((a[1] & 0xFFFFF) - (b[1] & 0xFFFFF)); }
  SectionedEntityCache.prototype.forEachInBox = function (box, fn) {
    var x0 = sec(box.minX - 2), y0 = sec(box.minY - 2), z0 = sec(box.minZ - 2), x1 = sec(box.maxX + 2), y1 = sec(box.maxY + 2), z1 = sec(box.maxZ + 2), hit = [];
    this.trackingSections.forEach(function (s, k) {
      var p = parse(k);
      if (p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 && p[2] >= z0 && p[2] <= z1 && !s.isEmpty() && EC.shouldTrack(s.getStatus())) hit.push([p, s]);
    });
    hit.sort(function (a, b) { return order(a[0], b[0]); }).forEach(function (h) { fn(h[1]); });
  };
  SectionedEntityCache.prototype.getTrackingSectionKeys = function (cx, cz) {
    var out = [];
    this.trackingSections.forEach(function (s, k) { var p = parse(k); if (p[0] === cx && p[2] === cz) out.push(p); });
    return out.sort(order).map(function (p) { return SectionedEntityCache.key(p[0], p[1], p[2]); });
  };
  SectionedEntityCache.prototype.getTrackingSections = function (cx, cz) { var t = this.trackingSections; return this.getTrackingSectionKeys(cx, cz).map(function (k) { return t.get(k); }); };
  SectionedEntityCache.prototype.getTrackingSection = function (k) {
    var s = this.trackingSections.get(k);
    if (!s) { var p = parse(k); s = new EntityTrackingSection(this.posToStatus(p[0], p[2])); this.trackingSections.set(k, s); }
    return s;
  };
  SectionedEntityCache.prototype.findTrackingSection = function (k) { return this.trackingSections.get(k) || null; };
  SectionedEntityCache.prototype.getChunkPositions = function () { var o = new Set(); this.trackingSections.forEach(function (s, k) { var p = parse(k); o.add(p[0] + ',' + p[2]); }); return o; };
  SectionedEntityCache.prototype.forEachIntersects = function (box, fn) { this.forEachInBox(box, function (s) { s.forEach(box, fn); }); };
  SectionedEntityCache.prototype.forEachIntersectsTyped = function (filter, box, fn) { this.forEachInBox(box, function (s) { s.forEachTyped(filter, box, fn); }); };
  SectionedEntityCache.prototype.removeSection = function (k) { this.trackingSections.delete(k); };
  SectionedEntityCache.prototype.sectionCount = function () { return this.trackingSections.size; };
  EC.SectionedEntityCache = SectionedEntityCache;

  // SimpleEntityLookup: index for id/uuid/iterate/forEach, cache for box queries
  function SimpleEntityLookup(index, cache) { this.index = index; this.cache = cache; }
  SimpleEntityLookup.prototype.get = function (id) { return this.index.get(id); };
  SimpleEntityLookup.prototype.getByUuid = function (u) { return this.index.getByUuid(u); };
  SimpleEntityLookup.prototype.iterate = function () { return this.index.iterate(); };
  SimpleEntityLookup.prototype.forEach = function (f, fn) { this.index.forEach(f, fn); };
  SimpleEntityLookup.prototype.forEachIntersects = function (a, b, c) { if (c) this.cache.forEachIntersectsTyped(a, b, c); else this.cache.forEachIntersects(a, b); };
  EC.SimpleEntityLookup = SimpleEntityLookup;
  EC.EntityLookup(new SimpleEntityLookup(new EntityIndex(), new SectionedEntityCache(function () { return 'HIDDEN'; })));
})(MCL);
