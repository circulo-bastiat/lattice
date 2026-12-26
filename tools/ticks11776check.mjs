#!/usr/bin/env node
// #11776 classmap: exercises BasicTickScheduler, ChunkTickScheduler, EmptyTickSchedulers, MultiTickScheduler, OrderedTick,
// QueryableTickScheduler, SerializableTickScheduler, SimpleTickScheduler, TickScheduler (net/minecraft/world/tick); reached from Save.chunkTicksNbt.
import { loadEngine } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ extra: ['02n_nbt.js', '16bt_ticks.js'], dom: false, ...(patch ? { patch } : {}) });
  const T = M.Ticks, N = M.Nbt, f = [], chk = (c, m) => { if (!c) f.push(m); };
  const O = T.OrderedTick, P = { x: 1, y: 2, z: 3 };
  chk(O.TRIGGER_TICK_COMPARATOR(new O('a', P, 5, 0, 9), new O('a', P, 6, -3, 0)) < 0, 'time before priority');
  chk(O.TRIGGER_TICK_COMPARATOR(new O('a', P, 5, -1, 9), new O('a', P, 5, 0, 0)) < 0, 'priority before sub order');
  chk(O.TRIGGER_TICK_COMPARATOR(new O('a', P, 5, 0, 1), new O('a', P, 5, 0, 2)) < 0, 'sub order');
  chk(O.BASIC_COMPARATOR(new O('a', P, 9, 0, 1), new O('a', P, 1, 0, 2)) < 0, 'basic ignores time');
  const c = new T.ChunkTickScheduler();
  c.scheduleTick(new O('a', P, 10, 0, 1)); c.scheduleTick(new O('a', P, 5, 0, 2));
  chk(c.getTickCount() === 1 && c.isQueued(P, 'a') && !c.isQueued(P, 'b'), 'de-dup by pos+type');
  c.scheduleTick(new O('b', P, 3, 1, 3)); c.scheduleTick(new O('c', { x: 2, y: 2, z: 3 }, 3, -1, 4));
  chk(c.peekNextTick().type === 'c' && c.pollNextTick().type === 'c' && c.pollNextTick().type === 'b' && !c.isQueued(P, 'b'), 'poll order, poll unqueues');
  c.scheduleTick(new O('d', P, 7, 0, 5)); c.removeTicksIf((o) => o.type === 'd'); chk(!c.isQueued(P, 'd') && c.getTickCount() === 1, 'removeTicksIf');
  const lk = (s) => (s === 'bad' ? null : s), now = 100;
  const nbt = c.toNbt(now, (t) => t), e = nbt.value[0];
  chk(N.intValue(N.get(e, 't')) === 10 - now && N.get(e, 'i').value === 'a' && N.intValue(N.get(e, 'x')) === 1, 'toNbt delay relative to now');
  const list = N.list([]); N.listAdd(list, e);
  const far = N.copy(e); N.put(far, 'x', N.int(99)); N.listAdd(list, far);
  const bad = N.copy(e); N.put(bad, 'i', N.string('bad')); N.listAdd(list, bad);
  const r = T.ChunkTickScheduler.create(list, lk, { x: 0, z: 0 });
  chk(r.getTickCount() === 1 && r.isQueued(P, 'a'), 'create filters other chunks and unknown types');
  r.disable(200); chk(r.peekNextTick().triggerTick === 200 + (10 - now) && r.getTickCount() === 1, 'disable queues loaded ticks');
  const two = N.list([]); const e2 = N.copy(e); N.put(e2, 'x', N.int(2)); N.listAdd(two, e); N.listAdd(two, e2);
  const d2 = T.ChunkTickScheduler.create(two, lk, { x: 0, z: 0 }); d2.disable(0);
  chk(d2.pollNextTick().pos.x === 1 && d2.pollNextTick().pos.x === 2, 'disable keeps saved order');
  const s = T.SimpleTickScheduler.tick(list, lk, { x: 0, z: 0 });
  s.scheduleTick(new O('a', P, 50, 2, 1)); s.scheduleTick(new O('z', P, 50, 2, 2));
  chk(s.getTickCount() === 2 && s.getTicks()[1].delay === 0 && s.getTicks()[1].priority === 2 && s.isQueued(P, 'z'), 'simple scheduler');
  chk(N.intValue(N.get(s.toNbt(0, (t) => t).value[1], 'p')) === 2, 'simple toNbt');
  const a = new T.ChunkTickScheduler(), b = new T.ChunkTickScheduler();
  const mt = new T.MultiTickScheduler((p) => (p.x < 16 ? a : b));
  mt.scheduleTick(new O('q', { x: 3, y: 0, z: 0 }, 1, 0, 0)); mt.scheduleTick(new O('q', { x: 20, y: 0, z: 0 }, 1, 0, 0));
  chk(a.getTickCount() === 1 && b.getTickCount() === 1 && mt.isQueued({ x: 20, y: 0, z: 0 }, 'q') && !mt.isQueued({ x: 20, y: 0, z: 0 }, 'r') && !mt.isTicking(P, 'q'), 'multi routes by position');
  const E = T.EmptyTickSchedulers.getClientTickScheduler(); E.scheduleTick(new O('q', P, 1, 0, 0));
  chk(E.getTickCount() === 0 && !E.isQueued(P, 'q') && T.EmptyTickSchedulers.getReadOnlyTickScheduler().getTickCount() === 0, 'empty');
  chk([c, s, mt, E].every((x) => T.TickScheduler.methods.every((m) => typeof x[m] === 'function')) && typeof E.isTicking === 'function' && typeof s.toNbt === 'function' && T.QueryableTickScheduler.methods[0] === 'isTicking' && T.SerializableTickScheduler.methods[0] === 'toNbt' && T.BasicTickScheduler.extends === T.TickScheduler, 'interfaces');
  const g = T.fromPending([{ x: 5, y: 1, z: 5, at: 12, pri: 0, seq: 0 }, { x: 40, y: 1, z: 5, at: 12, pri: 0, seq: 1 }]);
  chk(g.size === 2 && g.get('0,0').getTickCount() === 1 && g.get('2,0').getTickCount() === 1, 'fromPending groups by chunk');
  return f;
}
const bad = trial(); if (bad.length) { console.log('FAIL', bad.join('; ')); process.exit(1); }
const brk = [
  ['trigger order', (s) => s.replace('(a.triggerTick - b.triggerTick) || (a.priority', '(a.priority - b.priority) || (a.triggerTick - a.triggerTick) || (a.priority')],
  ['dedup', (s) => s.replace('if (!this.queued.has(k)) { this.queued.add(k); this.queueTick(o); }', 'this.queueTick(o);')],
  ['poll unqueues', (s) => s.replace('this.queued.delete(OrderedTick.hashKey(o)); return o;', 'return o;')],
  ['relative delay', (s) => s.replace('o.triggerTick - now', 'o.triggerTick')],
  ['chunk filter', (s) => s.replace('(t.pos.x >> 4) === chunkPos.x &&', '')],
  ['simple delay', (s) => s.replace('new Tick(o.type, o.pos, 0, o.priority)', 'new Tick(o.type, o.pos, o.triggerTick, o.priority)')],
  ['multi route', (s) => s.replace('this.mapper(o.pos).scheduleTick(o)', 'this.mapper({ x: 0, y: 0, z: 0 }).scheduleTick(o)')],
  ['disable', (s) => s.replace('now, s++', 'now, -s++')],
];
let caught = 0;
for (const [n, fn] of brk) {
  let r; try { r = trial((file, src) => file === '16bt_ticks.js' ? fn(src) : src); } catch (e) { r = ['threw']; }
  if (r.length) { caught++; console.log('  ✓ break caught: ' + n); } else console.log('NOT CAUGHT', n);
}
console.log(`ticks11776check: 22 assertions, ${bad.length} failures, ${caught} breaks caught`);
process.exit(caught === brk.length ? 0 : 1);
