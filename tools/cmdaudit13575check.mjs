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

// getLoadedBlockPos runs before the size test (#13575 slice 23), so the boxes below must sit on loaded chunks
for (let cx = 0; cx < 4; cx++) for (let cz = 0; cz < 41; cz++) { const c = W.makeChunk(cx, cz); c.state = M.CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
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
  const s1 = d('/data modify storage s:p x.c[{k:1}].z set value 4'); brk(s1.ok && g() === '{b: [1, 2, 3], c: [{z: 4, k: 1}, {k: 2}], d: {}}', 'filter then name set: ' + g());
  const s2 = d('/data modify storage s:p x.c[{k:2}] set value {k:2,y:1b}'); brk(s2.ok && /\{y: 1b, k: 2\}/.test(g()), 'filter set replaces the match: ' + g());
  const s3 = d('/data modify storage s:p x.c[{k:9}].z set value 4'); brk(s3.ok && /\{z: 4, k: 9\}\]/.test(g()), 'unmatched filter in the middle creates its pattern: ' + g());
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
// slice 22: /setblock and /fill place with flags=2 and no survival check, so unsupported blocks (torch, door, sign) are placed mid-air
{ for (const [cx, cz] of [[18, 0], [19, 0]]) { const c = W.makeChunk(cx, cz); c.state = M.CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
  const air = (x) => W.getBlock(x, 100, 0) === 0;
  const a = run('/setblock 308 100 0 torch'); brk(a.ok && W.getBlock(308, 100, 0) === M.States.stateOf('torch'), 'setblock torch mid-air: ' + JSON.stringify(a.ok ? a.lines : a.error));
  const b = run('/setblock 312 100 0 oak_sign[rotation=3]'); brk(b.ok && !air(312), 'setblock sign mid-air: ' + JSON.stringify(b.ok ? b.lines : b.error));
  const c = run('/fill 314 100 0 314 100 0 torch'); brk(c.ok && c.result === 1 && !air(314), 'fill torch mid-air: ' + JSON.stringify(c.ok ? c.lines : c.error));
}
// slice 23: ExecuteCommand.getExistsConditionExecute / executePositiveBlockCondition -- `if entity|blocks` as the last word is pass_count(n) and returns n;
// `unless` with n > 0 is fail_count(n); `if blocks ... masked` counts only the compared (non-air) blocks, 0 is still a pass
{ run('/fill 300 110 0 301 110 0 stone'); run('/fill 302 110 0 303 110 0 stone');
  const a = run('/execute if blocks 300 110 0 301 110 0 302 110 0 all'); brk(a.ok && a.result === 2 && a.lines[0] === 'Test passed, count: 2', 'if blocks all: ' + JSON.stringify(a.ok ? [a.result, a.lines] : a.error));
  const b = run('/execute unless blocks 300 110 0 301 110 0 302 110 0 all'); brk(!b.ok && b.error.key === 'commands.execute.conditional.fail_count' && b.error.args[0] === '2', 'unless blocks all: ' + JSON.stringify(b.ok ? b.lines : b.error));
  const c = run('/execute if blocks 300 111 0 301 111 0 302 111 0 masked'); brk(c.ok && c.result === 0 && c.lines[0] === 'Test passed, count: 0', 'masked over air: pass_count 0: ' + JSON.stringify(c.ok ? [c.result, c.lines] : c.error));
  const d = run('/execute if blocks 300 110 0 301 110 0 300 112 0 all'); brk(!d.ok && d.error.key === 'commands.execute.conditional.fail', 'mismatch fails: ' + JSON.stringify(d.ok ? d.lines : d.error));
  const e = run('/execute unless blocks 300 110 0 301 110 0 300 112 0 all'); brk(e.ok && e.result === 1 && e.lines[0] === 'Test passed', 'unless mismatch passes: ' + JSON.stringify(e.ok ? e.lines : e.error));
  const f = run('/execute if entity @s'); brk(f.ok && f.result === 1 && f.lines[0] === 'Test passed, count: 1', 'if entity: ' + JSON.stringify(f.ok ? [f.result, f.lines] : f.error));
  const g = run('/execute unless entity @s'); brk(!g.ok && g.error.key === 'commands.execute.conditional.fail_count' && g.error.args[0] === '1', 'unless entity: ' + JSON.stringify(g.ok ? g.lines : g.error));
  const h = run('/execute unless entity @e[type=zombie]'); brk(h.ok && h.result === 1 && h.lines[0] === 'Test passed', 'unless entity none: ' + JSON.stringify(h.ok ? h.lines : h.error));
  const i = run('/execute if entity @e[type=zombie]'); brk(!i.ok && i.error.key === 'commands.execute.conditional.fail', 'if entity none: ' + JSON.stringify(i.ok ? i.lines : i.error));
  const realLoaded = (x, z) => { const c = W.get(x >> 4, z >> 4); return !!c && c.state >= M.CH.GENERATED; }; W.loadedAt = realLoaded; W.get(0, 0).state = 0;
  const j = run('/execute if blocks 0 110 0 0 110 0 300 110 0 all'); brk(!j.ok && j.error.key === 'argument.pos.unloaded', 'unloaded blocks pos: ' + JSON.stringify(j.ok ? j.lines : j.error));
}
// slice 24: /item replace ... with <item> <count> goes through ItemStackArgument.createStack(count, true): count > max stack = arguments.item.overstacked(id, max)
{ const a = run('/item replace entity @s weapon.mainhand with ender_pearl 20'); brk(!a.ok && a.error.key === 'arguments.item.overstacked' && a.error.args[0] === 'minecraft:ender_pearl' && a.error.args[1] === '16', 'overstacked pearls: ' + JSON.stringify(a.ok ? a.lines : a.error));
  const b = run('/item replace entity @s weapon.mainhand with diamond_sword 2'); brk(!b.ok && b.error.key === 'arguments.item.overstacked' && b.error.args[1] === '1', 'overstacked sword: ' + JSON.stringify(b.ok ? b.lines : b.error));
  const c = run('/item replace entity @s weapon.mainhand with ender_pearl 16'); brk(c.ok, 'full stack ok: ' + JSON.stringify(c.ok ? c.lines : c.error));
}
// slice 25: StringReader.readInt = Integer.parseInt; a number past 32 bits is parsing.int.invalid(<text>), not argument.integer.big
{ const a = run('/give @s stone 99999999999'); brk(!a.ok && a.error.key === 'parsing.int.invalid' && a.error.args[0] === '99999999999', 'give overflow: ' + JSON.stringify(a.ok ? a.lines : a.error));
  const b = run('/give @s stone -2147483649'); brk(!b.ok && b.error.key === 'parsing.int.invalid', 'give underflow: ' + JSON.stringify(b.ok ? b.lines : b.error));
  const c = run('/give @s stone 2147483648'); brk(!c.ok && c.error.key === 'parsing.int.invalid', 'give 2^31: ' + JSON.stringify(c.ok ? c.lines : c.error));
  const d = run('/clear @s stone 0'); ok(d.ok || d.error, 'clear still parses'); }
// slice 26: ExecuteCommand `if block` reads getLoadedBlockPos (argument.pos.unloaded, then argument.pos.outofworld) and BlockPredicateArgumentType takes a trailing {nbt} matched against the block entity
{ W.loadedAt = () => true;
  const e = (l, key) => { const r = run(l); brk(!r.ok && r.error.key === key, l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error)); };
  e('/execute if block 300 320 0 air', 'argument.pos.outofworld');
  e('/execute unless block 300 -65 0 air', 'argument.pos.outofworld');
  W.loadedAt = () => false; e('/execute if block 300 100 0 air', 'argument.pos.unloaded'); W.loadedAt = () => true;
  const s = run('/setblock 300 100 0 chest'); ok(s.ok, 'chest placed'); M.BlockEntities.init();
  const be = M.BlockEntities.create(300, 100, 0, 'chest'); if (!be.items) be.items = []; be.items[0] = M.Inventory.stack('stone', 1, 0);
  const y1 = run('/execute if block 300 100 0 chest{Items:[{Slot:0b}]}'); brk(y1.ok, 'nbt subset matches: ' + JSON.stringify(y1.ok ? y1.lines : y1.error));
  const n1 = run('/execute if block 300 100 0 chest{Items:[{Slot:5b}]}'); brk(!n1.ok && n1.error.key === 'commands.execute.conditional.fail', 'nbt mismatch: ' + JSON.stringify(n1.ok ? n1.lines : n1.error));
  const n2 = run('/execute if block 300 101 0 stone{x:1}'); ok(!n2.ok, 'no block entity, no match');
  const n3 = run('/execute if block 300 100 0 chest{Items:[{Slot:0b}'); ok(!n3.ok && n3.error.key !== 'commands.execute.conditional.fail', 'bad nbt is a parse error');
  const f = run('/fill 300 100 0 300 100 0 air replace chest{Items:[{Slot:5b}]}'); brk(!f.ok && f.error.key === 'commands.fill.failed' && W.getBlock(300, 100, 0) !== 0, 'fill replace nbt mismatch leaves the chest: ' + JSON.stringify(f.ok ? f.lines : f.error));
  const g = run('/fill 300 100 0 300 100 0 air replace chest{Items:[{Slot:0b}]}'); brk(g.ok && W.getBlock(300, 100, 0) === 0, 'fill replace nbt match clears it: ' + JSON.stringify(g.ok ? g.lines : g.error)); }
