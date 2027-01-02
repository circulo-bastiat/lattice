#!/usr/bin/env node
// shiftcraftcheck.mjs -- #14364 (found by playthrough1check, #14138): shift-clicking a crafting RESULT crafts every batch the grid allows.
//
//   node tools/shiftcraftcheck.mjs [--verbose]
//
// Vanilla's QUICK_MOVE loops `quickMoveStack` until the slot no longer holds the item it just moved, and the result slot is recomputed from the
// grid after each take (`slotsChanged`). Menu.QUICK_MOVE looped, but nothing recomputed the result, so the slot was empty after the first batch
// and one shift-click crafted ONE batch (the playthrough check repeated the click as a workaround). The fix is Menu.refreshCraftResult, called
// inside the loop. Both grids are driven here (the player's 2x2 and the crafting table's 3x3) through the real Menu.doClick.
// ANTI-VACUITY: the same drive is repeated with Menu.refreshCraftResult turned into a no-op (the bug itself); it must craft ONE batch and the
// check must see that, printing "<n> breaks caught".
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

const ASSETS = join(MCLITE_ROOT, 'assets');
const VERBOSE = process.argv.includes('--verbose');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const b64 = (f) => readFileSync(join(ASSETS, f)).toString('base64');
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '14g_menu.js', '14g2_invclasses.js', '07c_blockentity.js', '13_input.js', '15_hud.js'];
const MCL = loadEngine({ extra: EXTRA, dom: false });
MCL.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
MCL.Recipes.init({ recipes: b64('recipes.bin'), recipesBytes: rdj('recipes.meta.json').jsonBytes });
MCL.BlockEntities.init();
const Inv = MCL.Inventory, M = MCL.Menu, H = MCL.Hud, S = MCL.States;
const st = (n, c) => Inv.stack(n, c === undefined ? 1 : c);

let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('   ✓ ' + m); } else fails.push(m); };
const lines = [];   // the suite row shows the FIRST output line, so the summary (with "<n> breaks caught") is printed first, details after
const brk = (c, m) => { breaks++; if (c) { pass++; lines.push('  ✓ break caught: ' + m); } else fails.push('break NOT caught: ' + m); };
const count = (inventory, name) => { let t = 0; for (let i = 0; i < Inv.SIZE; i++) { const s = Inv.getItem(inventory, i); if (s && !Inv.isEmpty(s) && MCL.Items.nameOf(s.i) === name) t += s.n; } return t; };

/** Three planks in each of two stacked cells (a stick recipe, 4 sticks a batch): shift-click the result once; returns {sticks, gridLeft}. */
function shiftOnce(kind) {
  const P = { menu: { inventory: Inv.create() } }; MCL.Player = P;
  let m, w, a, b;
  if (kind === '3x3') { MCL.World = { getBlock: () => S.stateOf('crafting_table') }; H.openCraftingTable(0, 0, 0); m = H.craftingMenu; w = 3; a = 0; b = 3; }
  else { P.menu = M.playerMenu(Inv.create(), P); m = P.menu; w = 2; a = 0; b = 2; }
  m.grid.set(a, st('oak_planks', 3)); m.grid.set(b, st('oak_planks', 3));
  H.refreshGridResult(m, w * w, w, w);
  const first = M.slotGet(m.slots[0]);
  if (Inv.isEmpty(first) || MCL.Items.nameOf(first.i) !== 'stick') return { setup: false };
  M.doClick(m, 0, 0, M.QUICK_MOVE, {});
  const left = (Inv.isEmpty(m.grid.get(a)) ? 0 : m.grid.get(a).n) + (Inv.isEmpty(m.grid.get(b)) ? 0 : m.grid.get(b).n);
  const r = { setup: true, sticks: count(m.inventory || P.menu.inventory, 'stick'), gridLeft: left };
  if (kind === '3x3') H.close();
  return r;
}

for (const kind of ['2x2', '3x3']) {
  const r = shiftOnce(kind);
  ok(r.setup, `${kind}: two stacks of 3 planks match "stick"`);
  ok(r.sticks === 12, `${kind}: ONE shift-click crafts all 3 batches = 12 sticks, got ${r.sticks}`);
  ok(r.gridLeft === 0, `${kind}: the grid is used up, got ${r.gridLeft} planks left`);
}

// ---- anti-vacuity: the bug itself (no recompute inside the loop) must be seen as ONE batch
const real = M.refreshCraftResult;
M.refreshCraftResult = function () {};
for (const kind of ['2x2', '3x3']) {
  const r = shiftOnce(kind);
  brk(r.setup && r.sticks === 4 && r.gridLeft === 4, `${kind}: without the in-loop recompute one shift-click crafts ONE batch (4 sticks, 4 planks left), got ${r.sticks}/${r.gridLeft}`);
}
M.refreshCraftResult = real;
brk(typeof real === 'function' && real.length === 1, 'Menu.refreshCraftResult exists (the fix is not a bare stub)');

console.log('shiftcraftcheck: ' + breaks + ' breaks caught, ' + pass + ' ok, ' + fails.length + ' failures (#14364)');
lines.forEach((l) => console.log(l));
if (fails.length) { console.log('FAIL shiftcraftcheck'); fails.forEach((f) => console.log('  ✗ ' + f)); process.exitCode = 1; }
