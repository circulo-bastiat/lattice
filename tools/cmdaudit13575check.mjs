#!/usr/bin/env node
// slice 18 -- /data modify walks real NbtPath nodes (filters, [], non-list parents).
// #13575: CMD-PARITY-A slice 2 -- /clear takes an ItemPredicate (#tag, tag+NBT, unknown tag at run time); item/block id errors carry the full Identifier.
// slice 13 -- /data get entity prints the vanilla leaf types (Pos doubles, Health float, Count byte).
// slice 11 -- /data NBT path negative list indexes (IndexedListElementNode).
// slice 9 -- /data modify ... value runs StringNbtReader (mixed lists / arrays are parse errors).
// slice 8 -- /execute if|unless data storage <namespaced id> (the id was parsed as a bare word).
// slice 7 -- /data modify list element types.
// slice 6 -- /bossbar value/max stored raw.
// slice 5 -- /give minecraft:air.
// slice 4 -- /item, /kill, /tag with an empty selector.
// slice 1 -- /execute if|unless blocks over 32768 blocks = commands.execute.blocks.toobig (ExecuteCommand.testBlocksCondition).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';

let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const okAv = (c, m) => { if (c) breaks++; };

const EXTRA = ['02g_items.js', '02h_recipes.js', '07e_loot.js', '02j_sounds.js', '16_settings.js', '02f_tags.js', '07_world.js', '08_lighting.js', '07b_behaviour.js',
  '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js',
  '07c_blockentity.js', '09b_sky.js', '14j_combat.js', '07w_passive.js', '14c_raycast.js',
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07zzo2_scoreboard.js', '07s_raid.js', '07y_equip.js', '02l_advancements.js', '15g_gamerules.js', '15g_commands.js', '07q_effects.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
initRegistry(M);
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
{
  const raw = readFileSync(join(MCLITE_ROOT, 'assets', 'lang.bin'));
  M.Text.init({ lang: raw.toString('base64'), langBytes: inflateRawSync(raw).length });
}
{
  const meta = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'items.meta.json'), 'utf8'));
  M.Items.init({ items: readFileSync(join(MCLITE_ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
}
{
  const rm = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'recipes.meta.json'), 'utf8'));
  M.Recipes.init({ recipes: readFileSync(join(MCLITE_ROOT, 'assets', 'recipes.bin')).toString('base64'), recipesBytes: rm.jsonBytes });
}
M.Entities.init(); if (M.Effects && M.Effects.init) M.Effects.init();
const W = M.World, EL = M.EntityList, Sp = M.Spawn, Diff = M.Diff, C = M.Commands;
W.init(1337); M.Gen.init(1337, M.Gen.defaults()); M.Light.init(); M.Behave.init(W); EL.init(); M.Ai.init();
Sp.init(); Sp.ready = false;
M.Player = { x: 300, y: 64, z: 0, yaw: 0, pitch: 0, mode: 0, health: 20, inventory: M.Inventory.create(), syncHotbar() {} };
C.build();
const run = (l, o) => C.run(l, M.Player, o || {});

