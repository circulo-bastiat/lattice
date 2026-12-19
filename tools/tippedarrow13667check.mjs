#!/usr/bin/env node
// tippedarrow13667check.mjs — #13667: TippedArrowRecipe.craft copies only Potion + CustomPotionEffects (.decomp TippedArrowRecipe.java).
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
  const st = (n, tag) => { const s = Inv.stack(NS.Items.names.indexOf(n), 1, 0); return tag ? Inv.withTag(s, tag) : s; };
  const grid = new Array(9).fill(null).map(() => st('arrow'));
  grid[4] = st('lingering_potion', { Potion: 'minecraft:poison', CustomPotionEffects: [{ Id: 1, Amplifier: 0, Duration: 100 }],
    CustomPotionColor: 255, display: { Name: '{"text":"x"}' }, Enchantments: [{ id: 'minecraft:sharpness', lvl: 1 }] });
  const out = R.craft(grid, 3, 3);
  chk(!Inv.isEmpty(out) && NS.Items.names[out.i] === 'tipped_arrow' && out.n === 8, 'eight tipped arrows');
  const t = (!Inv.isEmpty(out) && Inv.tagOf(out)) || {};
  chk(t.Potion === 'minecraft:poison', 'Potion kept: ' + JSON.stringify(t));
  chk(t.CustomPotionEffects && t.CustomPotionEffects.length === 1 && t.CustomPotionEffects[0].Duration === 100, 'CustomPotionEffects kept');
  chk(Object.keys(t).sort().join() === 'CustomPotionEffects,Potion', 'nothing else copied: ' + Object.keys(t).join());
  return f;
}
const base = scenario(null);
if (base.length) { console.log('FAIL baseline:\n  ' + base.join('\n  ')); process.exit(1); }
const B = {
  'whole tag cloned': (NS) => { const a = NS.Recipes.specials.tippedarrow.assemble; NS.Recipes.specials.tippedarrow.assemble = function (g) { return NS.Inventory.withTag(NS.Inventory.stack(NS.Items.names.indexOf('tipped_arrow'), 8, 0), NS.Inventory.cloneTag(NS.Inventory.tagOf(g[4]))); }; },
  'potion dropped': (NS) => { NS.Recipes.specials.tippedarrow.assemble = function () { return NS.Inventory.stack(NS.Items.names.indexOf('tipped_arrow'), 8, 0); }; },
  'effects dropped': (NS) => { const a = NS.Recipes.specials.tippedarrow.assemble; NS.Recipes.specials.tippedarrow.assemble = function (g) { const o = a(g); const t = NS.Inventory.cloneTag(NS.Inventory.tagOf(o)); delete t.CustomPotionEffects; return NS.Inventory.withTag(NS.Inventory.stack(o.i, 8, 0), t); }; },
};
let caught = 0;
for (const [n, p] of Object.entries(B)) { if (scenario(p).length) caught++; else console.log('NOT CAUGHT: ' + n); }
console.log(`tippedarrow13667check: ${caught} breaks caught (of ${Object.keys(B).length})`);
process.exit(caught === Object.keys(B).length ? 0 : 1);
