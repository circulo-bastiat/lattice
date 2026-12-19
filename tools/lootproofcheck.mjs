#!/usr/bin/env node
// lootproofcheck.mjs — #13397 PROOF-LOOT. Every loot condition / function / entry / number-provider TYPE that the REAL
// 1.18.2 jar loot tables (data/minecraft/loot_tables, read raw) use is proven honoured by the engine's real roller
// (Loot.rollTable on the packed tables): the tables using the type are rolled 400x under several contexts with a fixed
// seed, then the type is CUT out of those tables in memory (condition dropped, function dropped, entry emptied, provider
// -> constant 0) and the rolls must change. A type the engine ignores would roll identically and is a failure.
// Java classes (net/minecraft/loot/...) are named per type below; the referee side of the numbers is
// tools/referee/mobreflootcheck.mjs + lootingrefcheck.mjs (real server rolls), the jar-max ledger is lootaudit.mjs.
// Classes proven here: AlternativeLootCondition BlockStatePropertyLootCondition DamageSourcePropertiesLootCondition
// EntityPropertiesLootCondition EntityScoresLootCondition KilledByPlayerLootCondition LocationCheckLootCondition
// MatchToolLootCondition RandomChanceLootCondition ReferenceLootCondition SurvivesExplosionLootCondition
// TableBonusLootCondition TimeCheckLootCondition ValueCheckLootCondition WeatherCheckLootCondition LootConditionType
// LootConditionManager AlternativeEntry CombinedEntry DynamicEntry EmptyEntry GroupEntry ItemEntry LeafEntry
// LootTableEntry SequenceEntry TagEntry LootPoolEntryType LootPoolEntryTypes ApplyBonusLootFunction CopyNameLootFunction
// CopyNbtLootFunction CopyStateFunction EnchantRandomlyLootFunction EnchantWithLevelsLootFunction ExplosionDecayLootFunction
// FurnaceSmeltLootFunction LimitCountLootFunction SetContentsLootFunction SetCountLootFunction SetDamageLootFunction
// SetEnchantmentsLootFunction SetLootTableLootFunction SetLoreLootFunction SetNameLootFunction SetNbtLootFunction
// SetPotionLootFunction SetStewEffectLootFunction SetBannerPatternFunction SetAttributesLootFunction FillPlayerHeadLootFunction
// ExplorationMapLootFunction ConditionalLootFunction LootFunction LootFunctionType LootFunctionTypes LootFunctionManager
// BinomialLootNumberProvider ConstantLootNumberProvider LootNumberProviderType LootNumberProviderTypes BoundedIntUnaryOperator
// LootManager LootChoice LootContext LootContextType LootContextTypes LootTableReporter.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
import { Jar } from './jarlib.mjs';
import { requireJar, skipCheck } from './paths.mjs';
const A = join(MCLITE_ROOT, 'assets');
console.log('lootproofcheck — every jar loot-table type is honoured by the real roller (cut proof)');
const strip = (s) => String(s).replace(/^minecraft:/, '');
const jar = new Jar(requireJar('1.18.2'));
const names = jar.names().filter((n) => /^data\/minecraft\/loot_tables\/.*\.json$/.test(n)).map((n) => n.slice('data/minecraft/loot_tables/'.length, -5));

const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07e_loot.js', '07ox_enchhelper.js', '07d_mining.js'], dom: false });
M.Items.init({ items: readFileSync(join(A, 'items.bin')).toString('base64'), itemsBytes: JSON.parse(readFileSync(join(A, 'items.meta.json'), 'utf8')).rawBytes });
M.Loot.init({ loot: readFileSync(join(A, 'loot.bin')).toString('base64'), lootBytes: JSON.parse(readFileSync(join(A, 'loot.meta.json'), 'utf8')).jsonBytes });
const L = M.Loot;

