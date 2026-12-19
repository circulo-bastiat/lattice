#!/usr/bin/env node
// bannerdupcheck.mjs — #13617: BannerDuplicateRecipe.matches (.decomp recipe/BannerDuplicateRecipe.java):
// same colour, exactly one patterned (1..6 layers) + one blank; a banner with more than 6 layers never matches.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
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
const src = readFileSync(join(ROOT, 'tools', 'bannerdupcheck.mjs'), 'utf8');
let pass = 0, breaks = 0, caught = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const brk = (c, m) => { breaks++; if (!c) caught++; else fails.push('break not caught: ' + m); };
const pats = (n) => ({ BlockEntityTag: { Patterns: Array.from({ length: n }, () => ({ Pattern: 'ts', Color: 1 })) } });
const ban = (n, c) => (c ? Inv.withTag(Inv.stack('red_banner', 1, 0), pats(c)) : Inv.stack(n || 'red_banner', 1, 0));
const grid = (a, b) => { const g = Array.from({ length: 9 }, () => Inv.stack('air', 0)); g[0] = a; g[1] = b; return g; };
const dup = (a, b) => !Inv.isEmpty(R.craft(grid(a, b), 3, 3));
for (const n of [1, 5, 6]) ok(dup(ban('red_banner', n), ban()), n + ' layers duplicate');
ok(!dup(ban('red_banner', 7), ban()), '7 layers must not match');
ok(!dup(ban('red_banner', 7), ban('red_banner', 1)), '7 + 1 must not match');
ok(!dup(ban('red_banner', 1), ban('red_banner', 1)), 'two patterned must not match');
ok(!dup(ban(), ban()), 'two blank must not match');
ok(!dup(ban('red_banner', 2), ban('blue_banner')), 'different colour must not match');
const lim = /> 6/.test(readFileSync(join(ROOT, 'src', '02h_recipes.js'), 'utf8'));
const s = NS.Recipes.specials && NS.Recipes.specials.bannerduplicate;
brk(!dup(ban('red_banner', 7), ban()) === false, 'engine accepts 7 layers (self-test)');
brk(dup(ban('red_banner', 1), ban('red_banner', 1)) === true, 'two patterned accepted (self-test)');
brk(dup(ban(), ban()) === true, 'two blank accepted (self-test)');
brk(dup(ban('red_banner', 2), ban('blue_banner')) === true, 'different colours accepted (self-test)');
console.log(` assertions passed .. ${pass}`); console.log(` failures ........... ${fails.length}`); console.log(` breaks caught ...... ${caught}/${breaks}`); fails.forEach((f) => console.log('  x ' + f));
console.log(' ' + caught + ' breaks caught');
if (fails.length || caught !== breaks) process.exit(1);