// exact boundary: 32768 allowed, 32769 rejected (vanilla: count > 32768)
const bnd = [
  ['/execute if blocks 0 64 0 31 95 31 0 200 0 all', true, 32768],
  ['/execute if blocks 0 64 0 32 95 31 0 200 0 all', false, 33792],
  ['/execute unless blocks 0 64 0 63 64 640 0 200 0 masked', false, 64 * 641],
];
for (const [l, want, n] of bnd) {
  const r = run(l);
  const good = want ? !(r.error && r.error.key === 'commands.execute.blocks.toobig')
    : (r.error && r.error.key === 'commands.execute.blocks.toobig');
  if (good) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  if (good && !want) breaks++;   // the pre-fix engine accepted every over-limit box
}
{ const r = run('/execute if blocks 0 64 0 31 64 31 0 100 0 all'); if (!(r.error && r.error.key === 'commands.execute.blocks.toobig')) pass++; else fails.push('small box rejected'); }
// ── slice 2: ItemPredicateArgumentType ─────────────────────────────────────────────────────────
const give = (l) => { const r = run(l); if (!r.ok) fails.push('setup ' + l + ' ' + JSON.stringify(r.error)); };
const brk = (c, m) => { if (c) { pass++; breaks++; } else fails.push(m); };
run('/clear @s');
give('/give @s oak_log 3'); give('/give @s birch_log 2'); give('/give @s stone 4');
{ const r = run('/clear @s #minecraft:logs 0');
  brk(r.ok && r.result === 5, '#minecraft:logs dry run counts 5 logs: ' + JSON.stringify(r.ok ? r.lines : r.error)); }
{ const r = run('/clear @s #minecraft:logs');
  brk(r.ok && r.result === 5, '#minecraft:logs removes 5: ' + JSON.stringify(r.ok ? r.lines : r.error)); }
{ const r = run('/clear @s stone 0'); ok(r.ok && r.result === 4, 'stone untouched by the tag clear: ' + JSON.stringify(r.ok ? r.lines : r.error)); }
{ const r = run('/clear @s #minecraft:nope');
  brk(r.error && r.error.key === 'arguments.item.tag.unknown' && r.error.args[0] === 'TagKey[minecraft:item / minecraft:nope]', 'unknown tag: ' + JSON.stringify(r.error)); }
{ const r = run('/clear @s #minecraft:stone_bricks{foo:1}'); ok(!r.ok, 'tag with unmatched nbt clears nothing'); }
{ const r = run('/give @s foo');
  brk(r.error && r.error.key === 'argument.item.id.invalid' && r.error.args[0] === 'minecraft:foo', 'item id error carries minecraft:foo: ' + JSON.stringify(r.error)); }
{ const r = run('/setblock 0 64 0 mod:thing');
  brk(r.error && r.error.key === 'argument.block.id.invalid' && r.error.args[0] === 'mod:thing', 'block id error keeps its namespace: ' + JSON.stringify(r.error)); }
{ const r = run('/setblock 0 64 0 foo');
  brk(r.error && r.error.key === 'argument.block.id.invalid' && r.error.args[0] === 'minecraft:foo', 'block id error carries minecraft:foo: ' + JSON.stringify(r.error)); }
// slice 3: registry-id arguments carry the Identifier; attribute/advancement use their own keys (StatusEffectArgumentType, RegistryKeyArgumentType, IdentifierArgumentType)
for (const [l, k, a] of [['/effect give @s foo', 'effect.effectNotFound', 'minecraft:foo'], ['/effect clear @s foo', 'effect.effectNotFound', 'minecraft:foo'],
  ['/enchant @s foo', 'enchantment.unknown', 'minecraft:foo'], ['/attribute @s foo get', 'attribute.unknown', 'minecraft:foo'],
  ['/advancement grant @s only foo:bar', 'advancement.advancementNotFound', 'foo:bar']]) {
  const r = run(l); brk(r.error && r.error.key === k && r.error.args[0] === a, l + ': ' + JSON.stringify(r.error)); }
// slice 4: EntityArgumentType.getEntities on an empty selection = argument.entity.notfound.entity (ItemCommand, KillCommand, TagCommand)
for (const l of ['/item replace entity @e[type=pig] hotbar.0 with stone', '/item modify entity @e[type=pig] hotbar.0 foo:bar',
  '/item replace entity @e[type=pig] hotbar.0 from entity @s hotbar.1', '/kill @e[type=pig]', '/tag @e[type=pig] add x',
  '/tag @e[type=pig] remove x', '/tag @e[type=pig] list']) {
  const r = run(l); brk(r.error && r.error.key === 'argument.entity.notfound.entity', l + ': ' + JSON.stringify(r.ok ? r.lines : r.error)); }
// slice 5: Registry.ITEM holds minecraft:air -- /give accepts it (an empty stack moves nothing, feedback still says Gave) and caps it at 100 x 64
{ const r = run('/give @s air 3'); brk(r.ok && r.lines[0] === 'Gave 3 [Air] to Player', '/give air: ' + JSON.stringify(r.ok ? r.lines : r.error)); }
{ const r = run('/give @s minecraft:air 6401'); brk(r.ok && r.result === 0 && /6400 of \[Air\]/.test(r.lines.join()), '/give air toomany: ' + JSON.stringify(r.ok ? r.lines : r.error)); }
{ const r = run('/give @s airx'); ok(r.error && r.error.key === 'argument.item.id.invalid', 'airx stays unknown'); }
// slice 6: CommandBossBar.setValue/setMaxValue store raw ints (percent alone is clamped)
{ run('/bossbar add bb6 "x"'); run('/bossbar set bb6 max 10');
  const r = run('/bossbar set bb6 value 11'); brk(r.ok && r.result === 11, 'bossbar value 11: ' + JSON.stringify(r.ok ? r.lines : r.error));
  const g = run('/bossbar get bb6 value'); brk(g.ok && g.result === 11, 'bossbar get value keeps 11: ' + JSON.stringify(g.ok ? g.lines : g.error));
  run('/bossbar set bb6 max 5'); const g2 = run('/bossbar get bb6 value'); brk(g2.ok && g2.result === 11, 'max shrink leaves value: ' + JSON.stringify(g2.ok ? g2.lines : g2.error)); }