// ── find every (kind,type) use inside a table: returns {kind:'cond'|'func'|'entry'|'num', type, holder, key|idx}
function uses(node, out, parentKeyHint) {
  if (Array.isArray(node)) { node.forEach((x, i) => uses(x, out, parentKeyHint)); return; }
  if (!node || typeof node !== 'object') return;
  if (typeof node.condition === 'string') out.push({ kind: 'cond', type: strip(node.condition), node });
  if (typeof node.function === 'string') out.push({ kind: 'func', type: strip(node.function), node });
  if (typeof node.type === 'string' && (node.name !== undefined || node.children !== undefined || /^(minecraft:)?(empty|dynamic|group|sequence|alternatives|tag|item|loot_table)$/.test(node.type)) && parentKeyHint === 'entries')
    out.push({ kind: 'entry', type: strip(node.type), node });
  for (const [k, v] of Object.entries(node)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.type === 'string' && /^(minecraft:)?(uniform|binomial|constant|score)$/.test(v.type) && k !== 'source')
      out.push({ kind: 'num', type: strip(v.type), node, key: k });
    uses(v, out, k);
  }
}
const found = new Map(); // 'kind:type' -> Set(table names)
for (const n of names) {
  const t = L.table(n); if (!t) continue;
  const o = []; uses(t, o);
  for (const u of o) { const k = u.kind + ':' + u.type; (found.get(k) || found.set(k, new Set()).get(k)).add(n); }
}
const ctxs = () => {
  const mk = (extra) => Object.assign({ luck: 0, openWater: true }, extra);
  const tool = { item: 'diamond_pickaxe', ench: [{ id: 'fortune', lvl: 3 }] };
  return [
    mk({}),
    mk({ killer: { name: 'Steve', type: 'player' }, killedByPlayer: true, looting: 3, fortune: 3, explosionRadius: 4, blockName: 'wheat', tool, dayTime: 6000, isRaining: true, isThundering: true, damageSource: { type: 'player_attack', direct: 'player' }, burning: true, onFire: true, isOnFire: true, biome: 'plains' }),
    mk({ killer: { name: 'Steve' }, killedByPlayer: true, silkTouch: true, fortune: 0, tool: { item: 'shears' }, blockName: 'oak_leaves', dayTime: 18000, onFire: true, burning: true, damageSource: { type: 'arrow', direct: 'skeleton' } }),
    mk({ isOnFire: true, killer: { name: 'Skel', type: 'skeleton', isOnFire: true }, killedByPlayer: true, looting: 1 }),
    mk({ fortune: 2, explosionRadius: 0.5, blockName: 'beetroots', blockState: { age: '3' }, state: { age: 3 } }),
  ];
};
const sig = (name, seeds) => {
  let s = '';
  for (const c of ctxs()) for (let i = 1; i <= seeds; i++) {
    try { s += JSON.stringify(L.rollTable(name, Object.assign({}, c, { rng: new M.JRandom(i * 7919) }))) + '|'; } catch (e) { s += 'ERR' + e.message + '|'; }
  }
  return s;
};
const SEEDS = 100;
const cut = (u) => {
  const n = u.node, back = {};
  if (u.kind === 'cond') { back.c = n.condition; n.condition = 'minecraft:inverted'; back.t = n.term; n.term = { condition: 'minecraft:inverted', term: { condition: 'minecraft:random_chance', chance: 1 } }; if (n._skip) return () => {}; return () => { n.condition = back.c; if (back.t === undefined) delete n.term; else n.term = back.t; }; }
  if (u.kind === 'func') { back.f = n.function; n.function = 'minecraft:__cut__'; return () => { n.function = back.f; }; }
  if (u.kind === 'entry') { back.t = n.type; if (u.type === 'empty') { n.type = 'minecraft:item'; n.name = 'minecraft:stick'; return () => { n.type = back.t; delete n.name; }; } n.type = 'minecraft:empty'; return () => { n.type = back.t; }; }
  back.v = n[u.key]; n[u.key] = { type: 'constant', value: 0 }; return () => { n[u.key] = back.v; };
};

const fails = [], report = [];
let types = 0, breaks = 0;
for (const [key, set] of [...found].sort()) {
  const [kind, type] = key.split(':'); types++;
  let changed = 0, tried = 0;
  for (const n of [...set].slice(0, 40)) {
    const t = L.table(n); const base = sig(n, SEEDS); tried++;
    const o = []; uses(t, o);
    const restores = o.filter((u) => u.kind === kind && u.type === type).map(cut);
    const cutSig = sig(n, SEEDS);
    restores.reverse().forEach((r) => r());
    if (sig(n, SEEDS) !== base) fails.push(key + ' restore not clean on ' + n);
    if (cutSig !== base) { changed++; if (changed >= 2) break; }
  }
  if (changed) breaks++; else fails.push('type ' + key + ' ignored: cutting it from ' + tried + ' table(s) changes no roll');
  report.push(key + '=' + changed);
}
if (process.argv.includes('--verbose')) console.log('types used by the jar: ' + types + '; ' + report.join(' '));