// slice 27: CommandContextBuilder.withNode sets command = node.getCommand(): a trailing literal with no executes (`clone .. filtered`) is unknown.command, it must not run the parent node's command
{ W.loadedAt = () => true; run('/fill 20 64 20 21 64 21 stone'); run('/fill 25 64 25 26 64 26 air');
  const a = run('/clone 20 64 20 21 64 21 25 64 25 filtered'); brk(!a.ok && a.error.key === 'command.unknown.command' && W.getBlock(25, 64, 25) === 0, 'clone filtered with no filter: ' + JSON.stringify(a.ok ? a.lines : a.error));
  const b = run('/clone 20 64 20 21 64 21 25 64 25 filtered stone'); brk(b.ok && W.getBlock(25, 64, 25) !== 0, 'clone filtered stone still works: ' + JSON.stringify(b.ok ? b.lines : b.error));
  const c = run('/clone 20 64 20 21 64 21 25 64 25 masked'); ok(c.ok, 'masked alone executes'); }
// slice 28: chat text goes through StringUtils.normalizeSpace(trim()) before Brigadier sees it (ChatScreen.normalize, ServerGamePacketListenerImpl.onChatMessage)
{ const n = C.normalizeSpace;
  brk(typeof n === 'function' && n('/help  gamemode ') === '/help gamemode', 'collapse + trim: ' + (n && JSON.stringify(n('/help  gamemode '))));
  brk(n('\t/say\u00a0 a \n b  ') === '/say a b', 'nbsp/tab/newline collapse: ' + JSON.stringify(n('\t/say\u00a0 a \n b  ')));
  ok(n('/say a') === '/say a' && n('   ') === '', 'plain text and blanks');
  const r = run(n('/help  gamemode creative')); brk(r.ok && r.lines[0] === '/gamemode creative [<target>]', 'normalized help runs: ' + JSON.stringify(r.ok ? r.lines : r.error));
  const src = readFileSync(join(MCLITE_ROOT, 'src', '15c_chat.js'), 'utf8');
  brk(/C\.send = [\s\S]{0,400}normalizeSpace\(C\.input\)/.test(src), 'Chat.send normalizes the typed line'); }
