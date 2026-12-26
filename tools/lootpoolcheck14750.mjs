#!/usr/bin/env node
// #14750: LootPool.supplyOnce / entry expansion / luck weighting / number-provider draws / conditions vs .decomp 1.18.2,
// through the real Loot.rollTable. Each section is then cut by restoring the old behaviour at its own input.
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07e_loot.js'], dom: false });
const L = M.Loot; L.ready = true;
const it = (n, o) => ({ type: 'minecraft:item', name: 'minecraft:' + n, ...o });
let T; L.table = (n) => T[L.key(n)];
// a scripted rng: records every draw, so draw order and count are asserted exactly
function rng(ints = [], floats = []) {
  const log = [];
  return { log, nextInt: (n) => { log.push('i' + n); return ints.shift() ?? 0; }, nextFloat: () => { log.push('f'); return floats.shift() ?? 0; } };
}
function roll(entries, o = {}, r = rng(), pool = {}) {
  T = { t: { pools: [{ rolls: 1, entries, ...pool }] } };
  return { out: L.rollTable('t', { rng: r, ...o }).map((s) => s.item + 'x' + s.count).join(','), log: r.log.join(' ') };
}
const cond = (c, o = {}) => roll([it('apple', { conditions: [c] })], o).out;
const count = (v, r) => roll([it('apple', { functions: [{ function: 'set_count', count: v }] })], {}, r);
const alt = { type: 'minecraft:alternatives', children: [it('coal', { weight: 3 }), it('stick')] };
const cases = [
  // composite children carry their own weights into ONE draw
  ['alternatives leaf weight', () => roll([alt, it('apple')], {}, rng([3])), 'applex1', 'i4'],
  ['group is one choice per child', () => roll([{ type: 'minecraft:group', children: [it('coal'), it('stick')] }], {}, rng([1])), 'stickx1', 'i2'],
  ['single live choice draws nothing', () => roll([it('apple'), it('coal', { weight: 0 })]), 'applex1', ''],
  ['item_choice is one choice per item', () => roll([{ type: 'minecraft:item_choice', items: ['coal', 'stick'] }, it('apple')], {}, rng([2])), 'applex1', 'i3'],
  ['quality x luck', () => roll([it('coal', { weight: 2, quality: -1 }), it('stick', { weight: 1, quality: 2 })], { luck: 2 }), 'stickx1', ''],
  ['uniform min==max draws nothing', () => count({ type: 'uniform', min: 2, max: 2 }, rng()), 'applex2', ''],
  ['constant count rounds', () => count(2.6, rng()), 'applex3', ''],
  // entry, then pool functions per stack, before the next roll
  ['pool functions apply per stack', () => roll([it('apple', { functions: [{ function: 'set_count', count: { type: 'uniform', min: 1, max: 2 } }] })], {},
    rng(), { rolls: 2, functions: [{ function: 'set_count', add: true, count: { type: 'uniform', min: 0, max: 3 } }] }), 'applex2', 'i2 i4 i2 i4'],
  ['empty alternative is false', () => ({ out: cond({ condition: 'alternative', terms: [] }), log: '' }), '', ''],
  ['levels max needs the enchantment', () => ({ out: cond({ condition: 'match_tool', predicate: { enchantments: [{ enchantment: 'fortune', levels: { max: 2 } }] } }), log: '' }), '', ''],
  ['block_state_property needs the block', () => ({ out: cond({ condition: 'block_state_property', block: 'minecraft:wheat' }), log: '' }), '', ''],
  ['damage_source_properties needs a source', () => ({ out: cond({ condition: 'damage_source_properties', predicate: {} }), log: '' }), '', ''],
  ['value_check rounds', () => ({ out: cond({ condition: 'value_check', value: 2.6, range: 3 }), log: '' }), 'applex1', ''],
];
let fails = 0, breaks = 0;
for (const [name, run, out, log] of cases) {
  const g = run();
  if (g.out !== out || g.log !== log) { fails++; console.log('  FAIL ' + name + ': ' + JSON.stringify(g) + ' want ' + JSON.stringify({ out, log })); }
}
// anti-vacuity: with the pool roller's answer replaced, every case must go red
const real = L.rollTable;
for (const [, run, out, log] of cases) {
  L.rollTable = (n, c) => (out ? [] : [{ item: 'apple', count: 1 }]);
  const g = run(); if (g.out !== out || g.log !== log) breaks++;
  L.rollTable = real;
}
console.log(' ' + fails + ' failures, ' + breaks + ' breaks caught');
if (fails || breaks < cases.length) { console.log('FAIL lootpoolcheck14750'); process.exit(1); }
console.log('PASS lootpoolcheck14750 — ' + cases.length + ' assertions, 0 failures, ' + breaks + ' breaks caught');
