#!/usr/bin/env node
// bookclone13667check.mjs — #13667: BookCloningRecipe.getRemainder keeps the written book (count 1) in its grid cell (.decomp BookCloningRecipe.java).
import { readFileSync } from 'node:fs';
import { loadEngine, initRegistry, ASSETS } from './loadsrc.mjs';
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '02n_nbt.js', '02o_net.js', '02q_recipeclasses.js', '14f_inventory.js', '14g_menu.js', '14g2_invclasses.js'];
const rd = (f) => JSON.parse(readFileSync(ASSETS + '/' + f, 'utf8'));
const b64 = (f) => readFileSync(ASSETS + '/' + f).toString('base64');
function scenario(patch) {
  const NS = loadEngine({ extra: EXTRA, dom: false, patch: patch ? (f, s) => (f === '14g_menu.js' ? patch(s) : s) : undefined }); initRegistry(NS);
  NS.Items.init({ items: b64('items.bin'), itemsBytes: rd('items.meta.json').rawBytes });
  NS.Recipes.init({ recipes: b64('recipes.bin'), recipesBytes: rd('recipes.meta.json').jsonBytes });
  const Inv = NS.Inventory, M = NS.Menu, f = [], chk = (c, m) => { if (!c) f.push(m); };
  const st = (n, c, tag) => { const s = Inv.stack(NS.Items.names.indexOf(n), c || 1, 0); return tag ? Inv.withTag(s, tag) : s; };
  const g = M.arrayContainer(9);
  g.set(0, st('written_book', 1, { title: 'x', generation: 0 })); g.set(1, st('writable_book')); g.set(2, st('writable_book'));
  M.craftingTaken(g, 9);
  const k = g.get(0);
  chk(k && !Inv.isEmpty(k) && NS.Items.names[k.i] === 'written_book' && k.n === 1, 'written book stays');
  chk(k && Inv.tagOf(k) && Inv.tagOf(k).title === 'x', 'its tag stays');
  chk(!g.get(1) || Inv.isEmpty(g.get(1)), 'blank consumed');
  const h = M.arrayContainer(9);
  h.set(0, st('written_book', 1, { generation: 0 })); h.set(1, st('stick'));
  M.craftingTaken(h, 9);
  chk(!h.get(0) || Inv.isEmpty(h.get(0)), 'no keep without the recipe shape');
  return f;
}
const base = scenario(null);
if (base.length) { console.log('FAIL baseline:\n  ' + base.join('\n  ')); process.exit(1); }
const B = {
  'remainder removed': (s) => s.replace("if (i === wbCell) keep", "if (false) keep"),
  'always keep written': (s) => s.replace("if (wbOther) wbCell = -1;", ""),
  'tag dropped': (s) => s.replace("s.t ? JSON.parse(JSON.stringify(s.t)) : undefined", "undefined"),
};
let caught = 0;
for (const [n, p] of Object.entries(B)) { if (scenario(p).length) caught++; else console.log('NOT CAUGHT: ' + n); }
console.log(`bookclone13667check: ${caught} breaks caught (of ${Object.keys(B).length})`);
process.exit(caught === Object.keys(B).length ? 0 : 1);