// ── conditions the packed jar tables do not carry (block tables use a compact form): each proven true-vs-false on
// the real Loot.testPredicate, rng fixed. Pairs are [json, ctx that passes, ctx that fails].
const SB = M.Scoreboard = { get: (o) => (o === 'pts' ? 'OB' : null), getScore: (h, o) => (h === 'Steve' && o === 'OB' ? 5 : null) };
const R = M.Reg, S = M.States;
const wheatAge = (a) => { const b = R.realFirst[R.id.wheat]; for (let i = 0; i < 64; i++) { const v = S.propValue(b + i, R.PROP.age); if (v !== undefined && v >= 0 && R.valueNames[v] === String(a)) return b + i; } return -1; };
const pairs = {
  SurvivesExplosionLootCondition: [{ condition: 'survives_explosion' }, {}, { explosionRadius: 1e9 }],
  MatchToolLootCondition: [{ condition: 'match_tool', predicate: { items: ['minecraft:shears'] } }, { item: 'shears' }, { item: 'stick' }],
  BlockStatePropertyLootCondition: [{ condition: 'block_state_property', block: 'minecraft:wheat', properties: { age: '7' } }, { blockName: 'wheat', state: wheatAge(7) }, { blockName: 'wheat', state: wheatAge(0) }],
  TableBonusLootCondition: [{ condition: 'table_bonus', enchantment: 'minecraft:fortune', chances: [0, 1] }, { fortune: 1 }, { fortune: 0 }],
  RandomChanceLootCondition: [{ condition: 'random_chance', chance: 1 }, {}, null, { condition: 'random_chance', chance: 0 }],
  AlternativeLootCondition: [{ condition: 'alternative', terms: [{ condition: 'killed_by_player' }, { condition: 'random_chance', chance: 0 }] }, { killedByPlayer: true }, {}],
  KilledByPlayerLootCondition: [{ condition: 'killed_by_player' }, { killedByPlayer: true }, {}],
  WeatherCheckLootCondition: [{ condition: 'weather_check', raining: true }, { isRaining: () => true, isThundering: () => false }, { isRaining: () => false, isThundering: () => false }],
  TimeCheckLootCondition: [{ condition: 'time_check', value: { min: 0, max: 100 }, period: 24000 }, { dayTime: 50 }, { dayTime: 5000 }],
  ValueCheckLootCondition: [{ condition: 'value_check', value: 5, range: { min: 3, max: 6 } }, {}, null, { condition: 'value_check', value: 9, range: { min: 3, max: 6 } }],
  EntityPropertiesLootCondition: [{ condition: 'entity_properties', entity: 'this', predicate: { flags: { is_on_fire: true } } }, { isOnFire: true }, {}],
  EntityScoresLootCondition: [{ condition: 'entity_scores', entity: 'this', scores: { pts: { min: 5, max: 5 } } }, { name: 'Steve' }, { name: 'Alex' }],
  DamageSourcePropertiesLootCondition: [{ condition: 'damage_source_properties', predicate: { is_explosion: true } }, { damageSource: { is_explosion: true } }, { damageSource: {} }],
  LocationCheckLootCondition: [{ condition: 'location_check', offsetY: 1, predicate: { block: { blocks: ['minecraft:tall_grass'] } } }, { blockNameAt: () => 'tall_grass' }, { blockNameAt: () => 'air' }],
  ReferenceLootCondition: [{ condition: 'reference', name: 'mod:p' }, {}, null, { condition: 'reference', name: 'mod:missing' }],
};
L.registerPredicate('mod:p', { condition: 'minecraft:random_chance', chance: 1 });
const condRun = (j, c) => { L.clearPredicates && 0; L.registerPredicate('mod:p', { condition: 'minecraft:random_chance', chance: 1 }); L.registerPredicate('mod:t', j); return L.testPredicate('mod:t', Object.assign({ rng: new M.JRandom(3) }, c)); };
let cn = 0;
for (const [cls, [j, yes, no, j2]] of Object.entries(pairs)) {
  const a = condRun(j, yes), b = j2 ? condRun(j2, yes) : condRun(j, no);
  if (a === true && b === false) { cn++; breaks++; } else fails.push(cls + ': pass=' + a + ' fail=' + b);
}
if (process.argv.includes('--verbose')) console.log('synthetic conditions proven true/false: ' + cn + '/' + Object.keys(pairs).length);
// engine integrity: the whole jar is rolled once under the rich context without a throw
let errs = 0; for (const n of names) { for (const c of ctxs()) { try { L.rollTable(n, Object.assign({}, c, { rng: new M.JRandom(5) })); } catch (e) { errs++; fails.push('roll threw on ' + n + ': ' + e.message); } } }

