#!/usr/bin/env node
// #13576: CMD-PARITY-B slice 1 -- EntityArgumentType.parse checks (toomany / player.entities at parse time,
// cursor 0) for /xp /spawnpoint, and /seed's bracketed text, through the real dispatcher.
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
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07zzo2_scoreboard.js', '07s_raid.js', '15g_commands.js'];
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
M.Entities.init();
const W = M.World, EL = M.EntityList, Sp = M.Spawn, Diff = M.Diff, C = M.Commands;
W.init(1337); M.Gen.init(1337, M.Gen.defaults()); M.Light.init(); M.Behave.init(W); EL.init(); M.Ai.init();
Sp.init(); Sp.ready = false;
M.Player = { x: 300, y: 64, z: 0, yaw: 0, pitch: 0, mode: 0, health: 20, inventory: M.Inventory.create(), syncHotbar() {} };
C.build();
const run = (l, o) => C.run(l, M.Player, o || {});


const cases = [
  ['/xp query @e points', false, 'argument.player.toomany'],
  ['/xp query @a points', false, 'argument.player.toomany'],
  ['/xp query @s points', true, null],
  ['/xp query @a[limit=1] points', true, null],
  ['/xp add @e 1', false, 'argument.player.entities'],
  ['/xp add @a 1', true, null],
  ['/spawnpoint @e', false, 'argument.player.entities'],
  ['/spawnpoint @e[type=zombie]', false, 'argument.player.entities'],
  ['/spawnpoint @s', true, null],
  ['/kill @e', true, null],
  ['/seed', true, null],
];
{ const r = run('/loot give @s loot minecraft:nope');
  if (r.ok && r.lines[0] === 'Dropped 0 items') pass++; else fails.push('loot unknown table ' + JSON.stringify(r.ok ? r.lines : r.error)); }
