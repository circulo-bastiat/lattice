#!/usr/bin/env node
// repairrecipe13667check.mjs — #13667: RepairItemRecipe (.decomp net/minecraft/recipe/RepairItemRecipe.java).
// matches has no tag test (enchanted items repair); craft keeps ONLY cursed enchantments, at the higher level.
import { readFileSync } from 'node:fs';
import { loadEngine, initRegistry, ASSETS } from './loadsrc.mjs';
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '02n_nbt.js', '02o_net.js', '02q_recipeclasses.js', '14f_inventory.js'];
const rd = (f) => JSON.parse(readFileSync(ASSETS + '/' + f, 'utf8'));
const b64 = (f) => readFileSync(ASSETS + '/' + f).toString('base64');
function scenario(patch) {
  const NS = loadEngine({ extra: EXTRA, dom: false }); initRegistry(NS);
  NS.Items.init({ items: b64('items.bin'), itemsBytes: rd('items.meta.json').rawBytes });
  NS.Recipes.init({ recipes: b64('recipes.bin'), recipesBytes: rd('recipes.meta.json').jsonBytes });
  const R = NS.Recipes, Inv = NS.Inventory, f = [], chk = (c, m) => { if (!c) f.push(m); };
  if (patch) patch(NS);
  const st = (n, d, tag) => { const s = Inv.stack(NS.Items.names.indexOf(n), 1, d); return tag ? Inv.withTag(s, tag) : s; };
  const E = (id, lvl) => ({ id: 'minecraft:' + id, lvl });
  const g = () => new Array(9).fill(null);
  let grid = g(); grid[0] = st('iron_sword', 100, { Enchantments: [E('sharpness', 3)] }); grid[1] = st('iron_sword', 100);
  let out = R.craft(grid, 3, 3);
  chk(!Inv.isEmpty(out) && out.i === grid[0].i, 'an enchanted sword still repairs');
  chk(!Inv.isEmpty(out) && !Inv.hasTag(out), 'no curse, so no tag: ' + JSON.stringify(out && Inv.tagOf(out)));
  grid = g(); grid[0] = st('iron_sword', 100, { Enchantments: [E('sharpness', 3), E('vanishing_curse', 1)] });
  grid[4] = st('iron_sword', 50, { Enchantments: [E('binding_curse', 1), E('unbreaking', 2)] });
  out = R.craft(grid, 3, 3);
  const t = !Inv.isEmpty(out) && Inv.tagOf(out), L = (t && t.Enchantments) || [];
  chk(L.length === 2 && L.some((e) => e.id === 'minecraft:binding_curse' && e.lvl === 1) && L.some((e) => e.id === 'minecraft:vanishing_curse' && e.lvl === 1), 'both curses kept, nothing else: ' + JSON.stringify(L));
  return f;
}
const base = scenario(null);
if (base.length) { console.log('FAIL baseline:\n  ' + base.join('\n  ')); process.exit(1); }
const BREAKS = {
  'tagged items refused': (NS) => { const m = NS.Recipes.specials.repairitem.matches; NS.Recipes.specials.repairitem.matches = function (g) { return m(g) && !g.some((s) => s && NS.Inventory.hasTag(s)); }; },
  'curses dropped': (NS) => { const a = NS.Recipes.specials.repairitem.assemble; NS.Recipes.specials.repairitem.assemble = function (g, w, h) { const o = a(g, w, h); return NS.Inventory.stack(o.i, 1, o.d); }; },
  'all enchants kept': (NS) => { const a = NS.Recipes.specials.repairitem.assemble; NS.Recipes.specials.repairitem.assemble = function (g, w, h) { const o = a(g, w, h); return NS.Inventory.withTag(o, { Enchantments: [{ id: 'minecraft:sharpness', lvl: 3 }, { id: 'minecraft:binding_curse', lvl: 1 }] }); }; },
};
let caught = 0;
for (const [name, p] of Object.entries(BREAKS)) { if (scenario(p).length) caught++; else console.log('NOT CAUGHT: ' + name); }
console.log(`repairrecipe13667check: ${caught} breaks caught (of ${Object.keys(BREAKS).length})`);
process.exit(caught === Object.keys(BREAKS).length ? 0 : 1);