// slice 7: NbtList.canAdd -- /data modify insert|prepend|append|set-by-index of a different tag type changes nothing = commands.data.merge.failed
{ const dm = (l) => run('/data modify storage cm7:t ' + l); const get = () => run('/data get storage cm7:t l').lines.join();
  dm('l set value [1,2,3]');
  for (const l of ['l append value "s"', 'l prepend value 1b', 'l insert 1 value {a:1}', 'l[0] set value "s"', 'l[0] set value 7b']) {
    const r = dm(l); brk(r.error && r.error.key === 'commands.data.merge.failed', l + ': ' + JSON.stringify(r.ok ? r.lines : r.error)); }
  ok(/\[1, 2, 3\]$/.test(get()), 'list unchanged after rejected edits: ' + get());
  const a = dm('l append value 4'); ok(a.ok, 'int append still works'); ok(/\[1, 2, 3, 4\]$/.test(get()), 'int appended: ' + get());
  const s = dm('l[0] set value 9'); ok(s.ok && /\[9, 2, 3, 4\]$/.test(get()), 'int index set still works: ' + get());
  dm('e set value []'); ok(dm('e append value "s"').ok, 'empty list takes a string');
  const e2 = run('/data modify storage cm7:t e append value 1'); brk(e2.error && e2.error.key === 'commands.data.merge.failed', 'list of strings refuses an int'); }
// slice 8: ExecuteCommand data storage argument is an Identifier (a:b), not a brigadier word
{ run('/data merge storage cm8:t {x:1}');
  for (const [l, good] of [['/execute if data storage cm8:t x', true], ['/execute unless data storage cm8:t q', true], ['/execute if data storage cm8:t q', false], ['/execute if data storage cm8:t x run say hi', true]]) {
    const r = run(l); const g = good ? r.ok : (r.error && r.error.key === 'commands.execute.conditional.fail');
    brk(g, l + ': ' + JSON.stringify(r.ok ? r.lines : r.error)); } }
// slice 9: NbtElementArgumentType = StringNbtReader: a mixed list is argument.nbt.list.mixed, a wrong array element argument.nbt.array.mixed
for (const [l, k, a] of [['[1,"a"]', 'argument.nbt.list.mixed', ['TAG_String', 'TAG_Int']], ['[{},1]', 'argument.nbt.list.mixed', ['TAG_Int', 'TAG_Compound']],
  ['[1b,2.0f]', 'argument.nbt.list.mixed', ['TAG_Float', 'TAG_Byte']], ['[B;1b,2]', 'argument.nbt.array.mixed', ['TAG_Int', 'TAG_Byte_Array']], ['[X;1]', 'argument.nbt.array.invalid', ['X']]]) {
  const r = run('/data modify storage cm9:t v set value ' + l);
  brk(r.error && r.error.key === k && JSON.stringify(r.error.args) === JSON.stringify(a), l + ': ' + JSON.stringify(r.ok ? r.lines : r.error)); }
for (const l of ['[1,2]', '[[1],[2]]', '[{a:1},{b:2}]', '[B;1b,2b]', '[]', '{a:[1,2]}']) { const r = run('/data modify storage cm9:t v set value ' + l); ok(r.ok, 'valid nbt ' + l + ': ' + JSON.stringify(r.error)); }
// slice 10: LivingEntity.getStackReference -- head, main hand and offhand take any item; feet/legs/chest only their own armour
{ const hd = run('/item replace entity @s armor.head with stone'); brk(hd.ok, 'armor.head takes stone: ' + JSON.stringify(hd.ok ? hd.lines : hd.error));
  for (const sl of ['armor.chest', 'armor.legs', 'armor.feet']) { const r = run('/item replace entity @s ' + sl + ' with stone'); ok(r.error && r.error.key === 'commands.item.target.no_changed.known_item', sl + ' refuses stone'); }
  const c = run('/item replace entity @s armor.chest with iron_chestplate'); ok(c.ok, 'chest takes a chestplate: ' + JSON.stringify(c.error)); }
