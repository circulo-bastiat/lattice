#!/usr/bin/env node
// workstationquickmovecheck.mjs — #13598: shift-click routing of LoomScreenHandler, CartographyTableScreenHandler
// and StonecutterScreenHandler.transferSlot (.decomp), through the real Menu.doClick QUICK_MOVE.
// Breaks its own expectations ("<n> breaks caught", D-30).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else if (fails.length < 30) fails.push(m); };
console.log('workstationquickmovecheck — #13598');
const NS = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '14g_menu.js', '14g2_invclasses.js', '07zzq_loom.js'] });
const A = (f) => join(MCLITE_ROOT, 'assets', f);
const rd = (f) => JSON.parse(readFileSync(A(f), 'utf8'));
NS.Items.init({ items: readFileSync(A('items.bin')).toString('base64'), itemsBytes: rd('items.meta.json').rawBytes });
NS.Recipes.init({ recipes: readFileSync(A('recipes.bin')).toString('base64'), recipesBytes: rd('recipes.meta.json').jsonBytes });
const Inv = NS.Inventory, Menu = NS.Menu, I = (n, c = 1) => Inv.stack(NS.Items.of(n), c);

// put `stack` in player-inventory slot (menu slot `slot`), shift-click it, report where it went
function shift(make, slot, stack, pre) {
  const p = { inventory: Inv.create() };
  const m = make(p.inventory);
  if (pre) pre(m);
  Menu.slotSet(m.slots[slot], stack);
  Menu.doClick(m, slot, 0, Menu.QUICK_MOVE, p);
  const at = {};
  m.slots.forEach((s, i) => { if (Menu.slotHas(s)) at[i] = NS.Items.nameOf(Menu.slotGet(s).i) + 'x' + Menu.slotGet(s).n; });
  return at;
}
const has = (at, i, v) => at[i] === v;
function suite(E) {
  const loom = (inv) => Menu.loomMenu(inv), cart = (inv) => Menu.cartographyMenu(inv), sc = (inv) => Menu.stonecutterMenu(inv, null);
  // loom: 0 banner 1 dye 2 pattern 3 out; 4..30 backpack 31..39 hotbar
  let a = shift(loom, 4, I('white_banner'));            ok(has(a, 0, 'white_bannerx1') && !a[4], 'loom: banner -> slot 0');
  a = shift(loom, 4, I('red_dye', 3));                  ok(has(a, 1, 'red_dyex3') && !a[4], 'loom: dye -> slot 1');
  a = shift(loom, 4, I('flower_banner_pattern'));       ok(has(a, 2, 'flower_banner_patternx1') && !a[4], 'loom: pattern item -> slot 2');
  a = shift(loom, 4, I('stick', 2));                    ok(has(a, 31, 'stickx2') && !a[4], 'loom: backpack other -> hotbar');
  a = shift(loom, 31, I('stick', 2));                   ok(has(a, 4, 'stickx2') && !a[31], 'loom: hotbar other -> backpack');
  a = shift(loom, 0, I('white_banner'));                ok(has(a, 4, 'white_bannerx1') && !a[0], 'loom: banner slot -> inventory, forward from 4');
  // cartography: 0 map 1 material 2 result; 3..29 backpack 30..38 hotbar
  a = shift(cart, 3, I('filled_map'));                  ok(has(a, 0, 'filled_mapx1') && !a[3], 'cart: filled_map -> slot 0');
  a = shift(cart, 3, I('paper', 4));                    ok(has(a, 1, 'paperx4') && !a[3], 'cart: paper -> slot 1');
  a = shift(cart, 3, I('glass_pane', 4));               ok(has(a, 1, 'glass_panex4') && !a[3], 'cart: glass pane -> slot 1');
  a = shift(cart, 3, I('map', 2));                      ok(has(a, 1, 'mapx2') && !a[3], 'cart: empty map -> slot 1');
  a = shift(cart, 3, I('stick'));                       ok(has(a, 30, 'stickx1') && !a[3], 'cart: other backpack -> hotbar');
  a = shift(cart, 30, I('stick'));                      ok(has(a, 3, 'stickx1') && !a[30], 'cart: other hotbar -> backpack');
  a = shift(cart, 0, I('filled_map'));                  ok(!a[0] && Object.keys(a).length === 1, 'cart: map slot -> inventory');
  // stonecutter: 0 input 1 output; 2..28 backpack 29..37 hotbar
  a = shift(sc, 2, I('stone', 3));                      ok(has(a, 0, 'stonex3') && !a[2], 'stonecutter: recipe input -> slot 0');
  a = shift(sc, 2, I('stick', 3));                      ok(has(a, 29, 'stickx3') && !a[2], 'stonecutter: no recipe, backpack -> hotbar');
  a = shift(sc, 29, I('stick', 3));                     ok(has(a, 2, 'stickx3') && !a[29], 'stonecutter: no recipe, hotbar -> backpack');
  a = shift(sc, 0, I('stone', 3));                      ok(!a[0] && Object.keys(a).length === 1, 'stonecutter: input -> inventory');
  // taking the stonecutter result by shift-click spends one input and fills the inventory
  {
    const p = { inventory: Inv.create() }, m = sc(p.inventory);
    m.input.set(0, I('stone', 5)); m.refresh(); m.onButtonClick(0);
    const per = m.output.get(0) ? m.output.get(0).n : -1;
    Menu.doClick(m, 1, 0, Menu.QUICK_MOVE, p);
    let n = 0; for (let i = 0; i < 36; i++) { const s = Inv.getItem(p.inventory, i); if (s && !Inv.isEmpty(s)) n += s.n; }
    // vanilla repeats quickMoveStack while the result matches: all 5 inputs are cut
    ok(n === 5 * per && !m.input.get(0), 'stonecutter: shift-click result repeats, cuts every input into the inventory');
  }
  // smithing (ForgingScreenHandler): 0 base 1 addition 2 result; 3..29 backpack 30..38 hotbar
  const sm = (inv) => Menu.smithingMenu(inv);
  a = shift(sm, 3, I('netherite_ingot'));               ok(has(a, 1, 'netherite_ingotx1') && !a[3], 'smithing: addition -> slot 1');
  a = shift(sm, 3, I('diamond_sword'));                 ok(has(a, 0, 'diamond_swordx1') && !a[3], 'smithing: base -> slot 0');
  a = shift(sm, 0, I('diamond_sword'));                 ok(has(a, 3, 'diamond_swordx1') && !a[0], 'smithing: base slot -> inventory');
  {
    const p = { inventory: Inv.create() }, m = sm(p.inventory);
    m.input.set(0, I('diamond_sword')); m.input.set(1, I('netherite_ingot')); m.refresh();
    Menu.doClick(m, 2, 0, Menu.QUICK_MOVE, p);
    let found = false; for (let i = 0; i < 36; i++) { const s = Inv.getItem(p.inventory, i); if (s && !Inv.isEmpty(s) && NS.Items.nameOf(s.i) === 'netherite_sword') found = true; }
    ok(found && !m.input.get(0) && !m.input.get(1), 'smithing: shift-click result upgrades, consumes both inputs');
  }
  return pass;
}
const before = pass; suite();
const real = pass - before, total = 22;
ok(real === total, `real run passes all ${total} (got ${real})`);