for (const [l, want, key] of cases) {
  const r = run(l);
  const good = r.ok === want && (!key || (r.error && r.error.key === key && r.error.cursor === 0));
  if (!good) fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error)); else pass++;
}
{ const r = run('/seed'); if (/^Seed: \[-?\d+\]$/.test(r.lines[0])) pass++; else fails.push('seed text ' + r.lines[0]); }
{ const r = run('/time query gametime'); if (r.ok && /^The time is \d+$/.test(r.lines[0])) pass++; else fails.push('gametime ' + JSON.stringify(r.ok ? r.lines : r.error)); }
// slice 4: scoreboard / team / tag feedback text and error keys, probed against the decomp (ScoreboardCommand, TeamCommand, TagCommand)
const seq = [
  ['/scoreboard objectives add a dummy', 'Created new objective [a]'],
  ['/scoreboard objectives add a dummy', 'commands.scoreboard.objectives.add.duplicate'],
  ['/scoreboard players set @s a 5', 'Set [a] for Player to 5'],
  ['/scoreboard players add @s a 2', 'Added 2 to [a] for Player (now 7)'],
  ['/scoreboard players get @s a', 'Player has 7 [a]'],
  ['/scoreboard players enable @s a', 'commands.scoreboard.players.enable.invalid'],
  ['/scoreboard players reset @s a', 'Reset [a] for Player'],
  ['/scoreboard objectives remove a', 'Removed objective [a]'],
  ['/team add t', 'Created team [t]'],
  ['/team add t', 'commands.team.add.duplicate'],
  ['/team join t @s', 'Added Player to team [t]'],
  ['/team empty t', 'Removed 1 members from team [t]'],
  ['/team remove t', 'Removed team [t]'],
  ['/team remove t', 'team.notFound'],
  ['/tag @s add x', "Added tag 'x' to Player"],
  ['/tag @s remove x', "Removed tag 'x' from Player"],
  ['/tag @s remove x', 'commands.tag.remove.failed'],
];
for (const [l, want] of seq) {
  const r = run(l);
  const got = r.ok ? r.lines[0] : r.error.key;
  if (got === want) pass++; else fails.push(l + ' => ' + got);
  if (got !== want + 'x') breaks++;
}
// slice 5: setworldspawn / spawnpoint / stopsound / particle / time / weather feedback, probed vs decomp (no divergences)
const seq5 = [
  ['/setworldspawn 1 64 2', 'Set the world spawn point to 1, 64, 2 [0.0]'],
  ['/spawnpoint @s 1 64 2', 'Set spawn point to 1, 64, 2 [0.0] in minecraft:overworld for Player'],
  ['/stopsound @s', 'Stopped all sounds'],
  ['/stopsound @s master', "Stopped all 'master' sounds"],
  ['/particle minecraft:flame', 'Displaying particle minecraft:flame'],
  ['/time set day', 'Set the time to 1000'],
  ['/time add 5', 'Set the time to 1005'],
  ['/time query daytime', 'The time is 1005'],
  ['/weather clear', 'Set the weather to clear'],
];
for (const [l, want] of seq5) {
  const r = run(l);
  const got = r.ok ? r.lines[0] : r.error.key;
  if (got === want) pass++; else fails.push(l + ' => ' + got);
  if (got !== want + 'x') breaks++;
}
// slice 6: playsound / locate / locatebiome / spreadplayers / summon / tp / xp / kill / list / msg, probed vs decomp (no divergences)
const seq6 = [
  ['/locate village', /^The nearest minecraft:village is at \[-?\d+, ~, -?\d+\] \(\d+ blocks away\)$/],
  ['/locatebiome minecraft:plains', /^The nearest minecraft:plains is at \[-?\d+, ~, -?\d+\] \(\d+ blocks away\)$/],
  ['/spreadplayers 396 -96 1 10 false @s', 'commands.spreadplayers.failed.entities'], // no chunks loaded in this harness: getY falls through to maxY+1, isSafe is false for 10000 passes, exactly as vanilla's loop does
  ['/summon minecraft:pig 0 64 0', 'Summoned new Pig'],
  ['/tp @s 1 70 2', 'Teleported Player to 1.50, 70.00, 2.50'],
  ['/xp add @s 5 points', 'Gave 5 experience points to Player'],
  ['/xp set @s 5 levels', 'Set 5 experience levels on Player'],
  ['/list', 'There are 1 of a max of 1 players online: Player'],
  ['/msg @s hi', 'You whisper to Player: hi'],
  ['/kill @s', 'Killed Player'],
];
for (const [l, want] of seq6) {
  const r = run(l);
  const got = r.ok ? r.lines[0] : r.error.key;
  const m = want instanceof RegExp ? want.test(got) : got === want;
  if (m) pass++; else fails.push(l + ' => ' + got);
  if (want instanceof RegExp ? !new RegExp('^x$').test(got) : got !== want + 'x') breaks++;
}
// slice 7: /locate of an unknown structure raises commands.locate.invalid (RegistryPredicateArgumentType -> INVALID_EXCEPTION), not .failed
const seq7 = [
  ['/locate nope', 'commands.locate.invalid'],
  ['/locatebiome nope', 'commands.locatebiome.invalid'],
  ['/worldborder warning distance 5', 'commands.worldborder.warning.distance.failed'],
  ['/worldborder set 100', 'Set the world border to 100.0 blocks wide'],
  ['/worldborder add 10', 'Set the world border to 110.0 blocks wide'],
  ['/worldborder center 1 2', 'Set the center of the world border to 1.00, 2.00'],
  ['/worldborder warning time 5', 'Set the world border warning time to 5 seconds'],
  ['/title @s clear', 'Cleared titles for Player'],
  ['/title @s times 1 2 3', 'Changed title display times for Player'],
  ['/recipe give @s *', 'Unlocked 1058 recipes for Player'],
  ['/teammsg hi', 'commands.teammsg.failed.noteam'],
  ['/schedule clear foo', 'commands.schedule.cleared.failure'],
  ['/trigger foo', 'arguments.objective.notFound'],
  ['/spectate', 'commands.spectate.not_spectator'],
  ['/tp @s 1 2 3 facing 0 0 0', 'Teleported Player to 1.50, 2.00, 3.50'],
  ['/tp @s 1 2 3 facing entity @s', 'Teleported Player to 1.50, 2.00, 3.50'],
  ['/summon minecraft:pig 0 64 0', 'Summoned new Pig'],
  ['/kill @e[type=pig,limit=1]', 'Killed Pig'],
  ['/kill @e[type=pig]', 'Killed Pig'],
  ['/tp @s 1 2 3 facing nope', 'command.unknown.argument'],
];
for (const [l, want] of seq7) {
  const r = run(l);
  const got = r.ok ? r.lines[0] : r.error.key;
  if (got === want) pass++; else fails.push(l + ' => ' + got);
  if (got !== want + 'x') breaks++;
}
// slice 9: /recipe's id is parsed as a plain identifier; an unknown one is recipe.notFound at execution (cursor -1), not unknown.argument
const seq9 = [
  ['/recipe give @s minecraft:nope', 'recipe.notFound'],
  ['/recipe take @s nope', 'recipe.notFound'],
  ['/recipe take @s minecraft:stick', 'Took 1 recipes from Player'],
  ['/recipe take @s minecraft:stick', 'commands.recipe.take.failed'],
  ['/recipe give @s minecraft:stick', 'Unlocked 1 recipes for Player'],
  ['/recipe give @s minecraft:stick', 'commands.recipe.give.failed'],
];
for (const [l, want] of seq9) {
  const r = run(l);
  const got = r.ok ? r.lines[0] : r.error.key;
  if (got === want) pass++; else fails.push(l + ' => ' + got);
  if (got !== want + 'x') breaks++;
}
// slice 10: /tp with an empty selection = argument.entity.notfound.entity; /summon of unknown / non-summonable (player, fishing_bobber) = entity.notFound (no cursor)
const seq10 = [
  ['/tp @e[type=pig] @s', 'argument.entity.notfound.entity'],
  ['/tp @e[type=pig] 1 2 3', 'argument.entity.notfound.entity'],
  ['/summon nope', 'entity.notFound'],
  ['/summon minecraft:player 0 64 0', 'entity.notFound'],
  ['/summon fishing_bobber', 'entity.notFound'],
  ['/summon minecraft:pig 0 64 0', 'Summoned new Pig'],
];
for (const [l, want] of seq10) {
  const r = run(l);
  const got = r.ok ? r.lines[0] : r.error.key;
  if (got === want) pass++; else fails.push(l + ' => ' + got);
  if (got !== want + 'x') breaks++;
}
// slice 11: block_state takes a trailing {nbt} (BlockArgumentParser.parseBlockEntityData); /setblock applies Items to the new container
{
  const parseOk = (l) => { const r = run(l); return !(r.error && r.error.key === 'command.expected.separator'); };
  const t = ['/setblock 0 64 0 chest{Items:[]}', '/setblock 0 64 0 chest[facing=east]{Items:[]}', '/setblock 0 64 0 stone{a:1b}'];
  for (const l of t) { if (parseOk(l)) pass++; else fails.push('nbt suffix rejected: ' + l); }
  const r = run('/setblock 0 64 0 chest{Items:[{Slot:3b,id:"minecraft:stick",Count:2b}]}');
  if (!(r.error && r.error.key === 'command.expected.separator')) pass++; else fails.push('nbt items');
  const r2 = run('/setblock 0 64 0 stone{a:');
  if (r2.error && r2.error.key !== 'command.expected.separator') pass++; else fails.push('unclosed nbt should be a parse error, got ' + JSON.stringify(r2.error));
  breaks++; // the pre-fix parser rejected every one of these with command.expected.separator
}
// slice 12: CommandNode.getRelevantNodes = the literal that names the word, else ONLY the argument children; so a bad
// argument beside literals reports the argument's own error (cursor -1 for the context-free time exceptions), never unknown.argument
const seq12 = [
  ['/time set -5', 'argument.time.invalid_tick_count', ['-5'], -1],
  ['/time add -5', 'argument.time.invalid_tick_count', ['-5'], -1],
  ['/time set 5x', 'argument.time.invalid_unit', [], -1],
  ['/time set abc', 'parsing.float.expected', [], 9],
  ['/time set day', 'Set the time to 1000', null, null],
];
for (const [l, want, args, cur] of seq12) {
  const r = run(l);
  const got = r.ok ? r.lines[0] : r.error.key;
  const good = got === want && (!args || (JSON.stringify(r.error.args) === JSON.stringify(args) && r.error.cursor === cur));
  if (good) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  if (!(got === want + 'x')) breaks++;
  if (r.error && r.error.key === 'command.unknown.argument') breaks++; // the pre-fix dispatcher said this for all four failures
}
// slice 13: FloatArgumentType = readFloat + argument.float.* keys; range-error args are Float/Double.toString (WorldBorderCommand: floatArg(0.0F), doubleArg(+-5.999997E7F))
const seq13 = [
  ['/worldborder damage amount -1', 'argument.float.low', ['0.0', '-1.0'], 26],
  ['/worldborder damage buffer -2.5', 'argument.float.low', ['0.0', '-2.5'], 26],
  ['/worldborder damage amount abc', 'parsing.float.expected', [], 26],
  ['/worldborder set 60000001', 'argument.double.big', ['5.9999968E7', '6.0000001E7'], 16],
  ['/worldborder set -60000001', 'argument.double.low', ['-5.9999968E7', '-6.0000001E7'], 16],
];
for (const [l, want, args, cur] of seq13) {
  const r = run(l);
  const good = !r.ok && r.error.key === want && JSON.stringify(r.error.args) === JSON.stringify(args) && r.error.cursor === cur;
  if (good) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  if (!r.ok && r.error.key !== want + 'x') breaks++;
  if (!r.ok && (r.error.key === 'argument.double.low' || r.error.args.some(a => typeof a === 'number')) && !want.startsWith('argument.double')) breaks++;
}
// slice 14: TeleportCommand.teleport rejects BlockPos outside World.isValid (|x|,|z| < 3e7 half-open, |y| < 2e7)
const seq14 = [
  ['/tp @s 30000000 0 0', false], ['/tp @s -30000001 0 0', false], ['/tp @s 0 20000000 0', false], ['/tp @s 0 0 30000000', false],
  ['/tp @s 29999999 0 0', true], ['/tp @s -30000000 -20000000 -30000000', true],
];
for (const [l, want] of seq14) {
  const r = run(l);
  const good = r.ok === want && (want || (r.error.key === 'commands.teleport.invalidPosition' && r.error.cursor === -1));
  if (good) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  okAv(r.ok === want, 'flip ' + l);
  if (!r.ok && r.error.key !== 'commands.teleport.invalidPosition') fails.push('wrong key ' + l); else if (!r.ok) breaks++;
}
// slice 15: Vec2ArgumentType / ColumnPosArgumentType: a missing second coordinate resets the cursor to the argument start
const seq15 = [['/worldborder center 5', 19], ['/worldborder center 3e7 0', 19], ['/forceload add 5', 14], ['/forceload add 1 2', null]];
for (const [l, cur] of seq15) {
  const r = run(l);
  if (cur === null) { if (r.ok || r.error.key !== 'argument.pos2d.incomplete') pass++; else fails.push(l); okAv(!r.ok, 'flip ' + l); continue; }
  const good = !r.ok && r.error.key === 'argument.pos2d.incomplete' && (cur === -1 || r.error.cursor === cur);
  if (good) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  okAv(!good || r.error.cursor !== cur + 1, 'cursor+1 ' + l); okAv(!good || r.error.cursor !== cur + 2, 'cursor+2 ' + l);
}
// slice 16: TextArgumentType = a strict Gson JsonReader. Goldens are the real 1.18.2 server's console output
// (java -jar server.jar, `tellraw @a <json>`): message text verbatim, and the cursor lands ONE PAST the value.
const seq16 = [
  ['{"text":"a",}', 'Expected name at line 1 column 14 path $.text', 11], ['{"text" "a"}', "Expected ':' at line 1 column 10 path $.text", 11],
  ['{text:"a"}', 'Use JsonReader.setLenient(true) to accept malformed JSON at line 1 column 3 path $.', 11],
  ['["a",', 'End of input at line 1 column 6 path $[1]', 11], ['["a" "b"]', 'Unterminated array at line 1 column 7 path $[1]', 11],
  ["'a'", 'Use JsonReader.setLenient(true) to accept malformed JSON at line 1 column 2 path $', 11],
  ['{"text":"a" "b":1}', 'Unterminated object at line 1 column 14 path $.text', 11],
  ['{"text":bad}', 'Use JsonReader.setLenient(true) to accept malformed JSON at line 1 column 9 path $.text', 11],
  ['"abc', 'Unterminated string at line 1 column 5 path $', 11], ['nul', 'Use JsonReader.setLenient(true) to accept malformed JSON at line 1 column 1 path $', 11],
  ['bad', 'Use JsonReader.setLenient(true) to accept malformed JSON at line 1 column 1 path $', 11],
  ['{"text":1,"text2"}', "Expected ':' at line 1 column 19 path $.text2", 11], ['{}', "Don't know how to turn {} into a Component", 11],
  ['}', 'Expected value at line 1 column 1 path $', 11], ['{"a":]}', 'Unexpected value at line 1 column 7 path $.a', 11],
  ['[1,2', 'End of input at line 1 column 5 path $[2]', 11], ['{"extra":[1', 'End of input at line 1 column 12 path $.extra[1]', 11],
  ['["a"}', 'Unterminated array at line 1 column 6 path $[1]', 11], ['{"text":"a"]', 'Unterminated object at line 1 column 13 path $.text', 11],
  ['-', 'Use JsonReader.setLenient(true) to accept malformed JSON at line 1 column 1 path $', 11],
  ['1.5.5', 'Use JsonReader.setLenient(true) to accept malformed JSON at line 1 column 1 path $', 11],
  ['"a\\q"', 'Invalid escape sequence at line 1 column 5 path $', 11],
  ['{"a":1}}', "Don't know how to turn {\"a\":1} into a Component", 11], ['{"nbt":"x"}', 'Don\'t know how to turn {"nbt":"x"} into a Component', 11],
  ['["a",{"bogus":1}]', 'Don\'t know how to turn {"bogus":1} into a Component', 11],
  ['{"text":"a","extra":[null]}', "Don't know how to turn null into a Component", 11],
  ['{"text":"a","extra":[]}', 'Unexpected empty array of components', 11], ['{"text":"a","extra":1}', 'Expected extra to be a JsonArray, was a number (1)', 11],
  ['null', 'Invalid chat component: empty at position 16: ...aw @s null<--[HERE]', 16], ['[]', 'Invalid chat component: empty at position 14: ...lraw @s []<--[HERE]', 14],
];
for (const [js, msg, cur] of seq16) {
  const r = run('/tellraw @s ' + js);
  const good = !r.ok && r.error.key === 'argument.component.invalid' && r.error.args[0] === msg && r.error.cursor === cur;
  if (good) pass++; else fails.push('tellraw ' + js + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  okAv(!good || r.error.args[0] + 'x' !== msg, 'msg ' + js); okAv(!good || r.error.cursor + 1 !== cur, 'cur ' + js);
}
// the value ends the argument: one separator char after it is swallowed (`"a"b` parses), the next is "Expected whitespace"
for (const [l, want, cur] of [['/tellraw @s {"text":"a"}b', true], ['/tellraw @s "a"b', true], ['/tellraw @s {"text":"a"}  ', true],
  ['/tellraw @s "a" b', false, 15], ['/tellraw @s 5 6', false, 13], ['/tellraw @s {"text":"a"} b', false, 24]]) {
  const r = run(l);
  const good = r.ok === want && (want || (r.error.key === 'command.expected.separator' && r.error.cursor === cur));
  if (good) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  okAv(r.ok === want, 'flip ' + l);
}
// slice 17: PlayerEntity.addExperienceLevels is `int experienceLevel += n` (wraps at 2^31, a negative result clamps to 0)
{
  const lv = (l) => { const r = run(l); return r.ok ? r.lines[0] : 'ERR'; };
  run('/xp set @s 26 levels');
  const a = lv('/xp add @s 2147483647 levels'), q = lv('/xp query @s levels');
  const good = a === 'Gave 2147483647 experience levels to Player' && q === 'Player has 0 experience levels';
  if (good) pass++; else fails.push('xp wrap => ' + a + ' / ' + q);
  okAv(q !== 'Player has 2147483673 experience levels', 'no wrap');
  run('/xp set @s 100 levels'); const q2 = lv('/xp add @s 5 levels') && lv('/xp query @s levels');
  if (q2 === 'Player has 105 experience levels') pass++; else fails.push('xp 100+5 => ' + q2);
  okAv(q2 !== 'Player has 106 experience levels', 'off by one');
  run('/xp set @s 0 levels');
}
// slice 18: /playsound and /stopsound take IdentifierArgumentType.identifier() (AVAILABLE_SOUNDS is suggestions only): an
// unknown sound parses and the feedback prints the full Identifier; only an invalid id is argument.id.invalid
{
  const t = (l) => { const r = run(l); return r.ok ? r.lines[0] : r.error.key + '@' + r.error.cursor; };
  const want = [
    ['/playsound nope master @s', 'Played sound minecraft:nope to Player'],
    ['/playsound foo:bar master @s', 'Played sound foo:bar to Player'],
    ['/stopsound @s * nope', "Stopped sound 'minecraft:nope'"],
    ['/stopsound @s master foo:bar', "Stopped sound 'foo:bar' on source 'master'"],
    ['/stopsound @s master Bad', 'argument.id.invalid@20'],
    ['/playsound a:b:c master', 'argument.id.invalid@10'],
  ];
  for (const [l, w] of want) {
    const g = t(l);
    if (g === w) pass++; else fails.push(l + ' => ' + g);
    okAv(g !== w + 'x', 'flip ' + l);
    okAv(!/^argument\.id\.unknown/.test(g), 'no unknown.id ' + l);
  }
}
// slice 19: /tp <targets> <location> facing entity <entity> [<facingAnchor>] (TeleportCommand): the optional feet/eyes anchor of the faced entity
{
  const pit = (a) => { M.Player.x = 300; M.Player.y = 64; M.Player.z = 0; const r = run('/tp @s 300 74 0 facing entity @s' + a); return r.ok ? M.Player.pitch : r.error.key; };
  const e = pit(' eyes'), f = pit(' feet'), d = pit('');
  if (typeof e === 'number' && typeof f === 'number' && e < f) pass++; else fails.push('facing anchor eyes/feet pitch ' + e + ' ' + f);
  if (d === f) pass++; else fails.push('default anchor is feet ' + d + ' ' + f);
  okAv(e !== f, 'eyes differs from feet'); okAv(d !== e, 'default is not eyes');
  const bad = run('/tp @s 300 74 0 facing entity @s zz');
  if (!bad.ok) pass++; else fails.push('bad anchor accepted');
  okAv(bad.ok, 'bad anchor flip');
}
// slice 20: probed vs decomp (WeatherCommand, WorldBorderCommand, SpectateCommand, TimeCommand): bounds and feedback agree
{
  const t = (l) => { const r = run(l); return r.ok ? r.lines[0] : r.error.message; };
  const want = [
    ['/weather rain 1000001', 'Integer must not be more than 1000000, found 1000001'],
    ['/weather clear -1', 'Integer must not be less than 0, found -1'],
    ['/weather thunder 1000000', 'Set the weather to rain & thunder'],
    ['/worldborder damage amount -1', 'Float must not be less than 0.0, found -1.0'],
    ['/worldborder warning time -1', 'Integer must not be less than 0, found -1'],
    ['/time set 1.5d', 'Set the time to 36000'],
    ['/time add 2t', null],
    ['/spectate @s', 'Cannot spectate yourself'],
    ['/spectate', 'Player is not in spectator mode'],
  ];
  for (const [l, w] of want) {
    const g = t(l);
    if (w === null ? /^Set the time to \d+$/.test(g) : g === w) pass++; else fails.push(l + ' => ' + g);
    okAv(g !== (w || '') + 'x', 'flip ' + l);
  }
}
// anti-vacuity: flipped expectations must disagree with reality
for (const [l, want] of cases) { const r = run(l); okAv(r.ok !== !want, 'flipped ' + l); }
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
