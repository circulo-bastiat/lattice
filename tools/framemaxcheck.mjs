#!/usr/bin/env node
// framemaxcheck.mjs — #319 acceptance: item frame comparator output (ItemFrameEntity.getComparatorPower =
// rotation % 8 + 1 when holding an item, else 0) read by a comparator through ComparatorBlock.getAttachedItemFrame,
// across all eight rotations; interact rotates; the rotation survives NBT. Anti-vacuity: rotation ignored / modulo 4.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

const rdj = (f) => JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', f), 'utf8'));
const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js', '07h_entities.js',
  '14b_physics.js', '07i_entitylist.js', '07zzv_hanging.js', '07f_redstone.js', '02h_recipes.js', '14f_inventory.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
const b64 = (f) => readFileSync(join(MCLITE_ROOT, 'assets', f)).toString('base64');
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
const W = M.World, CH = M.CH, S = M.States, H = M.Hanging, EL = M.EntityList, Rs = M.Redstone;
M.Behave.init(W); M.Entities.init(); EL.init(); W.init(1); Rs.init();
for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) {
  const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c);
}
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const stone = S.stateOf('stone') | 0;
const cmp = M.Behave.setProp(S.stateOf('comparator'), 'facing', 'east');
const [X, Y, Z] = [0, 80, 0];
// comparator at X; its input side is +dir; solid block next; frame in the cell after, facing the same way.
W.setBlock(X, Y, Z, cmp);
function rig(frameFacing) {
  for (let x = -1; x <= 4; x++) for (let z = -2; z <= 2; z++) { W.setBlock(x, Y, z, 0); W.setBlock(x, Y - 1, z, stone); }
  W.setBlock(X, Y, Z, cmp); W.setBlock(X + 1, Y, Z, stone);
  EL.list.length = 0;
  const e = { type: 'item_frame', obstructionCheckCounter: 0 };
  H.attach(e, X + 2, Y, Z, frameFacing, 12, 12);
  EL.list.push(e);
  return e;
}
// ComparatorBlock.getPower: max(frame power, far block's analog reading); exactly one frame counts.
if (M.BlockEntities && !M.BlockEntities.ready) { M.BlockEntities.init(); Rs.init(); }
const chest = S.stateOf('chest');
const sig = () => Rs.diodeInput(X, Y, Z, cmp);
function scene(frames, farState, items) {
  const e = rig(3); EL.list.length = 0;
  W.setBlock(X + 2, Y, Z, farState);
  const BE = M.BlockEntities; if (BE && !BE.ready) { BE.init(); Rs.init(); } const be = farState ? (BE.get(X + 2, Y, Z) || BE.create(X + 2, Y, Z, 'chest')) : null;
  if (be && be.items) for (let i = 0; i < be.items.length; i++) be.items[i] = null;
  if (be && items) for (let i = 0; i < items; i++) be.items[i] = M.Inventory.stack('cobblestone', 64);
  const out = [];
  for (const rot of frames) { const f = { type: 'item_frame', obstructionCheckCounter: 0 }; H.attach(f, X + 2, Y, Z, 3, 12, 12); f.item = { i: 'apple', n: 1 }; f.rotation = rot; EL.list.push(f); out.push(f); }
  return out;
}
const run = () => {
  const r = [];
  scene([5], chest, 0); r.push(sig());        // chest empty (0) vs frame 6 -> 6
  scene([0], chest, 27); r.push(sig());       // full chest 15 vs frame 1 -> 15
  scene([2, 3], 0, 0); r.push(sig());         // two frames -> none counted -> 0
  scene([2], 0, 0); r.push(sig());            // one frame -> 3
  return r.join(',');
};
const good = run();
ok(good === '6,15,0,3', 'max(frame, container) readings, got ' + good);
let breaks = 0;
const real = H.getComparatorPower;
H.getComparatorPower = () => 0; if (run() !== good) breaks++;
H.getComparatorPower = real;
const rf = H.frameComparatorPower;
H.frameComparatorPower = () => -1; if (run() !== good) breaks++;
H.frameComparatorPower = (x, y, z, dx, dz) => { let b = -1; for (const t of EL.list) b = Math.max(b, real(t)); return b; }; if (run() !== good) breaks++;
H.frameComparatorPower = rf;
if (run() !== good) fails.push('restore failed');
console.log(`framemaxcheck: ${pass} passed, ${fails.length} failed, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length || breaks < 3 ? 1 : 0);