// slice 29: PlayerEntity.getNextLevelExperience is Java int math and totalExperience is clamp(.., 0, Integer.MAX_VALUE): /xp at level 2^31-1 never yields a 20-digit point count
{ const Sv = M.Survival;
  brk(Sv.xpNeeded(2147483647) === 2147483481, 'xpNeeded wraps like int: ' + Sv.xpNeeded(2147483647));
  brk(Sv.xpNeeded(30) === 112 && Sv.xpNeeded(15) === 37 && Sv.xpNeeded(0) === 7, 'ordinary levels unchanged');
  run('/xp set @s 0 levels'); run('/xp set @s 5 points'); const a = run('/xp set @s 2147483647 levels'); ok(a.ok, 'set huge level');
  const q = run('/xp query @s points'); brk(q.ok && Number.isInteger(q.result) && q.result >= 0 && q.result <= 2147483647, 'query points stays an int: ' + JSON.stringify(q.ok ? q.result : q.error));
  const b = run('/xp add @s 2147483647 points'); ok(b.ok, 'add huge points');
  const q2 = run('/xp query @s points'); brk(q2.ok && q2.result >= 0 && q2.result <= 2147483647, 'points after add stay int: ' + JSON.stringify(q2.ok ? q2.result : q2.error));
  brk(M.Player.xpTotal <= 2147483647 && M.Player.xpTotal >= 0, 'xpTotal clamped: ' + M.Player.xpTotal); }
