#!/usr/bin/env node
// #13265: recipe book right-click alternatives (RecipeAlternativesWidget), result cycling (AnimatedResultButton, time/30),
// ghost ingredient cycling (GhostInputSlot, time/30). Behaviour + wiring + SOURCE breaks.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, ASSETS, MCLITE_ROOT } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const rd = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
function trial(patch) {
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '15n_recipebook.js'], patch: patch ? (f, s) => (f === '15n_recipebook.js' ? patch(s) : s) : undefined });
  M.Items.init({ items: readFileSync(join(ASSETS, 'items.bin')).toString('base64'), itemsBytes: rd('items.meta.json').rawBytes });
  M.Recipes.init({ recipes: readFileSync(join(ASSETS, 'recipes.bin')).toString('base64'), recipesBytes: rd('recipes.meta.json').jsonBytes });
  const U = M.RecipeBookUI, R = M.Recipes, I = M.Inventory, o = {};
  const rec = (n) => R.byType[R.SHAPED].find((r) => r.id.replace('minecraft:', '') === n);
  const sh = rec('crafting_table'), stick = rec('stick');
  const mkGrid = (n) => { const a = new Array(n).fill(null); return { get: (i) => a[i], set: (i, s) => { a[i] = I.isEmpty(s) ? null : s; }, a }; };
  // a collection of 3 fitting recipes (2 craftable), as the real book groups e.g. planks
  const r3 = [sh, stick, rec('oak_stairs')].filter(Boolean);
  const col = U.collection(r3, (r) => r.id), book = new Set(r3.map((r) => r.id)), bk = { has: (id) => book.has(id) };
  U.initialize(col, bk); U.computeCraftables(col, (r) => r !== r3[2], 3, 3, bk);
  const c = U.ctl('crafting');
  c.time = 0; o.cyc0 = c.recipeOf(col) === r3[0];
  c.time = 30; o.cyc1 = c.recipeOf(col) === r3[1];
  c.time = 59; o.cyc1b = c.recipeOf(col) === r3[1];
  c.time = 60; o.cyc2 = c.recipeOf(col) === r3[2];
  c.time = 90; o.cycWrap = c.recipeOf(col) === r3[0];
  // alternatives: 3 buttons, craftable first, 4 columns; geometry at an unclamped spot
  const A = U.alternatives(col, 100, 100, 150, 150, false);
  o.altN = A.n === 3 && A.cols === 4 && A.rows === 1 && A.buttons[0].x === 104 && A.buttons[0].y === 105 && A.buttons[1].x === 129 && A.buttons[2].craftable === false;
  o.altFilter = U.alternatives(col, 100, 100, 150, 150, true).n === 2;
  const Cl = U.alternatives(col, 180, 100, 150, 150, false);   // 180+75=255 > 200 -> shifted left by 25*floor(55/25)=50
  o.altClamp = Cl.bx === 130;
  const mk = (n) => ({ recipes: Array.from({ length: n }, (_, i) => ({ id: 'x' + i })), craftable: {}, fitting: Object.fromEntries(Array.from({ length: n }, (_, i) => ['x' + i, true])) });
  o.alt5 = U.alternatives(mk(17), 0, 0, 0, 0, false).cols === 5 && U.alternatives(mk(16), 0, 0, 0, 0, false).cols === 4;
  // ghost cycling
  const items = U.ghostItems(U.ingredients(sh)[0]);
  o.ghostMany = items.length > 1 && U.ghostPick(items, 0) === items[0] && U.ghostPick(items, 30) === items[1] && U.ghostPick(items, 30 * items.length) === items[0];
  // click wiring: right click opens, left click on alt button selects, other click closes
  const allIds = []; for (const t in R.byType) for (const r of R.byType[t]) allIds.push(r.id.indexOf(':') < 0 ? 'minecraft:' + r.id : r.id);
  M.Player = { recipeBook: new Set(allIds) };
  const inv = I.create(); inv.slots[0] = I.stack('oak_planks', 10); const g = mkGrid(9);
  const cc = U.ctl('crafting'); cc.toggle(); cc.refresh(inv, g, true);
  const L = U.layout(500, 300, 176, false, true), pi = U.pageItems(cc.pages);
  const idx = pi.findIndex((x) => x.recipes.length > 1), single = pi.findIndex((x) => x.recipes.length === 1);
  if (idx >= 0) {
    const xy = U.resultXY(L, idx);
    o.rightOpen = cc.click(xy[0] + 2, xy[1] + 2, false, inv, g, 500, 300, 1) === true && !!cc.alt && cc.alt.n === cc.resultList(pi[idx]).length;
    const b = cc.alt && cc.alt.buttons[0];
    o.leftAlt = !!b && cc.click(b.x + 2, b.y + 2, false, inv, g, 500, 300, 0) === true && cc.alt === null;
    cc.click(xy[0] + 2, xy[1] + 2, false, inv, g, 500, 300, 1); cc.click(1, 1, false, inv, g, 500, 300, 0);
    o.outsideCloses = cc.alt === null;
  } else { o.rightOpen = o.leftAlt = o.outsideCloses = false; }
  if (single >= 0) { const xy = U.resultXY(L, single); cc.click(xy[0] + 2, xy[1] + 2, false, inv, g, 500, 300, 1); o.singleNoAlt = cc.alt === null; } else o.singleNoAlt = true;
  return o;
}
const A0 = trial(null);
for (const k of Object.keys(A0)) ok(A0[k], 'scenario ' + k);
const hud = readFileSync(join(MCLITE_ROOT, 'src', '15_hud.js'), 'utf8');
ok(/gh, button\)/.test(hud) && /rb\.alt/.test(hud) && /R\.ghostPick\(gs\.items, rb\.time\)/.test(hud) && /rb\.time = Date\.now\(\) \/ 50/.test(hud), 'reach: Hud passes button, draws alt, cycles ghost/time');
const BR = [
  ['cycleDiv', 'Math.floor(c.time / 30) % l.length', 'Math.floor(c.time / 20) % l.length', ['cyc1b']],
  ['cycleMod', 'Math.floor(c.time / 30) % l.length', 'Math.floor(c.time / 30) % 1', ['cyc1']],
  ['ghostDiv', 'Math.floor(time / 30) % list.length', 'Math.floor(time / 20) % list.length', ['ghostMany']],
  ['altCols', 'n <= 16 ? 4 : 5', 'n <= 16 ? 5 : 4', ['alt5', 'altN']],
  ['altOffset', 'x: bx + 4 + 25', 'x: bx + 5 + 25', ['altN']],
  ['altClamp', 't > parentX + 50', 't > parentX + 5000', ['altClamp']],
  ['altFilter', 'filtering ? [] :', 'false ? [] :', ['altFilter']],
  ['rightClick', 'if (button === 1 && c.resultList', 'if (button === 7 && c.resultList', ['rightOpen']],
  ['singleGuard', 'c.resultList(items[i]).length !== 1', 'true', ['singleNoAlt']],
  ['altCloses', 'var A = c.alt; c.alt = null;', 'var A = c.alt;', ['outsideCloses', 'leftAlt']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((s) => { if (s.includes(a)) { hit = true; return s.split(a).join(b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(`recipebookalt13265check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