// breaks: flip a router and the same suite must lose assertions
let breaks = 0, caught = 0;
const brk = (c, m) => { breaks++; if (c) caught++; else fails.push('break not caught: ' + m); };
for (const [name, patch] of [
  ['loom: banner test never matches', () => { const o = NS.Loom.isBanner; NS.Loom.isBanner = () => false; return () => { NS.Loom.isBanner = o; }; }],
  ['loom: pattern item never matches', () => { const o = NS.Loom.isPatternItem; NS.Loom.isPatternItem = () => false; return () => { NS.Loom.isPatternItem = o; }; }],
  ['stonecutter: no recipes', () => { const o = NS.Recipes.stonecuttingFor; NS.Recipes.stonecuttingFor = () => []; return () => { NS.Recipes.stonecuttingFor = o; }; }],
  ['moveItemStackTo refuses', () => { const o = Menu.moveItemStackTo; Menu.moveItemStackTo = () => false; return () => { Menu.moveItemStackTo = o; }; }],
]) {
  const undo = patch(), b = pass, f = fails.length;
  suite();
  const gained = pass - b; pass = b; fails.length = f;
  undo();
  brk(gained < total, name);
}
console.log(` assertions passed .. ${pass}`);
console.log(` failures ........... ${fails.length}`);
fails.forEach((f) => console.log('  FAIL ' + f));
console.log(` ${caught} breaks caught`);
if (fails.length || caught !== breaks) process.exit(1);