// slice 30: PlayerEntity.getStackReference(200+i) is the ender chest (/item ... enderchest.N); the engine said "no_changed" for it
{ const P = M.Player; P.enderItems = new Array(27);
  const a = run('/item replace entity @s enderchest.26 with stone 3'); brk(a.ok && P.enderItems[26] && P.enderItems[26].n === 3, 'replace enderchest.26: ' + JSON.stringify(a.ok ? a.lines : a.error));
  const b = run('/item replace entity @s enderchest.0 from entity @s enderchest.26'); brk(b.ok && P.enderItems[0] && P.enderItems[0].n === 3, 'copy enderchest.26 -> enderchest.0: ' + JSON.stringify(b.ok ? b.lines : b.error));
  const c = run('/item replace entity @s hotbar.4 from entity @s enderchest.0'); brk(c.ok && M.Inventory.getItem(P.inventory, 4).n === 3, 'ender chest -> hotbar');
  const d = run('/item replace entity @s villager.0 with stone'); brk(!d.ok && d.error.key === 'commands.item.target.no_changed.known_item', 'a player still has no villager slots: ' + JSON.stringify(d.ok ? d.lines : d.error)); }
// slice 31: DebugCommand (1.18.2) registers start, stop, function only; the engine had an extra `/debug report`
{ const r = run('/debug report'); brk(!r.ok && r.error.key === 'command.unknown.argument', '/debug report is not a vanilla branch: ' + JSON.stringify(r.ok ? r.lines : r.error));
  const f = run('/debug start'); ok(f.ok, 'start still works'); run('/debug stop'); }
// slice 32: /clone copies each source block entity (CloneCommand saves/loads its NBT); /data get prints container Slot/Count as bytes (ContainerHelper.saveAllItems)
{ M.BlockEntities.init(); W.loadedAt = () => true;
  run('/setblock 301 100 0 chest'); run('/item replace block 301 100 0 container.0 with stone 5');
  const g = run('/data get block 301 100 0 Items'); brk(g.ok && /Slot: 0b/.test(g.lines[0]) && /Count: 5b/.test(g.lines[0]), 'Items print byte leaves: ' + JSON.stringify(g.ok ? g.lines : g.error));
  brk(g.ok && /\{Slot: 0b, id: "minecraft:stone", Count: 5b\}/.test(g.lines[0]), 'compound keys print in Java HashMap order (Slot, id, Count): ' + JSON.stringify(g.ok ? g.lines : g.error));
  const c = run('/clone 301 100 0 301 100 0 302 100 0'); ok(c.ok, 'clone runs');
  const d = run('/data get block 302 100 0 Items'); brk(d.ok && /id: "minecraft:stone"/.test(d.lines[0]) && /Count: 5b/.test(d.lines[0]), 'clone carries the chest contents: ' + JSON.stringify(d.ok ? d.lines : d.error));
  run('/item replace block 301 100 0 container.0 with dirt 2'); const e = run('/data get block 302 100 0 Items'); brk(e.ok && /stone/.test(e.lines[0]) && !/dirt/.test(e.lines[0]), 'copy is independent of the source');
  run('/setblock 303 100 0 chest'); run('/item replace block 303 100 0 container.3 with gold_ingot 1');
  run('/clone 301 100 0 301 100 0 303 100 0'); const f = run('/data get block 303 100 0 Items'); brk(f.ok && /dirt/.test(f.lines[0]) && !/gold_ingot/.test(f.lines[0]), 'same-type destination is cleared first: ' + JSON.stringify(f.ok ? f.lines : f.error));
  const m = run('/clone 301 100 0 301 100 0 304 100 0 replace move'); ok(m.ok, 'move runs'); const h = run('/data get block 304 100 0 Items'); brk(h.ok && /dirt/.test(h.lines[0]), 'move carries contents: ' + JSON.stringify(h.ok ? h.lines : h.error));
  const i2 = run('/data get block 301 100 0'); ok(!i2.ok, 'move clears the source block entity'); }