// slice 11: IndexedListElementNode -- a negative index counts from the end (index < 0 ? size + index : index); out of range finds nothing
{ run('/data merge storage cm11:t {l:[1,2,3]}'); const gl = () => run('/data get storage cm11:t l').lines.join();
  for (const [i, v] of [[-1, 3], [-3, 1], [0, 1]]) { const r = run('/data get storage cm11:t l[' + i + ']'); brk(r.ok && r.result === v, 'get l[' + i + ']: ' + JSON.stringify(r.ok ? r.lines : r.error)); }
  for (const i of [-4, 3]) { const r = run('/data get storage cm11:t l[' + i + ']'); ok(r.error && r.error.key === 'arguments.nbtpath.nothing_found', 'get l[' + i + '] finds nothing'); }
  const st = run('/data modify storage cm11:t l[-1] set value 9'); brk(st.ok && /\[1, 2, 9\]$/.test(gl()), 'set l[-1]: ' + gl());
  const so = run('/data modify storage cm11:t l[-5] set value 9'); brk(so.error && so.error.key === 'commands.data.merge.failed' && /\[1, 2, 9\]$/.test(gl()), 'set l[-5] out of range changes nothing: ' + gl());
  const rm = run('/data remove storage cm11:t l[-2]'); brk(rm.ok && /\[1, 9\]$/.test(gl()), 'remove l[-2]: ' + gl());
  const ec = run('/execute if data storage cm11:t l[-1]'); brk(ec.ok, 'execute if data l[-1]'); }
// slice 12: NbtPathArgumentType -- quoted names, {filters}, [] on remove, and the real syntax errors (arguments.nbtpath.node.invalid)
{ run('/data merge storage cm12:t {d:{a:1,b:2},"x.y":5,l:[{a:1,n:1},{a:2,n:2},{a:1,n:3}]}'); const g = (p) => run('/data get storage cm12:t ' + p); const gl = () => run('/data get storage cm12:t l').lines.join();
  for (const [p, v] of [['"x.y"', 5], ['d{a:1}.b', 2], ['l[{a:2}].n', 2], ['l[-1].n', 3], ['d.', null]]) { const r = g(p); brk(r.ok && (v === null || r.result === v), 'get ' + p + ': ' + JSON.stringify(r.ok ? r.lines : r.error)); }
  const nf = g('d{a:9}'); brk(nf.error && nf.error.key === 'arguments.nbtpath.nothing_found', 'filter mismatch finds nothing');
  const mu = g('l[{a:1}].n'); brk(mu.error && mu.error.key === 'commands.data.get.multiple', 'two matches: ' + JSON.stringify(mu.ok ? mu.lines : mu.error));
  for (const p of ['.d', 'd..a', 'd[0]{a:1}', 'l[0]{a:1}', 'd[x]', 'd}']) { const r = g(p); brk(r.error && /^(arguments\.nbtpath\.node\.invalid|parsing\.|command\.unknown)/.test(r.error.key) && r.error.key !== 'arguments.nbtpath.nothing_found', 'syntax error ' + p + ': ' + JSON.stringify(r.ok ? r.lines : r.error)); }
  const ni = g('.d'); ok(ni.error && ni.error.key === 'arguments.nbtpath.node.invalid', '.d is node.invalid: ' + JSON.stringify(ni.error));
  const rf = run('/data remove storage cm12:t l[{a:1}]'); brk(rf.ok && rf.result === 2 && /\[\{a: 2, n: 2\}\]$/.test(gl()), 'remove filtered elements: ' + gl());
  const ra = run('/data remove storage cm12:t l[]'); brk(ra.ok && ra.result === 1 && /\[\]$/.test(gl()), 'remove [] clears the list: ' + gl());
  const rq = run('/data remove storage cm12:t "x.y"'); brk(rq.ok, 'remove quoted key');
  const rn = run('/data remove storage cm12:t d{a:9}'); ok(rn.error && rn.error.key === 'commands.data.merge.failed', 'remove with failing filter');
  const ec = run('/execute if data storage cm12:t d{a:1}'); brk(ec.ok, 'execute if data with filter'); }
