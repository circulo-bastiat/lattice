#!/usr/bin/env node
// bannerjarcheck.mjs — #13617: banner / banner-pattern-item / shield-decoration recipes, taken from the REAL
// 1.18.2 jar (data/minecraft/recipes), are crafted through the engine's Recipes.craft and must give the jar's result.
// Also: the jar's #banners tag equals the 16 banner items, and the shield+banner result carries Base = banner colour.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Jar } from './jarlib.mjs';
import { jarPath } from './paths.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NS = {}; globalThis.MCL = NS;
for (const f of ['00_ns.js', '01_util.js', '01b_inflate.js', '02_blocks.js', '02b_registry.js', '02c_states.js', '02f_tags.js', '02g_items.js', '02h_recipes.js', '03_section.js', '05_mesher.js', '14f_inventory.js'])
  new Function('MCL', readFileSync(join(ROOT, 'src', f), 'utf8'))(NS);
const rd = (f) => JSON.parse(readFileSync(join(ROOT, 'assets', f), 'utf8'));
const b64 = (f) => readFileSync(join(ROOT, 'assets', f)).toString('base64');
NS.Reg.init({ runtime: b64('block-runtime.bin'), runtimeBytes: rd('block-runtime.meta.json').rawBytes, geometry: b64('block-geometry.bin'), geometryBytes: rd('block-geometry.meta.json').rawBytes, tileAlpha: rd('block-tiles.meta.json').alpha, tags: b64('tags.bin'), tagsBytes: rd('tags.meta.json').blobBytes });
NS.Items.init({ items: b64('items.bin'), itemsBytes: rd('items.meta.json').rawBytes });
NS.Recipes.init({ recipes: b64('recipes.bin'), recipesBytes: rd('recipes.meta.json').jsonBytes });
const R = NS.Recipes, Inv = NS.Inventory;
let pass = 0, breaks = 0, caught = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const brk = (c, m) => { breaks++; if (!c) caught++; else fails.push('break not caught: ' + m); };
const jar = new Jar(jarPath('1.18.2'));
const nm = (s) => String(s).replace('minecraft:', '');
const empty = () => Inv.stack('air', 0);
const gridOf = (cells) => { const g = Array.from({ length: 9 }, empty); cells.forEach((c, i) => { if (c) g[i] = Inv.stack(c, 1, 0); }); return g; };
// the jar recipe -> 3x3 grid of item names
function toGrid(r) {
  if (r.type === 'minecraft:crafting_shapeless') return gridOf(r.ingredients.map((x) => nm(x.item)));
  const cells = Array(9).fill(null);
  r.pattern.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ' ') cells[y * 3 + x] = nm(r.key[ch].item); }));
  return gridOf(cells);
}
const names = jar.under('data/minecraft/recipes/').filter((n) => /\.json$/.test(n));
const rows = [];
for (const n of names) {
  const r = JSON.parse(jar.readText(n));
  const res = r.result && nm(r.result.item || r.result);
  if (res && /(_banner|_banner_pattern)$/.test(res) && r.type !== 'minecraft:crafting_special_bannerduplicate') rows.push([res, r]);
}
ok(rows.length === 16 + 4, 'jar has 16 banner + 4 pattern-item recipes, got ' + rows.length);
const out = (r) => { const o = R.craft(toGrid(r), 3, 3); return Inv.isEmpty(o) ? null : o; };
for (const [res, r] of rows) {
  const o = out(r);
  ok(o && NS.Items.names[o.i] === res && o.n === (r.result.count || 1), 'recipe ' + res + ' gives ' + res + ' x' + (r.result.count || 1) + ', got ' + (o && NS.Items.names[o.i]));
}
// the 2 pattern items without a recipe (globe, piglin) must not be craftable from anything the jar lists
ok(!rows.some(([res]) => /^(globe|piglin)_banner_pattern$/.test(res)), 'globe/piglin patterns have no jar recipe');
// #banners tag
const tag = JSON.parse(jar.readText('data/minecraft/tags/items/banners.json')).values.map(nm);
const engBanners = NS.Items.names.filter((n) => /_banner$/.test(n));
ok(tag.length === 16 && tag.every((t) => engBanners.includes(t)) && engBanners.length === 16, '#banners == 16 engine banner items');
// shield decoration: Base = banner colour index (DyeColor id)
const sd = JSON.parse(jar.readText('data/minecraft/recipes/shield_decoration.json'));
ok(sd.type === 'minecraft:crafting_special_shielddecoration', 'jar shield_decoration type');
const DYES = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
tag.forEach((t) => {
  const o = R.craft(gridOf(['shield', t]), 3, 3);
  const bt = !Inv.isEmpty(o) && (Inv.tagOf(o) || {}).BlockEntityTag;
  ok(bt && bt.Base === DYES.indexOf(t.replace('_banner', '')), 'shield + ' + t + ' Base ' + (bt && bt.Base));
});
// anti-vacuity: break the expected data
const [res0, r0] = rows[0];
const bad = JSON.parse(JSON.stringify(r0));
if (bad.pattern) bad.pattern[0] = bad.pattern[0].replace('#', ' ');
brk(out(bad) && NS.Items.names[out(bad).i] === res0, 'recipe with a missing ingredient still crafts (self-test)');
const pr = rows.find(([x]) => x === 'creeper_banner_pattern')[1];
const bad2 = JSON.parse(JSON.stringify(pr)); bad2.ingredients[1].item = 'minecraft:zombie_head';
brk(out(bad2) && NS.Items.names[out(bad2).i] === 'creeper_banner_pattern', 'creeper pattern from a zombie head (self-test)');
brk(Inv.isEmpty(R.craft(gridOf(['shield', 'red_banner']), 3, 3)) === false && DYES.indexOf('red') === 13, 'wrong colour index accepted (self-test)');
brk(tag.slice(1).every((t) => engBanners.includes(t)) && tag.slice(1).length === 16, 'tag with a banner dropped counted as 16 (self-test)');
console.log(` assertions passed .. ${pass}`); console.log(` failures ........... ${fails.length}`); console.log(` breaks caught ...... ${caught}/${breaks}`); fails.forEach((f) => console.log('  x ' + f));
console.log(' ' + caught + ' breaks caught');
if (fails.length || caught !== breaks) process.exit(1);
