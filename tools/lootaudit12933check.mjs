#!/usr/bin/env node
// #12933: EnchantRandomlyLootFunction (empty list = all acceptable; level 1..max) and SetStewEffect (stew only, x20 unless instant).
import { loadEngine } from './loadsrc.mjs';

function run(item, fn, seed, mut) {
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07ox_enchhelper.js', '07e_loot.js'], dom: false });
  const L = M.Loot; L.ready = true;
  const T = { t: { pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:' + item, functions: [fn] }] }] } };
  L.table = (n) => T[L.key(n)];
  if (mut) mut(M);
  return L.rollTable('t', { rng: new M.JRandom(seed) })[0];
}
const stew = (type) => ({ function: 'set_stew_effect', effects: [{ type, duration: 5 }] });
const er = { function: 'enchant_randomly' };
function all(mut) {
  const f = [];
  let r = run('suspicious_stew', stew('minecraft:night_vision'), 1, mut);
  if (!(r.nbt && r.nbt.stewEffect.duration === 100)) f.push('stew duration x20');
  r = run('suspicious_stew', stew('minecraft:saturation'), 1, mut);
  if (!(r.nbt && r.nbt.stewEffect.duration === 5)) f.push('instant not x20');
  r = run('bowl', stew('minecraft:night_vision'), 1, mut);
  if (r.nbt && r.nbt.stewEffect) f.push('stew effect on non-stew');
  r = run('diamond_pickaxe', er, 3, mut);
  if (!(r.ench && r.ench.length === 1 && ['efficiency', 'unbreaking', 'mending', 'fortune', 'silk_touch', 'vanishing_curse'].includes(r.ench[0].id))) f.push('empty enchant_randomly on pickaxe: ' + JSON.stringify(r.ench));
  let max = 0; for (let s = 1; s < 60; s++) { const e = run('book', { function: 'enchant_randomly', enchantments: ['minecraft:sharpness'] }, s, mut); if (e.ench) max = Math.max(max, e.ench[0].lvl); }
  if (max !== 5) f.push('sharpness level range max ' + max);
  return f;
}
const base = all(); let breaks = 0;
const cuts = [
  (M) => { const o = M.Loot.INSTANT_EFFECTS; for (const k in o) delete o[k]; },
  (M) => { M.EnchHelper.ENCH.sharpness.maxLevel = 1; },
  (M) => { for (const k in M.EnchHelper.ENCH) M.EnchHelper.ENCH[k].rand = false; },
  (M) => { M.EnchHelper.ids = () => []; },
];
for (const c of cuts) { if (all(c).length) breaks++; }
console.log('lootaudit12933check — baseline ' + (base.length ? 'dirty: ' + base.join('; ') : 'clean') + ', ' + breaks + ' breaks caught');
if (base.length || breaks < cuts.length) { console.log('FAIL lootaudit12933check'); process.exit(1); }
console.log(' baseline clean, 0 failures, ' + breaks + ' breaks caught');
console.log('PASS lootaudit12933check — 5 assertions, 0 failures, ' + breaks + ' breaks caught');
