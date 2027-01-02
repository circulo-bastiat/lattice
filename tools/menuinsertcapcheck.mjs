#!/usr/bin/env node
// menuinsertcapcheck.mjs — #13448: ScreenHandler.insertItem caps a MERGE at ItemStack.getMaxCount() (not the slot's cap) and an
// EMPTY-slot fill at Slot.getMaxItemCount() (no stack argument). Real path: Menu.doClick QUICK_MOVE into the beacon payment slot.
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const A = join(MCLITE_ROOT, 'assets');
const rdj = (f) => JSON.parse(readFileSync(join(A, f), 'utf8'));
const b64 = (f) => readFileSync(join(A, f)).toString('base64');
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '14d_survival.js', '14g_menu.js', '14g2_invclasses.js',
  '07q_effects.js', '07z_potion.js', '07zzq_brewing.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js', '07f_redstone.js',
  '14b_physics.js', '07i_entitylist.js', '13_input.js', '15b_gui.js', '15_hud.js'];
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(patch) {
  const MCL = loadEngine({ extra: EXTRA, dom: false, patch: patch ? (f, s) => (f === '14g_menu.js' ? patch(s) : s) : undefined });
  MCL.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  MCL.Recipes.init({ recipes: b64('recipes.bin'), recipesBytes: rdj('recipes.meta.json').jsonBytes });
  MCL.BlockEntities.init();
  const Inv = MCL.Inventory, M = MCL.Menu, o = {};
  const p = { menu: { inventory: Inv.create() }, xpTotal: 0 };
  // a cap-1 slot holding 1 emerald: merge goes to the ITEM max (vanilla insertItem ignores the slot cap)
  const c1 = M.arrayContainer(2);
  const m = M.create([M.slot(c1, 0, { cap: 1 }), M.slot(c1, 1, {})]);
  c1.set(0, Inv.stack('emerald', 1));
  const src = Inv.stack('emerald', 40);
  M.moveItemStackTo(m, src, 0, 1, false);
  o.merge = c1.get(0).n === 41 && src.n === 0;
  // empty cap-1 slot, 64 emeralds: exactly one goes in
  const c2 = M.arrayContainer(1);
  const m2 = M.create([M.slot(c2, 0, { cap: 1 })]);
  const src2 = Inv.stack('emerald', 64);
  M.moveItemStackTo(m2, src2, 0, 1, false);
  o.fill = c2.get(0).n === 1 && src2.n === 63;
  // beacon: vanilla needs count == 1 to route a payment item into the payment slot; a stack of 5 stays in the inventory band
  const bm = M.beaconMenu(p.menu.inventory, {});
  Inv.setItem(p.menu.inventory, 0, Inv.stack('emerald', 5));
  M.doClick(bm, 28, 0, M.QUICK_MOVE, p);
  o.beaconStack = !bm.pay.get(0);
  Inv.setItem(p.menu.inventory, 0, null); Inv.setItem(p.menu.inventory, 2, Inv.stack('emerald', 1));
  M.doClick(bm, 30, 0, M.QUICK_MOVE, p);
  o.beaconOne = !!bm.pay.get(0) && bm.pay.get(0).n === 1;
  return o;
}
const base = trial();
for (const k of Object.keys(base)) ok(base[k], 'baseline ' + k);
const BR = [
  ['mergeCap', 'var cap = I.maxStackSize(st);', 'var cap = Menu.slotMaxStack(sl, st);', ['merge']],
  ['beaconCount', ' && live.n === 1) {   // vanilla', ') {   // vanilla', ['beaconStack']],
  ['fillCap', 'var cap2 = sl.cap;', 'var cap2 = 64;', ['fill']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((s) => { if (s.includes(a)) { hit = true; return s.split(a).join(b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(`menuinsertcapcheck: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
