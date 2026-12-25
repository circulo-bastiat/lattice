#!/usr/bin/env node
// mapstate14174check.mjs — #14174: the held-map store (07pr) over the REAL state table: tick paints, lock/zoom/offhand/dimension/save. Breaks its own source.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILES = ['00_ns.js', '01_util.js', '01b_inflate.js', '02_blocks.js', '02b_registry.js', '02c_states.js', '07pm_mapcontent.js', '07pn_mapmarkers.js', '07pq_mapblockcolor.js', '07pr_mapstate.js'];
let asserts = 0;
function run(edit) {
  const NS = {}; globalThis.MCL = NS;
  for (const f of FILES) {
    let s = readFileSync(join(ROOT, 'src', f), 'utf8');
    if (edit && f === edit[0]) { if (!s.includes(edit[1])) throw new Error('edit target missing: ' + edit[1]); s = s.replace(edit[1], edit[2]); }
    new Function('MCL', s)(NS);
  }
  const bin = (n) => readFileSync(join(ROOT, 'assets/' + n + '.bin')).toString('base64');
  const meta = (n) => JSON.parse(readFileSync(join(ROOT, 'assets/' + n + '.meta.json'), 'utf8')).rawBytes;
  NS.Reg.init({ runtime: bin('block-runtime'), runtimeBytes: meta('block-runtime'), geometry: bin('block-geometry'), geometryBytes: meta('block-geometry') });
  const grass = NS.States.stateOf('grass_block');
  NS.World = { heightAt: () => 63, getBlock: (x, y) => (y <= 63 ? grass : 0) };
  NS.Items = { of: () => 5 }; NS.Inventory = { OFFHAND: 40 }; NS.Dim = { cur: 'overworld' };
  const MS = NS.MapState, fails = [], ok = (c, m) => { asserts++; if (!c) fails.push(m); };
  const player = (stack, slot = 0, extra = {}) => { const slots = new Array(41).fill(null); slots[slot] = stack; return { x: 0, z: 0, yaw: 0, slot: 0, inventory: { slots }, ...extra }; };
  const map = (t) => ({ i: 5, n: 1, t: { map: MS.nextId(), scale: 0, dimension: 'overworld', x: 0, z: 0, ...t } });
  const ticks = (P) => { for (let i = 0; i < 16; i++) MS.tick(P); };
  const at = (st) => st.colors[64 + 64 * 128] >> 2;
  const a = map(); ticks(player(a)); const A = MS.of(a, 0, 0).state;
  ok(at(A) === 1, 'main hand map paints grass (1)');
  const b = map(); ticks(player(b, 40)); ok(at(MS.of(b, 0, 0).state) === 1, 'offhand map paints');
  const c = map(); ticks(player(c, 3)); ok(!MS.maps[c.t.map], 'a map elsewhere in the inventory is not scanned');
  const d = map({ dimension: 'the_nether' }); ticks(player(d)); ok(at(MS.of(d, 0, 0).state) === 0, 'other dimension does not scan');
  a.t = { ...a.t, map_to_lock: true }; const oldId = a.t.map, L = MS.of(a, 0, 0);
  ok(L.id !== oldId && L.state.locked && a.t.locked === true && !('map_to_lock' in a.t) && at(L.state) === 1, 'pane lock -> new locked copy');
  NS.World.getBlock = (x, y) => (y <= 63 ? NS.States.stateOf('stone') : 0);
  ticks(player(a)); ok(at(L.state) === 1, 'locked map keeps its pixels');
  const k = map(); ticks(player(k)); const K = MS.maps[k.t.map]; K.ic = { icons: { f: 1 }, banners: {} };
  k.t = { ...k.t, map_to_lock: true }; const KL = MS.of(k, 0, 0).state;
  ok(KL.locked && KL.ic !== K.ic && KL.ic && KL.ic.icons.f === 1, 'locked copy keeps the markers, not aliased');
  const z = map(); ticks(player(z)); z.t = { ...z.t, map_scale_direction: 1 }; const Z = MS.of(z, 0, 0);
  ok(Z.state.scale === 1 && z.t.scale === 1 && at(Z.state) === 0, 'paper zoom -> new blank scale-1 map');
  const r = map(); ticks(player(r)); r.t = { ...r.t, scale: 1 }; const rid = r.t.map, Rm = MS.of(r, 0, 0);
  ok(Rm.id !== rid && Rm.state.scale === 1, 'recipe zoom (tag.scale raised) -> new scale-1 map');
  const icon = MS.playerIcon(Z.state, { x: Z.state.x, z: Z.state.z, yaw: 0 });
  ok(icon.type === 0 && icon.rotation === 8, 'facing north -> icon rotation 8');
  const json = JSON.parse(JSON.stringify(MS.toJSON())), next = MS.next;
  MS.reset(); MS.fromJSON(json);
  ok(MS.next === next && MS.maps[L.id].locked && at(MS.maps[L.id]) === 1, 'save round trip');
  return fails;
}
const fails = run(), n = asserts;
let breaks = 0;
for (const [name, a, b] of [['offhand', '[P.slot, Iv.OFFHAND]', '[P.slot]'], ['lock', 'm.state.locked ||', ''], ['dim', "m.state.dimension.replace('the_', '') !== String(dim).replace('the_', '')", 'false'],
  ['zoom', 'st.scale + zoom', 'st.scale'], ['recipe zoom', '(tag.scale | 0) - st.scale : 0', '0 : 0'], ['yaw', '+ 180) % 360', ') % 360'], ['save', 'MS.next = o.next | 0;', ''], ['lock copy', 'colors: st.colors.slice()', 'colors: new Uint8Array(16384)'], ['lock icons', 'ns.ic = JSON.parse(JSON.stringify(st.ic))', '0']]) {
  let f; try { f = run(['07pr_mapstate.js', a, b]); } catch (e) { f = [e.message]; }
  if (f.length) breaks++; else fails.push('break not caught: ' + name);
}
fails.forEach((f) => console.log('  ✗ ' + f));
console.log(`mapstate14174check: ${n} assertions, ${fails.length} fails, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
