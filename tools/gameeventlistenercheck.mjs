#!/usr/bin/env node
// gameeventlistenercheck -- #11773: net/minecraft/world/event ports (PositionSource*, dispatcher, EntityGameEventHandler),
// reached from GameEvent.emit. Each scenario is re-run with one behaviour cut; every cut must be caught.
import { loadEngine } from './loadsrc.mjs';
console.log('gameeventlistenercheck -- #11773, world/event ports');
function run(cut) {
  const f = []; let n = 0; const ok = (c, m) => { n++; if (!c) f.push(m); };
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07zzw_gameevent.js'], dom: false });
  const G = M.GameEvent;
  if (cut === 'range') G.SimpleGameEventDispatcher.prototype.dispatchTo = function (t, e, p, l) { return !!l.listen(this.world, t, e, p); };
  if (cut === 'emit') G.emit = function () { return 0; };
  if (cut === 'remove') G.SimpleGameEventDispatcher.prototype.removeListener = function () {};
  if (cut === 'type') G.PositionSourceType.ENTITY.readFromBuf = (b) => new G.BlockPositionSource(null);
  const heard = [];
  const mk = (x, r) => ({ getPositionSource: () => new G.BlockPositionSource({ x, y: 0, z: 0 }), getRange: () => r,
    listen: (w, t, e, p) => { heard.push(t); return true; } });
  const L = mk(0, 5); G.dispatcher.addListener(L);
  G.emit('step', 4, 0, 0, null); ok(heard.length === 1, 'in-range event heard');
  G.emit('step', 6, 0, 0, null); ok(heard.length === 1, 'out-of-range event not heard');
  G.dispatcher.removeListener(L); G.emit('step', 1, 0, 0, null); ok(heard.length === 1, 'removed listener silent');
  ok(G.EMPTY_DISPATCHER.isEmpty() && G.dispatcher.isEmpty(), 'empty dispatchers');
  // entity source + handler
  const ent = { x: 17.5, y: 3, z: 2 }, world = { getEntityById: (i) => (i === 7 ? ent : null) };
  const es = new G.EntityPositionSource(7);
  ok(JSON.stringify(es.getPos(world)) === '{"x":17,"y":3,"z":2}', 'entity source resolves block pos');
  const ds = {}; const at = (s) => ds[s.x + ',' + s.y + ',' + s.z] || (ds[s.x + ',' + s.y + ',' + s.z] = new G.SimpleGameEventDispatcher(world));
  const h = new G.EntityGameEventHandler({ getPositionSource: () => es, getRange: () => 1, listen: () => true }, at);
  h.onEntitySetPos(world); ok(!at({ x: 1, y: 0, z: 0 }).isEmpty(), 'handler registers in section');
  ent.x = 40; h.onEntitySetPos(world);
  ok(at({ x: 1, y: 0, z: 0 }).isEmpty() && !at({ x: 2, y: 0, z: 0 }).isEmpty(), 'handler moves between sections');
  h.onEntityRemoval(world); ok(at({ x: 2, y: 0, z: 0 }).isEmpty(), 'removal unregisters');
  // codec round trip
  const out = []; const w = { writeIdentifier: (s) => out.push(s), writeVarInt: (v) => out.push(v), writeBlockPos: (p) => out.push(p) };
  G.PositionSourceType.write(new G.EntityPositionSource(9), w);
  let i = 0; const r = { readIdentifier: () => out[i++], readVarInt: () => out[i++], readBlockPos: () => out[i++] };
  const back = G.PositionSourceType.read(r); ok(back.entityId === 9 && back.getType() === G.PositionSourceType.ENTITY, 'entity source round-trips');
  return { f, n };
}
const base = run(null);
if (base.f.length) { console.log('FAIL', base.f); process.exit(1); }
let caught = 0; for (const c of ['range', 'emit', 'remove', 'type']) { let hit = false; try { hit = run(c).f.length > 0; } catch { hit = true; } if (hit) { caught++; console.log('  ✓ break caught: ' + c); } }
console.log('gameeventlistenercheck: ' + base.n + ' assertions, 0 failures, ' + caught + ' breaks caught');
process.exit(caught === 4 ? 0 : 1);