// slice 13: Entity.writeNbt Pos = doubles, LivingEntity.writeCustomDataToNbt Health = float, ItemStack.writeNbt Count = byte
{ run('/clear @s'); give('/give @s stone 3');
  const g = (p) => run('/data get entity @s' + (p ? ' ' + p : ''));
  const t = (p, want) => { const r = g(p); brk(r.ok && r.lines.join().endsWith(want), 'data get entity @s ' + p + ' ends ' + want + ': ' + JSON.stringify(r.ok ? r.lines : r.error)); };
  t('Health', ': 20.0f'); t('Pos[0]', ': 300.0d'); t('Pos[1]', ': 64.0d'); t('Inventory[0].Count', ': 3b'); t('Inventory[0].Slot', ': 0b');
  const r = g(''); brk(r.ok && /Pos: \[300\.0d, 64\.0d, 0\.0d\]/.test(r.lines.join()) && /Health: 20\.0f/.test(r.lines.join()), 'whole compound typed: ' + JSON.stringify(r.lines));
  const sc = run('/data get entity @s Health 2'); ok(sc.ok && sc.result === 40, 'scaled get still 40: ' + JSON.stringify(sc.ok ? sc.result : sc.error));
  const ex = run('/execute if data entity @s Health'); ok(ex.ok, 'execute if data entity @s Health');
  const sel = run('/execute if entity @s[nbt={Health:20f}]'); ok(sel.ok, 'selector nbt still matches: ' + JSON.stringify(sel.ok ? sel.lines : sel.error)); }
// slice 14: EntitySelectorOptions 'type' -- an unknown entity type is argument.entity.options.type.invalid at parse time (it used to select nothing)
{ const t = (l, key, arg0) => { const r = run(l); brk(r.error && r.error.key === key && (arg0 === undefined || r.error.args[0] === arg0), l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error)); };
  t('/execute as @e[type=foo] run say hi', 'argument.entity.options.type.invalid', 'minecraft:foo');
  t('/kill @e[type=!minecraft:nope]', 'argument.entity.options.type.invalid', 'minecraft:nope');
  t('/data get entity @e[type=other:zombie,limit=1] Health', 'argument.entity.options.type.invalid', 'other:zombie');
  for (const l of ['/execute as @e[type=zombie] run say hi', '/execute as @e[type=minecraft:zombie] run say hi', '/execute as @e[type=!zombie] run say hi', '/execute as @e[type=player] run say hi', '/execute as @e[type=#minecraft:skeletons] run say hi']) { const r = run(l); ok(!(r.error && /options\.type\.invalid/.test(r.error.key)), 'valid type still parses: ' + l); } }
// slice 15: ExecuteCommand `if|unless block` takes a BlockPredicateArgumentType -- `#tag` and a partial `[props]` list match any state carrying them (it was one exact blockState)
{ W.getOrCreate(18, 0).state = M.CH.GENERATED; const e = (l) => run(l);
  e('/setblock 300 70 0 oak_stairs[facing=east,half=top]'); e('/setblock 301 70 0 oak_log'); e('/setblock 302 70 0 stone');
  const pass_ = [['/execute if block 300 70 0 oak_stairs[facing=east]', 1], ['/execute if block 300 70 0 #minecraft:stairs', 1], ['/execute if block 301 70 0 #minecraft:logs', 1], ['/execute if block 300 70 0 oak_stairs[half=top,facing=east]', 1], ['/execute if block 300 70 0 oak_stairs', 1]];
  const fail_ = [['/execute if block 300 70 0 oak_stairs[facing=west]', 0], ['/execute if block 302 70 0 #minecraft:logs', 0], ['/execute unless block 301 70 0 #minecraft:logs', 0]];
  for (const [l] of pass_) { const r = e(l); brk(r.ok, l + ': ' + JSON.stringify(r.ok ? r.lines : r.error)); }
  for (const [l] of fail_) { const r = e(l); ok(r.error && r.error.key === 'commands.execute.conditional.fail', l + ' should fail: ' + JSON.stringify(r.ok ? r.lines : r.error)); }
  const un = e('/execute unless block 302 70 0 #minecraft:logs'); brk(un.ok, 'unless block tag: ' + JSON.stringify(un.ok ? un.lines : un.error));
  const bad = e('/execute if block 300 70 0 #minecraft:nope'); brk(bad.error && bad.error.key === 'arguments.block.tag.unknown', 'unknown block tag: ' + JSON.stringify(bad.ok ? bad.lines : bad.error)); }
