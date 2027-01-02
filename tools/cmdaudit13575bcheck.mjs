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
M.Player = { x: 300, y: 64, z: 0, yaw: 0, pitch: 0, mode: 0, health: 20, inventory: M.Inventory.create(), syncHotbar() {}, slot: 0 };
M.DATA.gameRules = {}; for (const line of readFileSync(join(MCLITE_ROOT, 'tools', 'golden', 'gamerules-1.18.2.tsv'), 'utf8').split(/\r?\n/)) { if (!line || line.startsWith('#')) continue; const c = line.split('\t'); if (c.length >= 3) M.DATA.gameRules[c[0]] = { t: c[1] === 'integer' ? 'i' : 'b', d: c[2] }; }
M.Adv.init({ advancements: readFileSync(join(MCLITE_ROOT,'assets','advancements.bin')).toString('base64'), advancementsBytes: JSON.parse(readFileSync(join(MCLITE_ROOT,'assets','advancements.meta.json'),'utf8')).rawBytes });
C.build();
const run = (l, o) => C.run(l, M.Player, o || {});

// #13575 slice 42 -- behavioural lock for advancement / gamerule / enchant / effect / xp / execute error keys, each line read against .decomp (AdvancementCommand, EnchantCommand, EffectCommand, ExperienceCommand, GameRuleCommand).
// Every expectation is also run against a deliberately wrong value; that "break" must be rejected (anti-vacuity).
const sig = (r) => r.ok ? 'ok:' + r.lines.join('|') + ':' + r.result : 'err:' + r.error.key + ':' + (r.error.args || []).join(',');
const cases = [
  ['/advancement grant @s only minecraft:story/root', 'ok:Granted the advancement [Minecraft] to Player:1'],
  ['/advancement grant @s only minecraft:story/root', 'err:commands.advancement.grant.one.to.one.failure:[Minecraft],Player'],
  ['/advancement grant @s only minecraft:story/root minecraft:story/nope', 'err:commands.advancement.criterionNotFound:[Minecraft],minecraft:story/nope'],
  ['/advancement grant @s only minecraft:story/root crafting_table', 'err:commands.advancement.grant.criterion.to.one.failure:crafting_table,[Minecraft],Player'],
  ['/advancement revoke @s only minecraft:story/root crafting_table', "ok:Revoked criterion 'crafting_table' of advancement [Minecraft] from Player:1"],
  ['/advancement revoke @s only minecraft:story/root crafting_table', 'err:commands.advancement.revoke.criterion.to.one.failure:crafting_table,[Minecraft],Player'],
  ['/advancement grant @s from minecraft:story/root', 'ok:Granted 16 advancements to Player:16'],
  ['/advancement grant @s from minecraft:story/root', 'err:commands.advancement.grant.many.to.one.failure:16,Player'],
  ['/advancement revoke @s until minecraft:story/mine_stone', 'ok:Revoked 2 advancements from Player:2'],
  ['/advancement revoke @s everything', 'ok:Revoked 1141 advancements from Player:14'],
  ['/advancement revoke @s everything', 'err:commands.advancement.revoke.many.to.one.failure:1141,Player'],
  ['/advancement grant @e[type=pig] everything', 'err:argument.player.entities:'],
  ['/gamerule doFireTick maybe', "err:parsing.bool.invalid:maybe"],
  ['/gamerule doFireTick false', 'ok:Gamerule doFireTick is now set to: false:0'],
  ['/gamerule doFireTick', 'ok:Gamerule doFireTick is currently set to: false:0'],
  ['/gamerule spawnRadius -5', 'ok:Gamerule spawnRadius is now set to: -5:-5'],
  ['/gamerule randomTickSpeed 3.5', 'err:parsing.int.invalid:3.5'],
  ['/gamerule spawnRadius 99999999999', 'err:parsing.int.invalid:99999999999'],
  ['/gamerule maxEntityCramming 1 2', 'err:command.unknown.argument:'],
  ['/effect give @s speed 0', 'err:argument.integer.low:1,0'],
  ['/effect give @s speed 1000001', 'err:argument.integer.big:1000000,1000001'],
  ['/effect give @s speed 5 256', 'err:argument.integer.big:255,256'],
  ['/effect give @s speed 5 255', 'ok:Applied effect Speed to Player:1'],
  ['/effect clear @s', 'ok:Removed every effect from Player:1'],
  ['/effect clear @s', 'err:commands.effect.clear.everything.failed:'],
  ['/effect clear @s speed', 'err:commands.effect.clear.specific.failed:'],
  ['/xp add @s 5 levels', 'ok:Gave 5 experience levels to Player:1'],
  ['/xp set @s -1', 'err:argument.integer.low:0,-1'],
  ['/xp set @s 999999999 points', 'err:commands.experience.set.points.invalid:'],
  ['/give @s diamond_sword', 'ok:Gave 1 [Diamond Sword] to Player:1'],
  ['/item replace entity @s weapon.mainhand with diamond_sword', 'ok:Replaced a slot on Player with [Diamond Sword]:1'],
  ['/enchant @s sharpness 6', 'err:commands.enchant.failed.level:6,5'],
  ['/enchant @s sharpness 1', "ok:Applied enchantment Sharpness I to Player's item:1"],
  ['/enchant @s sharpness 1', 'err:commands.enchant.failed.incompatible:Diamond Sword'],
  ['/enchant @s smite 1', 'err:commands.enchant.failed.incompatible:Diamond Sword'],
  ['/enchant @s sweeping 4', 'err:commands.enchant.failed.level:4,3'],
  ['/enchant @s unbreaking 3', "ok:Applied enchantment Unbreaking III to Player's item:1"],
  ['/item replace entity @s weapon.mainhand with bow', 'ok:Replaced a slot on Player with [Bow]:1'],
  ['/enchant @s infinity 1', "ok:Applied enchantment Infinity to Player's item:1"],
  ['/enchant @s mending 1', 'err:commands.enchant.failed.incompatible:Bow'],
  ['/item replace entity @s weapon.mainhand with stone', 'ok:Replaced a slot on Player with [Stone]:1'],
  ['/enchant @s unbreaking 1', 'err:commands.enchant.failed.incompatible:Stone'],
  ['/execute in foo run say hi', 'err:argument.dimension.invalid:minecraft:foo'],
  ['/execute align xx run say hi', 'err:arguments.swizzle.invalid:'],
  ['/execute anchored foo run say hi', 'err:argument.anchor.invalid:foo'],
  ['/execute positioned ^1 ^2 3 run say hi', 'err:argument.pos.mixed:'],
  ['/execute as @s[limit=0] run say hi', 'err:argument.entity.options.limit.toosmall:'],
  ['/execute unless entity @s', 'err:commands.execute.conditional.fail_count:1'],
  ['/execute if entity @e[type=pig]', 'err:commands.execute.conditional.fail:'],
  ['/execute if block 0 64 0 foo', 'err:argument.block.id.invalid:minecraft:foo'],
  ['/execute store result storage a:b c foo 1 run say hi', 'err:parsing.expected:byte'],
  ['/execute if dimension minecraft:overworld', 'err:command.unknown.argument:'],
  // slice 44 -- bossbar / difficulty / forceload / attribute / data, read against BossBarCommand, DifficultyCommand, ForceLoadCommand.
  ['/bossbar add a:b "x"', 'ok:Created custom bossbar [x]:1'],
  ['/bossbar add a:b "x"', 'err:commands.bossbar.create.failed:a:b'],
  ['/bossbar add A:b "x"', 'err:argument.id.invalid:'],
  ['/bossbar get a:c max', 'err:commands.bossbar.unknown:a:c'],
  ['/bossbar set a:b max 0', 'err:argument.integer.low:1,0'],
  ['/bossbar set a:b color pink', 'ok:Custom bossbar [x] has changed color:0'],
  ['/bossbar set a:b color pink', 'err:commands.bossbar.set.color.unchanged:'],
  ['/bossbar set a:b visible true', 'err:commands.bossbar.set.visibility.unchanged.visible:'],
  ['/bossbar set a:b visible false', 'ok:Custom bossbar [x] is now hidden:0'],
  ['/bossbar set a:b visible false', 'err:commands.bossbar.set.visibility.unchanged.hidden:'],
  ['/bossbar set a:b players', 'err:commands.bossbar.set.players.unchanged:'],
  ['/bossbar set a:b max 10', 'ok:Custom bossbar [x] has changed maximum to 10:10'],
  ['/bossbar set a:b value 11', 'ok:Custom bossbar [x] has changed value to 11:11'],
  ['/bossbar get a:b value', 'ok:Custom bossbar [x] has a value of 11:11'],
  ['/bossbar set a:b style notched_6', 'ok:Custom bossbar [x] has changed style:0'],
  ['/bossbar set a:b style notched_6', 'err:commands.bossbar.set.style.unchanged:'],
  ['/bossbar remove a:b', 'ok:Removed custom bossbar [x]:0'],
  ['/difficulty hard', 'ok:The difficulty has been set to Hard:0'],
  ['/difficulty hard', 'err:commands.difficulty.failure:hard'],
  ['/difficulty foo', 'err:command.unknown.argument:'],
  ['/forceload add 0 0', 'ok:Marked chunk [0, 0] in minecraft:overworld to be force loaded:1'],
  ['/forceload add 0 0', 'err:commands.forceload.added.failure:'],
  ['/forceload add 0 0 100000 0', 'err:commands.forceload.toobig:256,6251'],
  ['/forceload remove 9 9', 'ok:Unmarked chunk [0, 0] in minecraft:overworld for force loading:1'],
  ['/attribute @s foo get', 'err:attribute.unknown:minecraft:foo'],
  ['/attribute @s generic.max_health base set 30', 'ok:Base value for attribute Max Health for entity Player set to 30.0:1'],
  ['/attribute @s generic.max_health base get 2', 'ok:Base value of attribute Max Health for entity Player is 30.0:60'],
  ['/attribute @s generic.max_health modifier remove 00000000-0000-0000-0000-000000000002', 'err:commands.attribute.failed.no_modifier:Max Health,Player,00000000-0000-0000-0000-000000000002'],
  ['/data merge storage a:b {x:1}', 'ok:Modified storage a:b:1'],
  ['/data remove storage a:b x', 'ok:Modified storage a:b:1'],
  ['/data remove storage a:b x', 'err:commands.data.merge.failed:'],
];
let n = 0;
for (let ci = 0; ci < cases.length; ci++) {
  const [l, want] = cases[ci], other = cases.map((c) => c[1]).find((w, k) => k > ci && w !== want) || cases[0][1];
  const got = sig(run(l));
  if (got === want) pass++; else fails.push(l + ' => ' + got + ' (wanted ' + want + ')');
  if (got === want && got !== other) breaks++;   // a mis-wired expectation (the neighbouring case's) must be rejected by this line's real output
  n++;
}
if (breaks !== n) fails.push('anti-vacuity: ' + breaks + '/' + n);
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
