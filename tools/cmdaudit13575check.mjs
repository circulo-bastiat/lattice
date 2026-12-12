#!/usr/bin/env node
// #13575: CMD-PARITY-A slice 2 -- /clear takes an ItemPredicate (#tag, tag+NBT, unknown tag at run time); item/block id errors carry the full Identifier.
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
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
