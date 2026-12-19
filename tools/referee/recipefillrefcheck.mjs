#!/usr/bin/env node
// recipefillrefcheck.mjs — #13705: RB.fill (15n_recipebook.js) vs the REAL 1.18.2 server's place-recipe (CraftRequestC2SPacket ->
// PlayerScreenHandler.fillInputSlots -> InputSlotFiller), judged by the inventory slot by slot after every step (golden: runrecipefill.mjs,
// recipefill.json; scenes: recipefillscen.mjs). Same stacks in, same Craft Recipe Request sequence, the 2x2 grid is the engine's own.
// Anti-vacuity: the golden's inventory perturbed, a scene dropped, the engine's unenchanted rule, +1 rule, offhand and plain-first switched.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { loadEngine, ASSETS, MCLITE_ROOT } from '../loadsrc.mjs';
import { SCEN } from './recipefillscen.mjs';
const refDir = process.env.MCLITE_REFEREE_DIR || join(homedir(), '.mclite-referee', '1.18.2');
const GOLDEN = [join(refDir, 'golden', 'recipefill.json'), join(MCLITE_ROOT, '..', 'mclite-store', 'golden', 'recipefill.json')].find((f) => existsSync(f));
if (!GOLDEN) { console.log('recipefillrefcheck: golden not generated -- run node tools/referee/runrecipefill.mjs (skipped)'); process.exit(process.env.MCLITE_REQUIRE_REFEREE ? 1 : 0); }
const golden = JSON.parse(readFileSync(GOLDEN, 'utf8'));
const rd = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
let asserts = 0, breaks = 0; const fails = [];
const ok = (c, m) => { asserts++; if (!c) fails.push(m); };

/** The engine side of every scene -> { id: [inventory after each step] }. */
function engine(patch) {
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '15n_recipebook.js'], patch });
  M.Items.init({ items: readFileSync(join(ASSETS, 'items.bin')).toString('base64'), itemsBytes: rd('items.meta.json').rawBytes });
  M.Recipes.init({ recipes: readFileSync(join(ASSETS, 'recipes.bin')).toString('base64'), recipesBytes: rd('recipes.meta.json').jsonBytes });
  const I = M.Inventory, R = M.Recipes, U = M.RecipeBookUI, out = {};
  const recipe = (n) => { for (const t in R.byType) for (const r of R.byType[t] || []) if (r.id === 'minecraft:' + n || r.id === n) return r; return null; };
  const nbt = (s) => { if (!s) return undefined; if (s.includes('Enchantments')) return { Enchantments: [{ id: 'minecraft:unbreaking', lvl: 1 }] }; if (s.includes('display')) return { display: { Name: '"x"' } }; return { Foo: 1 }; };
  for (const s of SCEN) {
    const inv = I.create(), a = [null, null, null, null], grid = { get: (i) => a[i], set: (i, v) => { a[i] = I.isEmpty(v) ? null : v; } };
    for (const [slot, [item, n, tag]] of Object.entries(s.inv)) inv.slots[slot === 'off' ? I.OFFHAND : +slot] = I.stack(M.Items.names.indexOf(item), n, 0, nbt(tag));
    out[s.id] = s.steps.map(([rec, all]) => {
      U.fill(inv, grid, 2, 2, recipe(rec), all);
      const o = {};
      inv.slots.forEach((st, i) => { if (st && !I.isEmpty(st)) o[i === I.OFFHAND ? 'off' : i] = `${M.Items.names[st.i]}x${st.n}`; });
      return o;
    });
  }
  return out;
}
const norm = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).sort()));
/** Compare engine to golden for every scene step; returns the failure strings. */
const cmp = (eng, gold, tag) => {
  const bad = [];
  for (const s of SCEN) {
    if (!gold[s.id]) { bad.push(`${tag}golden lacks ${s.id}`); continue; }
    for (let k = 0; k < s.steps.length; k++) {
      const g = gold[s.id][k] || {}, e = eng[s.id][k] || {};
      if (norm(g) !== norm(e)) bad.push(`${tag}${s.id} step ${k + 1}: engine ${JSON.stringify(e)} != real server ${JSON.stringify(g)}`);
    }
  }
  return bad;
};
const base = engine();
const real = cmp(base, golden.cases, '');
asserts += SCEN.reduce((n, s) => n + s.steps.length, 0); fails.push(...real);
// ---- anti-vacuity: each break must turn the comparison red
const brk = (name, c) => { breaks++; asserts++; if (c) console.log('  ✓ break caught: ' + name); else fails.push('break NOT caught: ' + name); };
const gp = JSON.parse(JSON.stringify(golden.cases)); gp.table_single[0]['0'] = 'oak_planksx15';
brk('golden inventory perturbed', cmp(base, gp, 'brk ').length > 0);
const gd = JSON.parse(JSON.stringify(golden.cases)); delete gd.table_twice;
brk('golden scene dropped', cmp(base, gd, 'brk ').length > 0);
const src = (a, b) => (f, s) => (f === '15n_recipebook.js' && s.includes(a) ? s.split(a).join(b) : s);
for (const [name, a, b] of [
  ['unenchanted rule off', 'if (t && ((t.Enchantments && t.Enchantments.length) || (t.display && t.display.Name !== undefined))) return false;', ''],
  ['+1 rule off', 'if (amount < 64) amount++;', ''],
  ['plain-first off', 'st.t === undefined && RB.plainStack(st)', 'RB.plainStack(st)'],
]) {
  let X; try { X = engine(src(a, b)); } catch (e) { X = {}; for (const s of SCEN) X[s.id] = s.steps.map(() => ({ crashed: 1 })); }
  brk(name, cmp(X, golden.cases, 'brk ').length > 0);
}
console.log(`recipefillrefcheck: ${asserts} assertions, ${fails.length} failures, ${breaks} breaks caught (golden ${golden.generatedAt})`);
for (const f of fails.slice(0, 20)) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
