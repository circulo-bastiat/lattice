#!/usr/bin/env node
// #13575 slice 46 -- datapack list/enable/disable state, item count bound, xp query single-player, effect/gamemode parse errors, read against DatapackCommand/ItemCommand/ExperienceCommand in .decomp.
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
  ['/datapack disable vanilla', 'ok:Disabling data pack [vanilla (built-in)]:0'],
  ['/datapack disable vanilla', 'err:commands.datapack.disable.failed:vanilla'],
  ['/datapack list', 'ok:There are no data packs enabled|There are 1 data packs available: [vanilla (built-in)]:1'],
  ['/datapack list enabled', 'ok:There are no data packs enabled:0'],
  ['/datapack list available', 'ok:There are 1 data packs available: [vanilla (built-in)]:1'],
  ['/datapack enable vanilla', 'ok:Enabling data pack [vanilla (built-in)]:1'],
  ['/datapack enable vanilla', 'err:commands.datapack.enable.failed:vanilla'],
  ['/datapack enable vanilla after nope', 'err:commands.datapack.enable.failed:vanilla'],
  ['/datapack disable nope', 'err:commands.datapack.unknown:nope'],
  ['/datapack enable file/x', 'err:command.expected.separator:'],
  ['/datapack list', 'ok:There are 1 data packs enabled: [vanilla (built-in)]|There are no more data packs available:1'],
  ['/datapack enable', 'err:command.unknown.command:'],
  ['/item replace entity @s hotbar.0 with stone 65', 'err:argument.integer.big:64,65'],
  ['/item replace entity @s hotbar.0 with stone 0', 'err:argument.integer.low:1,0'],
  ['/item replace entity @s hotbar.0 with stone 64', 'ok:Replaced a slot on Player with [Stone]:1'],
  ['/xp query @a points', 'err:argument.player.toomany:'],
  ['/xp query @s', 'err:command.unknown.command:'],
  ['/xp add @e[type=cow] 5', 'err:argument.player.entities:'],
  ['/xp set @s 5 foo', 'err:command.unknown.argument:'],
  ['/effect give @s speed infinite', 'err:parsing.int.expected:'],
  ['/effect give @s speed 5 0 maybe', 'err:parsing.bool.invalid:maybe'],
  ['/effect give @e[type=cow] speed', 'err:argument.entity.notfound.entity:'],
  ['/effect give @s speed 10 1', 'ok:Applied effect Speed to Player:1'],
  ['/effect clear @a', 'ok:Removed every effect from Player:1'],
  ['/effect clear @a', 'err:commands.effect.clear.everything.failed:'],
  ['/gamemode survival Nobody', 'err:argument.entity.notfound.player:'],
  ['/gamemode @s', 'err:command.unknown.argument:'],
  ['/difficulty hard extra', 'err:command.unknown.argument:'],
  ['/give @s stone -1', 'err:argument.integer.low:1,-1'],
  ['/enchant @s sharpness 5 5', 'err:command.unknown.argument:'],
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
