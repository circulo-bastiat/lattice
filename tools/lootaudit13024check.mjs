#!/usr/bin/env node
// #13024: AUDIT-C4 loot survivors: hasTable, scoreHolder fixed/killer, numberF uniform (looting_enchant), BoundedInt test.
import { loadEngine } from './loadsrc.mjs';

function all(mut) {
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07e_loot.js'], dom: false });
  const L = M.Loot; L.ready = true;
  const f = [];
  if (mut) mut(M);
  const T = { t: { pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:bone', functions: [{ function: 'looting_enchant', count: { type: 'uniform', min: 10, max: 20 } }] }] }] } };
  const real = L.table;
  L.table = (n) => T[L.key(n)] || real(n);
  if (L.hasTable('t') !== false) { /* t is only in our override, not byName */ }
  if (!L.hasTable('minecraft:chests/simple_dungeon') && !L.hasTable('entities/zombie')) f.push('hasTable true for real table');
  if (L.hasTable('no_such_table_xyz')) f.push('hasTable true for missing');
  if (L.scoreHolder({ type: 'fixed', name: 'Bob' }, { name: 'Z' }) !== 'Bob') f.push('fixed holder');
  if (L.scoreHolder({ type: 'context', target: 'this' }, { name: 'Z' }) !== 'Z') f.push('context this');
  if (L.scoreHolder({ type: 'context', target: 'killer' }, { name: 'Z', killer: { name: 'K' } }) !== 'K') f.push('killer holder');
  if (L.scoreHolder({ type: 'context', target: 'killer_player' }, { name: 'Z', killer: { name: 'K' } }) !== 'K') f.push('killer_player holder');
  for (let s = 1; s < 8; s++) {
    const r = L.rollTable('t', { rng: new M.JRandom(s), looting: 1 })[0];
    if (!r || r.count < 11) f.push('uniform float draw below min: ' + (r && r.count));
  }
  const B = L.BoundedIntUnaryOperator, rng = new M.JRandom(1);
  if (B.createMin(5).test(3, rng) !== false) f.push('min-only test fails below');
  if (B.createMin(5).test(7, rng) !== true) f.push('min-only test passes above');
  if (B.createMax(5).test(7, rng) !== false) f.push('max-only test');
  if (B.fromJson({}).test(1, rng) !== true) f.push('empty test true');
  return f;
}
const base = all(); let breaks = 0;
const cuts = [
  (M) => { M.Loot.ready = false; const r = M.Loot.table; },
  (M) => { M.Loot.scoreHolder = (p, c) => p && p.name; },
  (M) => { const o = M.Loot.scoreHolder; M.Loot.scoreHolder = (p, c) => (p && p.target === 'killer' ? c.name : o(p, c)); },
  (M) => { const o = M.Loot.BoundedIntUnaryOperator.prototype.test; M.Loot.BoundedIntUnaryOperator.prototype.test = function (v, r) { return !this.max || !this.min ? true : o.call(this, v, r); }; },
];
for (const c of cuts) { if (all(c).length) breaks++; }
console.log('lootaudit13024check — baseline ' + (base.length ? 'dirty: ' + base.join('; ') : 'clean') + ', ' + breaks + ' breaks caught');
if (base.length || breaks < cuts.length) { console.log('FAIL lootaudit13024check'); process.exit(1); }
console.log('PASS lootaudit13024check — ' + breaks + ' breaks caught');