// slice 34: BlockEntity.saveWithFullMetadata writes `id`; signs print Text1-4/Color/GlowingText, furnaces BurnTime/CookTime/CookTimeTotal/RecipesUsed
{ run('/setblock 310 100 0 chest'); run('/setblock 311 100 0 furnace'); run('/setblock 312 101 0 oak_sign');
  const a = run('/data get block 310 100 0 id'); brk(a.ok && /"minecraft:chest"/.test(a.lines[0]), 'chest id: ' + JSON.stringify(a.ok ? a.lines : a.error));
  const f = run('/data get block 311 100 0'); brk(f.ok && /BurnTime: 0s/.test(f.lines[0]) && /CookTimeTotal: 200s/.test(f.lines[0]) && /RecipesUsed: \{\}/.test(f.lines[0]), 'furnace fields: ' + JSON.stringify(f.ok ? f.lines : f.error));
  const g = run('/data get block 312 101 0'); brk(g.ok && /Text1: '\{"text":""\}'/.test(g.lines[0]) && /Color: "black"/.test(g.lines[0]) && /GlowingText: 0b/.test(g.lines[0]) && /id: "minecraft:sign"/.test(g.lines[0]), 'sign fields: ' + JSON.stringify(g.ok ? g.lines : g.error)); }
// slice 35: BaseContainerBlockEntity saves/loads CustomName; /data merge block ... {CustomName:..} sticks
{ run('/setblock 313 100 0 chest'); const m = run('/data merge block 313 100 0 {CustomName:\'"x"\'}'); ok(m.ok, 'merge runs');
  const g = run('/data get block 313 100 0 CustomName'); brk(g.ok && /'"x"'/.test(g.lines[0]), 'CustomName read back: ' + JSON.stringify(g.ok ? g.lines : g.error)); }
// slice 36: LockableContainerBlockEntity saves/loads ContainerLock ("Lock", written only when non-empty; absent on load = empty)
{ run('/setblock 314 100 0 chest'); const a = run('/data get block 314 100 0 Lock'); ok(!a.ok, 'no Lock on a fresh chest');
  const m = run('/data merge block 314 100 0 {Lock:"k"}'); ok(m.ok, 'merge Lock runs');
  const g = run('/data get block 314 100 0 Lock'); brk(g.ok && /"k"/.test(g.lines[0]), 'Lock read back: ' + JSON.stringify(g.ok ? g.lines : g.error));
  const r = run('/data remove block 314 100 0 Lock'); brk(r.ok, 'remove Lock: ' + JSON.stringify(r.ok ? r.lines : r.error));
  const h = run('/data get block 314 100 0 Lock'); brk(!h.ok, 'Lock gone after remove');
  run('/data merge block 314 100 0 {Lock:""}'); const i = run('/data get block 314 100 0 Lock'); brk(!i.ok, 'empty Lock is not written'); }
// slice 37: PlayerEntity.writeCustomDataToNbt (+HungerManager, PlayerAbilities, ServerPlayerEntity.playerGameType) -- `/data get entity @s` printed only Pos/Health/Inventory
{ const P = M.Player; M.Gamemode.set(P, 1); P.xpLevel = 7; P.xpProgress = 0.5; P.xpTotal = 91; P.score = 12; P.food = 17; P.saturation = 2.5; P.exhaustion = 1.5; P.inventory.selected = 3;
  const g = (p) => run('/data get entity @s ' + p);
  const a = g('abilities'); brk(a.ok && /instabuild: 1b/.test(a.lines[0]) && /mayfly: 1b/.test(a.lines[0]) && /invulnerable: 1b/.test(a.lines[0]) && /flySpeed: 0\.05f/.test(a.lines[0]) && /walkSpeed: 0\.1f/.test(a.lines[0]), 'creative abilities: ' + JSON.stringify(a.ok ? a.lines : a.error));
  const x = g('XpLevel'); brk(x.ok && /: 7$/.test(x.lines[0]), 'XpLevel int: ' + JSON.stringify(x.ok ? x.lines : x.error));
  const xp = g('XpP'); brk(xp.ok && /0\.5f$/.test(xp.lines[0]), 'XpP float: ' + JSON.stringify(xp.ok ? xp.lines : xp.error));
  const f = g('foodLevel'); brk(f.ok && /: 17$/.test(f.lines[0]), 'foodLevel');
  const fs = g('foodSaturationLevel'); brk(fs.ok && /2\.5f$/.test(fs.lines[0]), 'foodSaturationLevel float');
  const fe = g('foodExhaustionLevel'); brk(fe.ok && /1\.5f$/.test(fe.lines[0]), 'foodExhaustionLevel float');
  const sl = g('SelectedItemSlot'); brk(sl.ok && /: 3$/.test(sl.lines[0]), 'SelectedItemSlot int');
  const gt = g('playerGameType'); brk(gt.ok && /: 1$/.test(gt.lines[0]), 'playerGameType int');
  const sc = g('Score'); brk(sc.ok && /: 12$/.test(sc.lines[0]), 'Score');
  const st = g('SleepTimer'); brk(st.ok && /0s$/.test(st.lines[0]), 'SleepTimer short');
  const q = run('/execute if data entity @s abilities.mayfly'); brk(q.ok, 'if data reads nested abilities.mayfly');
  M.Gamemode.set(P, 0); const b = g('abilities.mayfly'); brk(b.ok && /0b$/.test(b.lines[0]), 'survival mayfly 0b: ' + JSON.stringify(b.ok ? b.lines : b.error)); }
