#!/usr/bin/env node
// recipefillsweep13569check.mjs — #13569: sweep EVERY shaped/shapeless crafting recipe through RB.fill (the real recipe data):
// inventory holding the ingredients -> single click and shift click on a 3x3 table: the grid must satisfy the recipe through
// Recipes.shapedMatches / shapelessMatches, hold exactly one (or the shift amount) per ingredient cell, and items must be conserved
// (inventory + grid unchanged per item). Then it breaks the filler's alignment / return / conservation and counts the catches.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, ASSETS } from './loadsrc.mjs';
const rd = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
function sweep(patch) {
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '15n_recipebook.js'], patch: patch ? (f, s) => (f === '15n_recipebook.js' ? patch(s) : s) : undefined });
  M.Items.init({ items: readFileSync(join(ASSETS, 'items.bin')).toString('base64'), itemsBytes: rd('items.meta.json').rawBytes });
  M.Recipes.init({ recipes: readFileSync(join(ASSETS, 'recipes.bin')).toString('base64'), recipesBytes: rd('recipes.meta.json').jsonBytes });
  const U = M.RecipeBookUI, R = M.Recipes, I = M.Inventory, N = M.Items.names.length, bad = [];
  let n = 0;
  const pickFor = (ing) => { for (let i = 1; i < N; i++) if (R.ingredientMatches(ing, { i, n: 1, d: 0, t: null })) return i; return -1; };
  const tally = (inv, g) => { const t = {}; const add = (s) => { if (s && !I.isEmpty(s)) t[s.i] = (t[s.i] || 0) + s.n; }; for (let i = 0; i < I.SIZE; i++) add(inv.slots[i]); g.a.forEach(add); return JSON.stringify(Object.entries(t).sort()); };
  for (const type of [R.SHAPED, R.SHAPELESS]) for (const rec of R.byType[type]) {
    if (!U.fits(rec, 3, 3)) continue;
    const ings = type === R.SHAPED ? rec.k : rec.in; const items = new Set(); const uses = {};
    let skip = false;
    for (const g of ings) { if (g < 0) continue; const p = pickFor(g); if (p < 0) { skip = true; break; } items.add(p); uses[p] = (uses[p] || 0) + 1; }
    if (skip) continue;
    for (const all of [false, true]) {
      const inv = I.create(), a = new Array(9).fill(null);
      const grid = { get: (i) => a[i], set: (i, s) => { a[i] = I.isEmpty(s) ? null : s; }, a };
      let s = 0; for (const p of items) { const mx = I.maxStackSize({ i: p, n: 1, d: 0, t: null }); for (let left = 9; left > 0; left -= mx) inv.slots[s++] = I.stack(p, Math.min(left, mx)); }
      const JUNK = M.Items.names.indexOf('bedrock'); if (!items.has(JUNK)) a[8] = I.stack(JUNK, 2);
      const before = tally(inv, grid); n++;
      let want = 99; for (const p of items) want = Math.min(want, Math.floor(9 / uses[p]), I.maxStackSize({ i: p, n: 1, d: 0, t: null })); if (!all) want = 1;
      const r = U.fill(inv, grid, 3, 3, rec, all, false);
      const cells = a.map((x) => (x ? I.copy(x) : I.EMPTY));
      const matched = type === R.SHAPED ? R.shapedMatches(rec, cells, 3, 3) : R.shapelessMatches(rec, cells, 3, 3);
      const nonEmpty = a.filter(Boolean);
      const cnt = nonEmpty.length ? nonEmpty[0].n : 0;
      const uniform = nonEmpty.every((x) => x.n === cnt);
      if (!r || !matched || !uniform || cnt < 1 || cnt !== want || tally(inv, grid) !== before) bad.push((rec.id || '?') + (all ? ' shift' : ' click') + ` r=${r} m=${matched} u=${uniform} c=${cnt}`);
    }
  }
  { // an unmakeable recipe: fill refuses but the junk in the grid is still returned to the inventory
    const rec = R.byType[R.SHAPED][0], inv = I.create(), a = new Array(9).fill(null), JUNK = M.Items.names.indexOf('bedrock');
    const grid = { get: (i) => a[i], set: (i, s) => { a[i] = I.isEmpty(s) ? null : s; }, a }; a[4] = I.stack(JUNK, 2); n++;
    const r = U.fill(inv, grid, 3, 3, rec, false, false);
    if (r !== false || a.some(Boolean) || !inv.slots.some((x) => x && x.i === JUNK && x.n === 2)) bad.push('unmakeable: grid not returned');
  }
  return { n, bad };
}
const base = sweep();
if (base.n < 400 || base.bad.length) { console.log('FAIL swept ' + base.n + ' fills; ' + base.bad.length + ' bad: ' + base.bad.slice(0, 5).join(' | ')); process.exit(1); }
const BR = [
  ['alignment shifted', 'RB.alignRecipeToGrid = function (gw, gh, resultSlot, rec, ings) {', 'RB.alignRecipeToGrid = function (gw, gh, resultSlot, rec, ings) { ings = ings.slice().reverse();'],
  ['returns grid dropped', 'RB.returnGrid(inv, grid, nSlots); return false; }', 'return false; }'],
  ['matcher always one', 'for (var n = 64; n >= 1; n--)', 'for (var n = 1; n >= 1; n--)'],
  ['assign ignores amount', 'left[k] >= n &&', 'left[k] >= 1 &&'],
];
let caught = 0;
for (const [name, from, to] of BR) {
  let hit = true; let r;
  try { r = sweep((s) => { if (!s.includes(from)) { hit = false; return s; } return s.replace(from, to); }); } catch (e) { r = { bad: ['threw'] }; }
  if (!hit) { console.log('FAIL break target missing: ' + name); process.exit(1); }
  if (r.bad.length) caught++; else console.log('NOT CAUGHT: ' + name);
}
if (caught !== BR.length) { console.log(`FAIL only ${caught}/${BR.length} breaks caught`); process.exit(1); }
console.log(`${caught} breaks caught · ${base.n} fills swept, 0 bad`);
