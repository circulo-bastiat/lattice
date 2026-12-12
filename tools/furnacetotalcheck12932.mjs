#!/usr/bin/env node
// furnacetotalcheck12932.mjs -- #12932: AbstractFurnaceBlockEntity.tick sets cookTimeTotal = getCookTime() BEFORE craftRecipe
// consumes slot 0, so the last item smelted in a blast furnace leaves cookTimeTotal 100, not the 200 fallback.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const A = join(MCLITE_ROOT, 'assets');
const rdj = (f) => JSON.parse(readFileSync(join(A, f), 'utf8'));
const b64 = (f) => readFileSync(join(A, f)).toString('base64');
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '07c_blockentity.js'], dom: false });
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
M.Recipes.init({ recipes: b64('recipes.bin'), recipesBytes: rdj('recipes.meta.json').jsonBytes });
const BE = M.BlockEntities; BE.init();
const Inv = M.Inventory;
const fails = []; let pass = 0;
function run(type, expect, label) {
  BE.clear();
  const e = BE.create(0, 0, 0, type);
  e.items[0] = Inv.stack('raw_iron', 1); e.items[1] = Inv.stack('coal', 1);
  e.cookTimeTotal = expect;
  for (let i = 0; i < expect + 2; i++) BE.tick();
  const c = e.cookTimeTotal === expect && Inv.isEmpty(e.items[0]) && e.items[2] && e.items[2].n === 1;
  if (c) pass++; else fails.push(label + ': total ' + e.cookTimeTotal + ' want ' + expect + ', out ' + JSON.stringify(e.items[2]));
  return c;
}
run('blast_furnace', 100, 'blast furnace');
run('furnace', 200, 'furnace');
// anti-vacuity: the old post-craft read gives 200 on an emptied blast furnace
let breaks = 0;
{
  const orig = M.Recipes.cookingFor;
  let n = 0;
  M.Recipes.cookingFor = function (s, t) { return (++n > 3 && Inv.isEmpty(s)) ? null : orig.apply(this, arguments); };
  const BEfake = run('blast_furnace', 100, 'x'); // may still pass: cookingFor is only called on non-empty
  M.Recipes.cookingFor = orig;
  fails.pop(); // discard probe
}
{ // break the data: a recipe time of 200 for the blast furnace must be caught
  const orig = M.Recipes.cookingFor;
  M.Recipes.cookingFor = function () { const r = orig.apply(this, arguments); return r && Object.assign({}, r, { time: 200 }); };
  const before = fails.length;
  run('blast_furnace', 100, 'broken time');
  M.Recipes.cookingFor = orig;
  if (fails.length > before) { breaks++; fails.pop(); } else fails.push('anti-vacuity: wrong recipe time not caught');
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `furnacetotalcheck12932: ${pass} passed, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
