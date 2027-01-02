#!/usr/bin/env node
// #13575 slice 47 -- bossbar add/get/set state and unchanged errors, forceload add/query/remove, execute/function/dimension/anchor errors, read against BossbarCommands/ForceLoadCommand/ExecuteCommand in .decomp.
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
  ['/bossbar add foo \"Foo\"', 'ok:Created custom bossbar [Foo]:1'],
  ['/bossbar add foo \"Foo\"', 'err:commands.bossbar.create.failed:minecraft:foo'],
  ['/bossbar get foo value', 'ok:Custom bossbar [Foo] has a value of 0:0'],
  ['/bossbar get foo max', 'ok:Custom bossbar [Foo] has a maximum of 100:100'],
  ['/bossbar get foo visible', 'ok:Custom bossbar [Foo] is currently shown:1'],
  ['/bossbar get foo players', 'ok:Custom bossbar [Foo] has no players currently online:0'],
  ['/bossbar set foo max 50', 'ok:Custom bossbar [Foo] has changed maximum to 50:50'],
  ['/bossbar set foo value 60', 'ok:Custom bossbar [Foo] has changed value to 60:60'],
  ['/bossbar set foo value 10', 'ok:Custom bossbar [Foo] has changed value to 10:10'],
  ['/bossbar set foo value 10', 'err:commands.bossbar.set.value.unchanged:'],
  ['/bossbar set foo color red', 'ok:Custom bossbar [Foo] has changed color:0'],
  ['/bossbar set foo color red', 'err:commands.bossbar.set.color.unchanged:'],
  ['/bossbar set foo style notched_10', 'ok:Custom bossbar [Foo] has changed style:0'],
  ['/bossbar set foo style notched_10', 'err:commands.bossbar.set.style.unchanged:'],
  ['/bossbar set foo visible false', 'ok:Custom bossbar [Foo] is now hidden:0'],
  ['/bossbar set foo visible false', 'err:commands.bossbar.set.visibility.unchanged.hidden:'],
  ['/bossbar set foo name \"Bar\"', 'ok:Custom bossbar [Bar] has been renamed:0'],
  ['/bossbar set foo players @s', 'ok:Custom bossbar [Bar] now has 1 players: Player:1'],
  ['/bossbar set foo players @s', 'err:commands.bossbar.set.players.unchanged:'],
  ['/bossbar get foo players', 'ok:Custom bossbar [Bar] has 1 players currently online: Player:1'],
  ['/bossbar set foo players', 'ok:Custom bossbar [Bar] no longer has any players:0'],
  ['/bossbar set foo players', 'err:commands.bossbar.set.players.unchanged:'],
  ['/bossbar list', 'ok:There are 1 custom bossbars active: [Bar]:1'],
  ['/bossbar remove foo', 'ok:Removed custom bossbar [Bar]:0'],
  ['/bossbar list', 'ok:There are no custom bossbars active:0'],
  ['/bossbar remove foo', 'err:commands.bossbar.unknown:minecraft:foo'],
  ['/bossbar set foo max 0', 'err:argument.integer.low:1,0'],
  ['/bossbar add Bad! x', 'err:argument.id.invalid:'],
  ['/forceload add 0 0', 'ok:Marked chunk [0, 0] in minecraft:overworld to be force loaded:1'],
  ['/forceload add 0 0', 'err:commands.forceload.added.failure:'],
  ['/forceload query 5 5', 'ok:Chunk at [0, 0] in minecraft:overworld is marked for force loading:1'],
  ['/forceload remove 0 0', 'ok:Unmarked chunk [0, 0] in minecraft:overworld for force loading:1'],
  ['/forceload remove 0 0', 'err:commands.forceload.removed.failure:'],
  ['/forceload add 0 0 16 16', 'ok:Marked 4 chunks in minecraft:overworld from [0, 0] to [1, 1] to be force loaded:4'],
  ['/forceload query', 'ok:4 force loaded chunks were found in minecraft:overworld at: [0, 0], [1, 0], [0, 1], [1, 1]:4'],
  ['/forceload remove all', 'ok:Unmarked all force loaded chunks in minecraft:overworld:0'],
  ['/forceload add 0 0 1000 1000', 'err:commands.forceload.toobig:256,3969'],
  ['/function foo:bar', 'err:arguments.function.unknown:foo:bar'],
  ['/function #foo:bar', 'err:arguments.function.tag.unknown:foo:bar'],
  ['/execute unless entity @s', 'err:commands.execute.conditional.fail_count:1'],
  ['/execute run', 'err:command.unknown.command:'],
  ['/execute in nope run say a', 'err:argument.dimension.invalid:minecraft:nope'],
  ['/execute anchored hand run say a', 'err:argument.anchor.invalid:hand'],
  ['/help foo', 'err:commands.help.failed:'],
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