// slice 16: EntitySelectorOptions.getHandler -- an unknown key is options.unknown, a once-only key twice (or a second positive type) is options.inapplicable, a negative distance is distance.negative
{ const t = (l, key, arg0) => { const r = run(l); brk(r.error && r.error.key === key && (arg0 === undefined || r.error.args[0] === arg0), l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error)); };
  t('/execute if entity @s[unknown=1]', 'argument.entity.options.unknown', 'unknown');
  t('/execute if entity @s[bogus]', 'argument.entity.options.unknown', 'bogus');
  t('/execute if entity @s[x=1,x=2]', 'argument.entity.options.inapplicable', 'x');
  t('/execute if entity @s[distance=..1,distance=..2]', 'argument.entity.options.inapplicable', 'distance');
  t('/execute if entity @s[type=player,type=player]', 'argument.entity.options.inapplicable', 'type');
  t('/execute if entity @s[type=!player,type=player]', 'argument.entity.options.inapplicable', 'type');
  t('/execute if entity @s[team=a,team=b]', 'argument.entity.options.inapplicable', 'team');
  t('/execute if entity @s[distance=-1..]', 'argument.entity.options.distance.negative');
  for (const l of ['/execute if entity @s[type=!player,type=!zombie]', '/execute if entity @s[tag=a,tag=b]', '/execute if entity @s[team=!a,team=!b]', '/execute if entity @s[name=!a,name=!b]', '/execute if entity @s[distance=..5]']) { const r = run(l); ok(!(r.error && /^argument\.entity\.options/.test(r.error.key)), 'still parses: ' + l + ' ' + JSON.stringify(r.error)); } }
// slice 17: Registry.ITEM holds minecraft:air -- /item replace ... with air is accepted (ItemStackArgumentType) and empties the slot; feedback names [Air]
{ run('/give @s stone 3'); const r = run('/item replace entity @s hotbar.0 with air'); brk(r.ok && r.lines[0] === 'Replaced a slot on Player with [Air]', 'item replace with air: ' + JSON.stringify(r.ok ? r.lines : r.error));
  const g = run('/clear @s stone 0'); ok(g.error && g.error.key === 'clear.failed.single', 'slot emptied: ' + JSON.stringify(g.ok ? g.lines : g.error));
  const x = run('/item replace entity @s hotbar.0 with airx'); ok(x.error && x.error.key === 'argument.item.id.invalid', 'airx stays unknown'); }
// slice 18: /data modify walks the real NbtPath nodes (getTerminals / PathNode.getOrInit / PathNode.set): filters, [] and non-list parents (they were string-split and reported "Modified" while changing nothing)
{ const d = (l) => run(l); const g = () => { const r = run('/data get storage s:p x'); return r.ok ? r.lines[0].replace(/^.*contents: /, '') : JSON.stringify(r.error); };
  d('/data modify storage s:p x set value {b:[1,2,3],c:[{k:1},{k:2}],d:{}}');
  const f = (l, key) => { const r = d(l); brk(r.error && r.error.key === key, l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error)); };
  f('/data modify storage s:p x.b[{}] set value 5', 'commands.data.merge.failed');
  f('/data modify storage s:p x.c[{k:3}] set value {k:3,z:1}', 'commands.data.merge.failed');
  f('/data modify storage s:p x.d[0] set value 1', 'commands.data.merge.failed');
  f('/data modify storage s:p x.c[7].z set value 1', 'arguments.nbtpath.nothing_found');
  ok(g() === '{b: [1, 2, 3], c: [{k: 1}, {k: 2}], d: {}}', 'failed modifies change nothing: ' + g());
  const s1 = d('/data modify storage s:p x.c[{k:1}].z set value 4'); brk(s1.ok && g() === '{b: [1, 2, 3], c: [{k: 1, z: 4}, {k: 2}], d: {}}', 'filter then name set: ' + g());
  const s2 = d('/data modify storage s:p x.c[{k:2}] set value {k:2,y:1b}'); brk(s2.ok && /\{k: 2, y: 1b\}/.test(g()), 'filter set replaces the match: ' + g());
  const s3 = d('/data modify storage s:p x.c[{k:9}].z set value 4'); brk(s3.ok && /\{k: 9, z: 4\}\]/.test(g()), 'unmatched filter in the middle creates its pattern: ' + g());
  const s4 = d('/data modify storage s:p x.c[].w set value 1'); brk(s4.ok && (g().match(/w: 1/g) || []).length === 3, '[] reaches every element: ' + g());
  const s5 = d('/data modify storage s:p x.c[{k:1}].l append value 1'); brk(s5.ok && /l: \[1\]/.test(g()), 'append under a filter: ' + g());
  const s6 = d('/data modify storage s:p x.c[{k:1}] merge value {m:1}'); brk(s6.ok && /m: 1/.test(g()), 'merge into a filtered element: ' + g());
  const s7 = d('/data modify storage s:p x.b[] set value 8'); brk(s7.ok && /b: \[8, 8, 8\]/.test(g()), '[] set rewrites every element: ' + g()); }
