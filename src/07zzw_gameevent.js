// src/07zzw_gameevent.js — G17 (#5612): GameEvent emission. NS.GameEvent.emit(type, x, y, z, source) is
// World.emitGameEvent: it reaches the sculk sensor listeners (07zzu_sculk.js). Quiet sources emit nothing for
// STEP/HIT_GROUND-class movement (Entity.isSteppingCarefully / sneaking), and a block tagged
// OCCLUDES_VIBRATION_SIGNALS (wool) on the line between event and sensor stops the vibration
// (SculkSensorListener.isOccluded).
(function (NS) {
  'use strict';
  var G = NS.GameEvent = NS.GameEvents = {};
  G.QUIET_WHEN_SNEAKING = { step: 1, hit_ground: 1, swim: 1, flap: 1 };
  G.OCCLUDER_TAG = 'occludes_vibration_signals';

  /** true when an occluding block lies in a cell the segment passes through (sampled every 1/8 block). */
  G.occluded = function (x0, y0, z0, x1, y1, z1) {
    var W = NS.World, T = NS.Tags;
    if (!W || !T) return false;
    var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, n = Math.ceil(Math.sqrt(dx * dx + dy * dy + dz * dz) * 8);
    for (var i = 1; i < n; i++) {
      var f = i / n, bx = Math.floor(x0 + 0.5 + dx * f), by = Math.floor(y0 + 0.5 + dy * f), bz = Math.floor(z0 + 0.5 + dz * f);
      if ((bx === x1 && by === y1 && bz === z1) || (bx === x0 && by === y0 && bz === z0)) continue;
      var st = W.getBlock(bx, by, bz);
      if (st && T.stateIn(G.OCCLUDER_TAG, st)) return true;
    }
    return false;
  };

  // ---- net/minecraft/world/event (#11773): PositionSource(+Type), Block/EntityPositionSource, GameEventListener,
  // GameEventDispatcher (EMPTY), SimpleGameEventDispatcher, EntityGameEventHandler. Pos = {x,y,z} block coords.
  // A listener is { getPositionSource(), getRange(), listen(world, type, entity, pos) -> bool }.
  var PST = G.PositionSourceType = { types: {} };
  PST.register = function (id, t) { PST.types[id] = t; t.id = id; return t; };
  PST.write = function (src, buf) { var t = src.getType(); buf.writeIdentifier(t.id); t.writeToBuf(buf, src); };
  PST.read = function (buf) {
    var id = buf.readIdentifier(), t = PST.types[id];
    if (!t) throw new Error('Unknown position source type ' + id);
    return t.readFromBuf(buf);
  };
  function BlockPositionSource(pos) { this.pos = pos || null; }
  BlockPositionSource.prototype.getPos = function () { return this.pos; };
  BlockPositionSource.prototype.getType = function () { return PST.BLOCK; };
  function EntityPositionSource(id) { this.entityId = id; this.entity = null; }
  EntityPositionSource.prototype.getPos = function (world) {
    if (!this.entity && world && world.getEntityById) this.entity = world.getEntityById(this.entityId) || null;
    var e = this.entity;
    return e ? { x: Math.floor(e.x), y: Math.floor(e.y), z: Math.floor(e.z) } : null;
  };
  EntityPositionSource.prototype.getType = function () { return PST.ENTITY; };
  PST.BLOCK = PST.register('block', {
    readFromBuf: function (b) { return new BlockPositionSource(b.readBlockPos()); },
    writeToBuf: function (b, s) { if (s.pos) b.writeBlockPos(s.pos); } });
  PST.ENTITY = PST.register('entity', {
    readFromBuf: function (b) { return new EntityPositionSource(b.readVarInt()); },
    writeToBuf: function (b, s) { b.writeVarInt(s.entityId); } });
  G.BlockPositionSource = BlockPositionSource; G.EntityPositionSource = EntityPositionSource;

  G.EMPTY_DISPATCHER = { isEmpty: function () { return true; }, addListener: function () {}, removeListener: function () {}, dispatch: function () {} };
  function SimpleGameEventDispatcher(world) { this.listeners = []; this.world = world; }
  SimpleGameEventDispatcher.prototype.isEmpty = function () { return this.listeners.length === 0; };
  SimpleGameEventDispatcher.prototype.addListener = function (l) { this.listeners.push(l); };
  SimpleGameEventDispatcher.prototype.removeListener = function (l) {
    var i = this.listeners.indexOf(l); if (i >= 0) this.listeners.splice(i, 1);
  };
  SimpleGameEventDispatcher.prototype.dispatch = function (type, entity, pos) {
    var any = false, ls = this.listeners.slice();
    for (var i = 0; i < ls.length; i++) if (this.dispatchTo(type, entity, pos, ls[i])) any = true;
    return any;
  };
  SimpleGameEventDispatcher.prototype.dispatchTo = function (type, entity, pos, l) {
    var p = l.getPositionSource().getPos(this.world);
    if (!p) return false;
    var dx = p.x - pos.x, dy = p.y - pos.y, dz = p.z - pos.z, r = l.getRange();
    return dx * dx + dy * dy + dz * dz <= r * r && !!l.listen(this.world, type, entity, pos);
  };
  G.SimpleGameEventDispatcher = SimpleGameEventDispatcher;
  /** the world-level dispatcher events reach through G.emit (vanilla keeps one per chunk section). */
  G.dispatcher = new SimpleGameEventDispatcher(null);
  G.dispatcher.world = null;

  // EntityGameEventHandler: keeps an entity's listener in the dispatcher of the section it stands in.
  function EntityGameEventHandler(listener, dispatcherAt) { this.listener = listener; this.sec = null; this.dispatcherAt = dispatcherAt || function () { return G.dispatcher; }; }
  var secKey = function (p) { return (p.x >> 4) + ',' + (p.y >> 4) + ',' + (p.z >> 4); };
  EntityGameEventHandler.prototype.onEntityRemoval = function (world) {
    if (this.sec) { var d = this.dispatcherAt(this.sec, world); if (d) d.removeListener(this.listener); }
  };
  EntityGameEventHandler.prototype.onEntitySetPos = function (world) {
    var p = this.listener.getPositionSource().getPos(world);
    if (!p) return;
    var k = secKey(p);
    if (this.secKey === k) return;
    var old = this.sec; this.secKey = k; this.sec = { x: p.x >> 4, y: p.y >> 4, z: p.z >> 4 };
    if (old) { var o = this.dispatcherAt(old, world); if (o) o.removeListener(this.listener); }
    var n = this.dispatcherAt(this.sec, world); if (n) n.addListener(this.listener);
  };
  G.EntityGameEventHandler = EntityGameEventHandler;

  G.emit = function (type, x, y, z, source) {
    if (source && source.sneaking && G.QUIET_WHEN_SNEAKING[type]) return 0;
    G.dispatcher.dispatch(type, source, { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
    return NS.Sculk ? NS.Sculk.emit(type, Math.floor(x), Math.floor(y), Math.floor(z), source) : 0;
  };
})(MCL);
