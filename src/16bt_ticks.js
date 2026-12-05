// #11776 net/minecraft/world/tick: OrderedTick, Tick, TickScheduler, BasicTickScheduler, QueryableTickScheduler,
// SerializableTickScheduler, ChunkTickScheduler, SimpleTickScheduler, MultiTickScheduler, EmptyTickSchedulers.
// Reached from Save.chunkTicksNbt (the "block_ticks" list of an Anvil chunk), fed by Behave.pendingTicks().
// A position is {x,y,z}; a tick's type is any value (block name string); identity of (pos,type) is the de-dup key.
(function (NS) {
  'use strict';
  var N = NS.Nbt, T = NS.Ticks = {};
  var PRIO = { EXTREMELY_HIGH: -3, VERY_HIGH: -2, HIGH: -1, NORMAL: 0, LOW: 1, VERY_LOW: 2, EXTREMELY_LOW: 3 };
  T.TickPriority = { values: PRIO, NORMAL: 0, byIndex: function (i) { return Math.max(-3, Math.min(3, i | 0)); } };
  function key(p, t) { return p.x + ',' + p.y + ',' + p.z + '|' + String(t); }
  function chunkOf(p) { return { x: p.x >> 4, z: p.z >> 4 }; }

  /** record OrderedTick(type, pos, triggerTick, priority, subTickOrder) */
  function OrderedTick(type, pos, triggerTick, priority, sub) {
    if (sub === undefined) { sub = priority; priority = 0; }   // the 4-arg constructor
    this.type = type; this.pos = { x: pos.x, y: pos.y, z: pos.z };
    this.triggerTick = triggerTick; this.priority = priority; this.subTickOrder = sub;
  }
  OrderedTick.create = function (type, pos) { return new OrderedTick(type, pos, 0, 0, 0); };
  OrderedTick.TRIGGER_TICK_COMPARATOR = function (a, b) { return (a.triggerTick - b.triggerTick) || (a.priority - b.priority) || (a.subTickOrder - b.subTickOrder); };
  OrderedTick.BASIC_COMPARATOR = function (a, b) { return (a.priority - b.priority) || (a.subTickOrder - b.subTickOrder); };
  OrderedTick.hashKey = function (o) { return key(o.pos, o.type); };
  T.OrderedTick = OrderedTick;

  /** record Tick(type, pos, delay, priority): the saved form */
  function Tick(type, pos, delay, priority) { this.type = type; this.pos = { x: pos.x, y: pos.y, z: pos.z }; this.delay = delay; this.priority = priority; }
  Tick.create = function (type, pos) { return new Tick(type, pos, 0, 0); };
  Tick.hashKey = function (t) { return key(t.pos, t.type); };
  function tickNbt(name, pos, delay, pri) {
    var c = N.compound();
    N.put(c, 'i', N.string(name)); N.put(c, 'x', N.int(pos.x)); N.put(c, 'y', N.int(pos.y)); N.put(c, 'z', N.int(pos.z));
    N.put(c, 't', N.int(delay)); N.put(c, 'p', N.int(pri));
    return c;
  }
  Tick.orderedTickToNbt = function (o, namer, now) { return tickNbt(namer(o.type), o.pos, o.triggerTick - now, o.priority); };
  Tick.prototype.toNbt = function (namer) { return tickNbt(namer(this.type), this.pos, this.delay, this.priority); };
  Tick.prototype.createOrderedTick = function (now, sub) { return new OrderedTick(this.type, this.pos, now + this.delay, this.priority, sub); };
  Tick.fromNbt = function (c, lookup) {
    var iT = N.get(c, 'i'), type = lookup(iT ? iT.value : '');
    if (type === null || type === undefined) return null;
    var g = function (k) { var t = N.get(c, k); return t ? N.intValue(t) : 0; };
    return new Tick(type, { x: g('x'), y: g('y'), z: g('z') }, g('t'), T.TickPriority.byIndex(g('p')));
  };
  /** Tick.tick: read a list, keep only ticks that lie in chunkPos */
  Tick.tick = function (list, lookup, chunkPos, accept) {
    for (var i = 0; i < list.value.length; i++) {
      var t = Tick.fromNbt(list.value[i], lookup);
      if (t && (t.pos.x >> 4) === chunkPos.x && (t.pos.z >> 4) === chunkPos.z) accept(t);
    }
  };
  T.Tick = Tick;

  // interfaces (method lists, checked on the implementations)
  T.TickScheduler = { methods: ['scheduleTick', 'isQueued', 'getTickCount'] };
  T.BasicTickScheduler = { extends: T.TickScheduler };
  T.QueryableTickScheduler = { extends: T.TickScheduler, methods: ['isTicking'] };
  T.SerializableTickScheduler = { methods: ['toNbt'] };

  /** ChunkTickScheduler: a priority queue plus a de-dup set */
  function ChunkTickScheduler(ticks) {
    this.queue = []; this.ticks = null; this.queued = new Set(); this.tickConsumer = null;
    if (ticks) { this.ticks = ticks; for (var i = 0; i < ticks.length; i++) this.queued.add(Tick.hashKey(ticks[i])); }
  }
  var CP = ChunkTickScheduler.prototype;
  CP.setTickConsumer = function (f) { this.tickConsumer = f; };
  function minIndex(q) {
    var m = -1;
    for (var i = 0; i < q.length; i++) if (m < 0 || OrderedTick.TRIGGER_TICK_COMPARATOR(q[i], q[m]) < 0) m = i;
    return m;
  }
  CP.peekNextTick = function () { var m = minIndex(this.queue); return m < 0 ? null : this.queue[m]; };
  CP.pollNextTick = function () {
    var m = minIndex(this.queue); if (m < 0) return null;
    var o = this.queue.splice(m, 1)[0]; this.queued.delete(OrderedTick.hashKey(o)); return o;
  };
  CP.scheduleTick = function (o) {
    var k = OrderedTick.hashKey(o);
    if (!this.queued.has(k)) { this.queued.add(k); this.queueTick(o); }
  };
  CP.queueTick = function (o) { this.queue.push(o); if (this.tickConsumer) this.tickConsumer(this, o); };
  CP.isQueued = function (pos, type) { return this.queued.has(key(pos, type)); };
  CP.removeTicksIf = function (pred) {
    for (var i = this.queue.length - 1; i >= 0; i--) if (pred(this.queue[i])) { this.queued.delete(OrderedTick.hashKey(this.queue[i])); this.queue.splice(i, 1); }
  };
  CP.getQueueAsStream = function () { return this.queue.slice(); };
  CP.getTickCount = function () { return this.queue.length + (this.ticks ? this.ticks.length : 0); };
  CP.toNbt = function (now, namer) {
    var l = N.list([]), i;
    if (this.ticks) for (i = 0; i < this.ticks.length; i++) N.listAdd(l, this.ticks[i].toNbt(namer));
    for (i = 0; i < this.queue.length; i++) N.listAdd(l, Tick.orderedTickToNbt(this.queue[i], namer, now));
    return l;
  };
  CP.disable = function (now) {
    if (this.ticks) { var s = -this.ticks.length; for (var i = 0; i < this.ticks.length; i++) this.queueTick(this.ticks[i].createOrderedTick(now, s++)); }
    this.ticks = null;
  };
  ChunkTickScheduler.create = function (list, lookup, chunkPos) {
    var a = []; Tick.tick(list, lookup, chunkPos, function (t) { a.push(t); }); return new ChunkTickScheduler(a);
  };
  T.ChunkTickScheduler = ChunkTickScheduler;

  /** SimpleTickScheduler: proto-chunk ticks, delay forced to 0 */
  function SimpleTickScheduler() { this.scheduled = []; this.set = new Set(); }
  var SP = SimpleTickScheduler.prototype;
  SP.scheduleTick = function (o) { this._add(new Tick(o.type, o.pos, 0, o.priority)); };
  SP._add = function (t) { var k = Tick.hashKey(t); if (!this.set.has(k)) { this.set.add(k); this.scheduled.push(t); } };
  SP.isQueued = function (pos, type) { return this.set.has(key(pos, type)); };
  SP.getTickCount = function () { return this.scheduled.length; };
  SP.toNbt = function (now, namer) { var l = N.list([]); this.scheduled.forEach(function (t) { N.listAdd(l, t.toNbt(namer)); }); return l; };
  SP.getTicks = function () { return this.scheduled.slice(); };
  SimpleTickScheduler.tick = function (list, lookup, chunkPos) {
    var s = new SimpleTickScheduler(); Tick.tick(list, lookup, chunkPos, function (t) { s._add(t); }); return s;
  };
  T.SimpleTickScheduler = SimpleTickScheduler;

  /** MultiTickScheduler: routes by position through a mapper */
  function MultiTickScheduler(mapper) { this.mapper = mapper; }
  MultiTickScheduler.prototype.isQueued = function (pos, type) { return this.mapper(pos).isQueued(pos, type); };
  MultiTickScheduler.prototype.scheduleTick = function (o) { this.mapper(o.pos).scheduleTick(o); };
  MultiTickScheduler.prototype.isTicking = function () { return false; };
  MultiTickScheduler.prototype.getTickCount = function () { return 0; };
  T.MultiTickScheduler = MultiTickScheduler;

  var EMPTY = { scheduleTick: function () {}, isQueued: function () { return false; }, isTicking: function () { return false; }, getTickCount: function () { return 0; } };
  T.EmptyTickSchedulers = { getReadOnlyTickScheduler: function () { return EMPTY; }, getClientTickScheduler: function () { return EMPTY; } };

  /** Group Behave's pending ticks [{x,y,z,at,pri,seq}] by chunk into ChunkTickSchedulers (Map "cx,cz" -> scheduler). */
  T.fromPending = function (pending) {
    var m = new Map(), multi = new MultiTickScheduler(function (p) {
      var c = chunkOf(p), k = c.x + ',' + c.z, s = m.get(k);
      if (!s) { s = new ChunkTickScheduler(); m.set(k, s); }
      return s;
    });
    pending.forEach(function (e) { multi.scheduleTick(new OrderedTick(e.type || 'minecraft:block', e, e.at, e.pri | 0, e.seq | 0)); });
    return m;
  };
})(MCL);
