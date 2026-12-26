#!/usr/bin/env node
// recipefill13569check.mjs — #13569: RB.fill vs 1.18.2 InputSlotFiller (.decomp net/minecraft/recipe/InputSlotFiller.java):
// matcher sees main inventory only (PlayerInventory.populateRecipeFinder) and only unenchanted/undamaged/unnamed stacks; a grid
// that already matches the recipe gets +1 per click (getAmountToFill) and refuses when a stack is at its cap; canReturnInputs
// gates the whole fill; fillInputSlot takes from the first plain untagged main stack. Every behaviour is cut by a source break.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, ASSETS } from './loadsrc.mjs';
const rd = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(patch) {
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '15n_recipebook.js'], patch: patch ? (f, s) => (f === '15n_recipebook.js' ? patch(s) : s) : undefined });
  M.Items.init({ items: readFileSync(join(ASSETS, 'items.bin')).toString('base64'), itemsBytes: rd('items.meta.json').rawBytes });
  M.Recipes.init({ recipes: readFileSync(join(ASSETS, 'recipes.bin')).toString('base64'), recipesBytes: rd('recipes.meta.json').jsonBytes });
  const U = M.RecipeBookUI, R = M.Recipes, I = M.Inventory, o = {};
  const rec = (n) => R.byType[R.SHAPED].find((r) => r.id.replace('minecraft:', '') === n);
  const ct = rec('crafting_table'), id = (n) => M.Items.names.indexOf(n);
  const mkGrid = (n) => { const a = new Array(n).fill(null); return { get: (i) => a[i], set: (i, s) => { a[i] = I.isEmpty(s) ? null : s; }, a }; };
  const planks = id('oak_planks');
  const run = (setup, all) => { const inv = I.create(), g = mkGrid(4); setup(inv, g); const r = U.fill(inv, g, 2, 2, ct, all); return { r, inv, g }; };
  // 1. a second click on a matching grid adds one more to each slot (getAmountToFill: min grid count + 1)
  let x = run((inv, g) => { inv.slots[0] = I.stack(planks, 20); }, false);
  U.fill(x.inv, x.g, 2, 2, ct, false);
  o.second = x.g.a.every((s) => s && s.n === 2) && x.inv.slots[0].n === 12;
  // 2. offhand is not in the matcher (PlayerInventory.populateRecipeFinder = main only)
  x = run((inv) => { inv.slots[I.OFFHAND] = I.stack(planks, 8); }, false);
  o.offhand = x.r === false && x.g.a.every((s) => !s) && x.inv.slots[I.OFFHAND].n === 8;
  // 3. enchanted / damaged / named stacks are not usable
  x = run((inv) => { inv.slots[0] = I.stack(planks, 8, 0, { Enchantments: [{ id: 'minecraft:unbreaking', lvl: 1 }] }); }, false);
  o.enchanted = x.r === false && x.g.a.every((s) => !s);
  x = run((inv) => { inv.slots[0] = I.stack(planks, 8, 0, { display: { Name: '"x"' } }); }, false);
  o.named = x.r === false && x.g.a.every((s) => !s);
  // 4. canReturnInputs: grid holds junk, inventory has no room for it -> nothing moves
  x = run((inv, g) => { for (let i = 0; i < 36; i++) inv.slots[i] = I.stack(id('cobblestone'), 64); inv.slots[1] = I.stack(planks, 64); g.a[0] = I.stack(id('stick'), 3); }, false);
  o.noRoom = x.r === false && x.g.a[0] && x.g.a[0].n === 3 && x.inv.slots[1].n === 64;
  // 5. stack at its cap: matching grid of 64 planks cannot grow (min(count, max) < count + 1)
  x = run((inv, g) => { for (let i = 0; i < 4; i++) g.a[i] = I.stack(planks, 64); inv.slots[0] = I.stack(planks, 64); }, false);
  o.cap = x.r === false && x.g.a.every((s) => s.n === 64);
  // 6. shift from a mismatched grid: junk returns, all craftable copies placed (countCrafts)
  x = run((inv, g) => { inv.slots[0] = I.stack(planks, 10); g.a[2] = I.stack(id('stick'), 2); }, true);
  o.shift = x.g.a.every((s) => s && s.n === 2) && x.inv.slots[0].n === 2 && x.inv.slots.some((s) => s && s.i === id('stick') && s.n === 2);
  // 7. a failed match still returns the grid to the inventory (returnInputs(true))
  x = run((inv, g) => { g.a[0] = I.stack(id('stick'), 2); }, false);
  o.failReturns = x.r === false && x.g.a.every((s) => !s) && x.inv.slots.some((s) => s && s.i === id('stick') && s.n === 2);
  // 8. fillInputSlot takes from the first plain untagged stack, skipping a tagged one before it
  x = run((inv) => { inv.slots[0] = I.stack(planks, 5, 0, { Foo: 1 }); inv.slots[1] = I.stack(planks, 5); }, false);
  o.firstPlain = x.r === true && x.inv.slots[0].n === 5 && x.inv.slots[1].n === 1;
  return o;
}
const base = trial(); const KEYS = Object.keys(base);
for (const k of KEYS) ok(base[k] === true, 'fill behaviour: ' + k);
const BR = [
  ['plusOne', 'if (amount < 64) amount++;', '', ['second']],
  ['offhand', 'for (i = 0; i < I.MAIN; i++) add(inv.slots[i]);', 'for (i = 0; i < I.MAIN; i++) add(inv.slots[i]); add(inv.slots[I.OFFHAND]);', ['offhand']],
  ['enchanted', 'if (t && ((t.Enchantments && t.Enchantments.length) || (t.display && t.display.Name !== undefined))) return false;', '', ['enchanted', 'named']],
  ['canReturn', 'if (!creative && !RB.canReturn(inv, grid, nSlots)) return false;', '', ['noRoom']],
  ['cap', 'Math.min(count, I.maxStackSize(g0)) < g0.n + 1', 'false', ['cap']],
  ['failReturn', 'if (!RB.assign(av, rec, 1)) { RB.returnGrid(inv, grid, nSlots); return false; }', 'if (!RB.assign(av, rec, 1)) return false;', ['failReturns']],
  ['plainFirst', 'st.t === undefined && RB.plainStack(st)', 'true', ['firstPlain']],
  ['shiftCount', 'if (all) amount = count;', 'if (false) amount = count;', ['shift']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((s) => { if (s.includes(a)) { hit = true; return s.split(a).join(b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(`recipefill13569check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