// slice 38: NbtPredicate.entityToNbt adds SelectedItem (the main-hand stack) for a player holding something
{ const P = M.Player; P.inventory.selected = 0; run('/item replace entity @s hotbar.0 with stone 2');
  const a = run('/data get entity @s SelectedItem'); brk(a.ok && /id: "minecraft:stone"/.test(a.lines[0]) && /Count: 2b/.test(a.lines[0]) && !/Slot/.test(a.lines[0]), 'SelectedItem is the held stack: ' + JSON.stringify(a.ok ? a.lines : a.error));
  run('/item replace entity @s hotbar.0 with air'); const b = run('/data get entity @s SelectedItem'); brk(!b.ok, 'empty hand: no SelectedItem'); }
// slice 39: EnderChestBlockEntity is not an Inventory (.decomp), so /item replace|from on it is not_a_container; a real chest still works
{ run('/setblock 315 100 0 ender_chest'); run('/setblock 316 100 0 chest');
  const a = run('/item replace block 315 100 0 container.0 with stone'); brk(!a.ok && a.error.key === 'commands.item.target.not_a_container', 'ender chest target: ' + JSON.stringify(a.ok ? a.lines : a.error));
  const b = run('/item replace block 316 100 0 container.1 from block 315 100 0 container.0'); brk(!b.ok && b.error.key === 'commands.item.source.not_a_container', 'ender chest source: ' + JSON.stringify(b.ok ? b.lines : b.error));
  const c = run('/item replace block 316 100 0 container.0 with stone'); ok(c.ok, 'chest still a container: ' + JSON.stringify(c.ok ? c.lines : c.error)); }
// slice 40: ColumnPosArgumentType uses CoordinateArgument.parse(reader): '^' is argument.pos.mixed (not pos2d.incomplete); '0 ' with no z is missing.int
{ const k = (l) => { const r = run(l); return r.ok ? 'ok' : r.error.key; };
  for (const l of ['/forceload add ^ ^', '/forceload add 0 ^', '/forceload add ^1 0', '/forceload add ~ ^', '/forceload add 0 0 ^ ^', '/forceload query ^ ^', '/forceload remove ^ ^'])
    brk(k(l) === 'argument.pos.mixed', l + ' -> ' + k(l));
  ok(k('/forceload add 0') === 'argument.pos2d.incomplete', 'single coordinate still incomplete');
  ok(k('/forceload add 0.5 0.5') === 'parsing.int.invalid', 'absolute column coords are ints: readInt takes the whole "0.5" (slice 41)');
  ok(k('/forceload add ~0.5 ~0.5') === 'ok', 'relative column coords are doubles'); run('/forceload remove all'); }
// slice 41: Brigadier StringReader.readInt consumes isAllowedNumber chars (digits, '-', '.') then Integer.parseInt: "3.5" / "1-2" / "3." are parsing.int.invalid with the whole token, not a separator error after "3"
{ const e = (l) => { const r = run(l); return r.ok ? 'ok' : r.error.key + ' ' + JSON.stringify(r.error.args); };
  for (const [l, want] of [['/give @s stone 3.5', 'parsing.int.invalid ["3.5"]'], ['/give @s stone 1-2', 'parsing.int.invalid ["1-2"]'], ['/give @s stone 3.', 'parsing.int.invalid ["3."]'],
    ['/experience add @s 1.5 points', 'parsing.int.invalid ["1.5"]'], ['/effect give @s speed 1.5', 'parsing.int.invalid ["1.5"]'], ['/forceload add 1.5 0', 'parsing.int.invalid ["1.5"]'], ['/forceload add 0 1.5', 'parsing.int.invalid ["1.5"]']])
    brk(e(l) === want, l + ' -> ' + e(l));
  ok(e('/give @s stone 2') === 'ok', 'plain ints still parse'); ok(e('/give @s stone 99999999999') === 'parsing.int.invalid ["99999999999"]', 'overflow still invalid'); ok(e('/give @s stone') === 'ok', 'no count'); }
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