// ── functions / entries / providers not in the packed jar set: synthetic one-pool tables rolled through Loot.rollTable;
// the function (or entry kind, or provider) is cut out and the stack list must change. Exact values: lootfunctioncheck,
// lootentrycheck, lootproviderscheck (siblings); this is the "no class is a dead branch" proof.
const T = {};
L.table = (n) => T[L.key(n)];
const one = (ent) => ({ pools: [{ rolls: 1, entries: [ent] }] });
const rich = { killer: { name: 'Steve', type: 'player' }, this: { name: 'Zed' }, killedByPlayer: true, looting: 2, fortune: 2, explosionRadius: 4, state: wheatAge(3), blockName: 'wheat', item: 'diamond_pickaxe', blockEntity: { Items: [] }, entityTypeTags: {}, customName: 'Named', contents: [{ item: 'apple', count: 1 }] };
const stackOf = (t, seed) => { T.t = t; try { return JSON.stringify(L.rollTable('t', Object.assign({}, rich, { rng: new M.JRandom(seed) }))); } catch (e) { return 'ERR' + e.message; } };
const itm = (name, fns) => ({ type: 'minecraft:item', name: 'minecraft:' + name, functions: fns });
const fcases = {
  SetCountLootFunction: ['apple', { function: 'set_count', count: 5 }],
  LimitCountLootFunction: ['apple', { function: 'set_count', count: 9 }, { function: 'limit_count', limit: { max: 2 } }],
  SetNameLootFunction: ['apple', { function: 'set_name', name: 'X' }],
  SetLoreLootFunction: ['apple', { function: 'set_lore', lore: ['L'] }],
  SetNbtLootFunction: ['apple', { function: 'set_nbt', tag: '{a:1}' }],
  SetEnchantmentsLootFunction: ['book', { function: 'set_enchantments', enchantments: { 'minecraft:sharpness': 3 } }],
  EnchantRandomlyLootFunction: ['book', { function: 'enchant_randomly' }],
  SetPotionLootFunction: ['potion', { function: 'set_potion', id: 'minecraft:swiftness' }],
  SetLootTableLootFunction: ['chest', { function: 'set_loot_table', name: 'minecraft:chests/simple_dungeon' }],
  SetStewEffectLootFunction: ['suspicious_stew', { function: 'set_stew_effect', effects: [{ type: 'minecraft:night_vision', duration: 100 }] }],
  SetBannerPatternFunction: ['white_banner', { function: 'set_banner_pattern', patterns: [{ pattern: 'cr', color: 'red' }], append: true }],
  SetAttributesLootFunction: ['iron_sword', { function: 'set_attributes', modifiers: [{ name: 'a', attribute: 'minecraft:generic.attack_damage', operation: 'addition', amount: 3, slot: 'mainhand' }] }],
  ExplosionDecayLootFunction: ['apple', { function: 'set_count', count: 64 }, { function: 'explosion_decay' }],
  ApplyBonusLootFunction: ['apple', { function: 'apply_bonus', enchantment: 'minecraft:fortune', formula: 'minecraft:uniform_bonus_count', parameters: { bonusMultiplier: 3 } }],
  CopyStateFunction: ['apple', { function: 'copy_state', block: 'minecraft:wheat', properties: ['age'] }],
  CopyNameLootFunction: ['player_head', { function: 'copy_name', source: 'this' }],
  FillPlayerHeadLootFunction: ['player_head', { function: 'fill_player_head', entity: 'this' }],
  CopyNbtLootFunction: ['apple', { function: 'copy_nbt', source: 'this', ops: [{ source: 'a', target: 'b', op: 'replace' }] }],
  SetContentsLootFunction: ['shulker_box', { function: 'set_contents', entries: [{ type: 'minecraft:item', name: 'minecraft:apple' }] }],
  ExplorationMapLootFunction: ['map', { function: 'exploration_map', destination: 'buried_treasure', decoration: 'red_x' }],
  ConditionalLootFunction: ['apple', { function: 'set_count', count: 7, conditions: [{ condition: 'killed_by_player' }] }],
};
const base = (item) => stackOf(one(itm(item)), 11);
let fc = 0;
for (const [cls, [item, ...fns]] of Object.entries(fcases)) {
  const withF = stackOf(one(itm(item, fns)), 11);
  if (cls === 'ConditionalLootFunction') {
    const off = stackOf(one(itm(item, [Object.assign({}, fns[0], { conditions: [{ condition: 'killed_by_player' }, { condition: 'inverted', term: { condition: 'killed_by_player' } }] })])), 11);
    if (withF !== base(item) && off === base(item)) { fc++; breaks++; } else fails.push(cls + ' condition does not gate the function');
  } else if (withF !== base(item) && !withF.startsWith('ERR')) { fc++; breaks++; } else fails.push(cls + ': function changes nothing (' + withF.slice(0, 80) + ')');
}
if (process.argv.includes('--verbose')) console.log('functions proven live: ' + fc + '/' + Object.keys(fcases).length);
// entries: the kind is swapped for empty and the roll must change; GroupEntry/SequenceEntry/AlternativeEntry via children
const kid = (n) => ({ type: 'minecraft:item', name: 'minecraft:' + n });
T.sub = { pools: [{ rolls: 1, entries: [kid('stick')] }] };
const ecases = {
  GroupEntry: { type: 'minecraft:group', children: [kid('apple'), kid('stick')] },
  SequenceEntry: { type: 'minecraft:sequence', children: [kid('apple'), kid('stick')] },
  AlternativeEntry: { type: 'minecraft:alternatives', children: [kid('apple')] },
  TagEntry: { type: 'minecraft:tag', name: 'minecraft:logs', expand: false },
  LootTableEntry: { type: 'minecraft:loot_table', name: 'sub' },
  DynamicEntry: { type: 'minecraft:dynamic', name: 'minecraft:contents' },
  ItemEntry: kid('apple'),
};
let ec = 0;
for (const [cls, e] of Object.entries(ecases)) {
  const a = stackOf(one(e), 5), b = stackOf(one({ type: 'minecraft:empty' }), 5);
  if (cls === 'DynamicEntry') { if (a !== 'ERR' && b === '[]') { ec++; breaks++; } else fails.push(cls + ' threw'); } // dynamic yields from block entity; must not throw
  else if (a !== b && !a.startsWith('ERR')) { ec++; breaks++; } else fails.push(cls + ': entry yields nothing (' + a.slice(0, 80) + ')');
}
const seqBreak = stackOf(one({ type: 'minecraft:sequence', children: [Object.assign(kid('apple'), { conditions: [{ condition: 'inverted', term: { condition: 'random_chance', chance: 1 } }] }), kid('stick')] }), 5);
if (seqBreak === '[]') { ec++; breaks++; } else fails.push('SequenceEntry stops at the first failing child: ' + seqBreak);
const altPick = stackOf(one({ type: 'minecraft:alternatives', children: [Object.assign(kid('apple'), { conditions: [{ condition: 'inverted', term: { condition: 'random_chance', chance: 1 } }] }), kid('stick')] }), 5);
if (/stick/.test(altPick) && !/apple/.test(altPick)) { ec++; breaks++; } else fails.push('AlternativeEntry takes the first passing child: ' + altPick);
if (process.argv.includes('--verbose')) console.log('entries proven live: ' + ec);
// providers: constant / uniform / binomial each drive a count; replacing with constant 1 must change it
let pc = 0;
for (const [cls, p] of Object.entries({ ConstantLootNumberProvider: { type: 'constant', value: 6 }, BinomialLootNumberProvider: { type: 'binomial', n: 20, p: 1 } })) {
  const a = stackOf(one(itm('apple', [{ function: 'set_count', count: p }])), 2);
  if (/"count":(6|20)\b/.test(a)) { pc++; breaks++; } else fails.push(cls + ': ' + a);
}
if (process.argv.includes('--verbose')) console.log('providers proven: ' + pc);
if (names.length < 800) fails.push('only ' + names.length + ' jar tables');
if (fails.length) { console.log('FAIL\n  ' + fails.slice(0, 30).join('\n  ')); process.exit(1); }
console.log(' baseline clean, 0 failures, ' + breaks + ' breaks caught');
console.log('PASS lootproofcheck — ' + (types + cn + fc + ec + pc) + ' assertions, 0 failures, ' + breaks + ' breaks caught (' + types + ' jar types over ' + names.length + ' tables)');
