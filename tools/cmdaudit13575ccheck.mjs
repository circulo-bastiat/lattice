#!/usr/bin/env node
// #13575 slice 45 -- gamemode/defaultgamemode/xp/give/effect/enchant/item/datapack/function/help lines read against decomp.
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

const sig = (r) => r.ok ? 'ok:' + r.lines.join('|') + ':' + r.result : 'err:' + r.error.key + ':' + (r.error.args || []).join(',');
const cases = [
  ['/gamemode creative', 'ok:Set own game mode to Creative Mode:1'],
  ['/gamemode creative', 'ok::0'],
  ['/gamemode foo', 'err:command.unknown.argument:'],
  ['/defaultgamemode survival', 'ok:The default game mode is now Survival Mode:0'],
  ['/defaultgamemode spectator', 'ok:The default game mode is now Spectator Mode:0'],
  ['/gamerule nope', 'err:command.unknown.argument:'],
  ['/xp add @s 5 levels', 'ok:Gave 5 experience levels to Player:1'],
  ['/xp set @s -1', 'err:argument.integer.low:0,-1'],
  ['/xp set @s 5 levels', 'ok:Set 5 experience levels on Player:1'],
  ['/xp query @s levels', 'ok:Player has 5 experience levels:5'],
  ['/give @s stone 0', 'err:argument.integer.low:1,0'],
  ['/give @s stone 99999', "ok:Can't give more than 6400 of [Stone]:0"],
  ['/give @s stone 3', 'ok:Gave 3 [Stone] to Player:1'],
  ['/clear @s stone', 'ok:Removed 3 items from player Player:3'],
  ['/help foo', 'err:commands.help.failed:'],
  ['/function a:b', 'err:arguments.function.unknown:a:b'],
  ['/datapack enable foo', 'err:commands.datapack.unknown:foo'],
  ['/item replace entity @s foo.bar with stone', 'err:slot.unknown:foo.bar'],
  ['/item modify entity @s weapon.mainhand a:b', 'err:item_modifier.unknown:a:b'],
  ['/effect give @s speed 0', 'err:argument.integer.low:1,0'],
  ['/effect give @s speed 10 300', 'err:argument.integer.big:255,300'],
  ['/effect give @s foo', 'err:effect.effectNotFound:minecraft:foo'],
  ['/effect give @s speed 10 1', 'ok:Applied effect Speed to Player:1'],
  ['/effect give @s speed 10 1', 'err:commands.effect.give.failed:'],
  ['/effect clear @s speed', 'ok:Removed effect Speed from Player:1'],
  ['/effect clear @s speed', 'err:commands.effect.clear.specific.failed:'],
  ['/effect clear @s', 'err:commands.effect.clear.everything.failed:'],
  ['/enchant @s sharpness 6', 'err:commands.enchant.failed.level:6,5'],
  ['/enchant @s sharpness', 'err:commands.enchant.failed.itemless:Player'],
];
let n = 0;
for (let ci = 0; ci < cases.length; ci++) {
  const [l, want] = cases[ci], other = cases.map((c) => c[1]).find((w, k) => k > ci && w !== want) || cases[0][1];
  const got = sig(run(l));
  if (got === want) pass++; else fails.push(l + ' => ' + got + ' (wanted ' + want + ')');
  if (got === want && got !== other) breaks++;
  n++;
}
if (breaks !== n) fails.push('anti-vacuity: ' + breaks + '/' + n);
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