// slice 19: EnchantCommand -- EnchantmentHelper.isCompatible uses canCombine (canAccept is `this != other`), so re-enchanting with an enchantment the stack already has is "incompatible"; the name is Item.getName (a BlockItem uses block.minecraft.*)
{ M.Player.slot = 0; run('/clear @s'); run('/give @s diamond_sword');
  const a = run('/enchant @s sharpness'); ok(a.ok, 'first sharpness applies: ' + JSON.stringify(a.ok ? a.lines : a.error));
  const b = run('/enchant @s sharpness'); brk(b.error && b.error.key === 'commands.enchant.failed.incompatible' && b.error.args[0] === 'Diamond Sword', 'second sharpness is incompatible: ' + JSON.stringify(b.ok ? b.lines : b.error));
  const c = run('/enchant @s smite'); ok(c.error && c.error.key === 'commands.enchant.failed.incompatible', 'smite vs sharpness');
  const u = run('/enchant @s unbreaking 3'); ok(u.ok, 'unbreaking applies');
  const u2 = run('/enchant @s unbreaking 2'); brk(u2.error && u2.error.key === 'commands.enchant.failed.incompatible', 'same enchant again: ' + JSON.stringify(u2.ok ? u2.lines : u2.error));
  run('/clear @s'); run('/give @s stone');
  const st = run('/enchant @s sharpness'); brk(st.error && st.error.key === 'commands.enchant.failed.incompatible' && st.error.args[0] === 'Stone', 'block item name: ' + JSON.stringify(st.ok ? st.lines : st.error)); }
// slice 20: BlockArgumentParser reports blockId.toString() -- the full "minecraft:oak_stairs" -- in argument.block.property.{unknown,duplicate,novalue,invalid}
{ W.loadedAt = () => true;
  const e = (l, key, a) => { const r = run(l); brk(r.error && r.error.key === key && JSON.stringify(r.error.args) === JSON.stringify(a), l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error)); };
  e('/setblock 300 100 0 oak_stairs[foo=1]', 'argument.block.property.unknown', ['minecraft:oak_stairs', 'foo']);
  e('/setblock 300 100 0 oak_stairs[facing=up]', 'argument.block.property.invalid', ['minecraft:oak_stairs', 'up', 'facing']);
  e('/setblock 300 100 0 oak_stairs[facing=north,facing=east]', 'argument.block.property.duplicate', ['facing', 'minecraft:oak_stairs']);
  e('/setblock 300 100 0 oak_stairs[facing]', 'argument.block.property.novalue', ['facing', 'minecraft:oak_stairs']);
  e('/execute if block 300 100 0 oak_stairs[foo=1] run say x', 'argument.block.property.unknown', ['minecraft:oak_stairs', 'foo']);
  e('/execute if block 300 100 0 minecraft:oak_stairs[facing=up] run say x', 'argument.block.property.invalid', ['minecraft:oak_stairs', 'up', 'facing']); }
// slice 21: DebugCommand has a `function <name>` branch (level 3): unknown id = arguments.function.unknown, else commands.debug.function.success.single(count, id, debug-trace-*.txt)
{ C.functions['t:f'] = ['say a', 'say b'];
  const u = run('/debug function t:nope'); brk(u.error && u.error.key === 'arguments.function.unknown', 'unknown function: ' + JSON.stringify(u.ok ? u.lines : u.error));
  const f = run('/debug function t:f'); brk(f.ok && f.result === 2 && /Traced 2 commands from function 't:f' to output file debug-trace-\d{4}-\d\d-\d\d_\d\d\.\d\d\.\d\d\.txt/.test(f.lines[0]), 'traces 2 commands: ' + JSON.stringify(f.ok ? f.lines : f.error));
}
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
