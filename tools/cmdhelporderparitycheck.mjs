#!/usr/bin/env node
// cmdhelporderparitycheck.mjs — #13575: /help lists root commands in vanilla CommandManager registration order.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const okAv = (c, m) => { breaks++; if (c) { pass++; void 0; } else fails.push('anti-vacuity: ' + m); };

const EXTRA = ['02g_items.js', '02h_recipes.js', '07e_loot.js', '02j_sounds.js', '16_settings.js', '02f_tags.js', '07_world.js', '08_lighting.js', '07b_behaviour.js',
  '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js',
  '07c_blockentity.js', '09b_sky.js', '14j_combat.js', '07w_passive.js', '14c_raycast.js',
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07q_effects.js', '07zzo2_scoreboard.js', '07s_raid.js', '07y_equip.js', '15g_commands.js'];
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
M.Entities.init();
const W = M.World, EL = M.EntityList, Sp = M.Spawn, Diff = M.Diff, C = M.Commands;
W.init(1337); M.Gen.init(1337, M.Gen.defaults()); M.Light.init(); M.Behave.init(W); EL.init(); M.Ai.init();
Sp.init(); Sp.ready = false;
M.Player = { x: 300, y: 64, z: 0, yaw: 0, pitch: 0, mode: 0, health: 20, inventory: M.Inventory.create(), syncHotbar() {} };
C.build();
const run = (l, o) => C.run(l, M.Player, o || {});
// CommandManager.java:63-118 registration order, read from .decomp (aliases follow their command)
const VANILLA = ['advancement', 'attribute', 'execute', 'bossbar', 'clear', 'clone', 'data', 'datapack', 'debug', 'defaultgamemode', 'difficulty', 'effect', 'me', 'enchant', 'experience', 'xp', 'fill', 'forceload', 'function', 'gamemode', 'gamerule', 'give', 'help', 'item', 'kick', 'kill', 'list', 'locate', 'locatebiome', 'loot', 'msg', 'tell', 'w', 'particle', 'placefeature', 'playsound', 'reload', 'recipe', 'say', 'schedule', 'scoreboard', 'seed', 'setblock', 'spawnpoint', 'setworldspawn', 'spectate', 'spreadplayers', 'stopsound', 'summon', 'tag', 'team', 'teammsg', 'tm', 'teleport', 'tp', 'tellraw', 'time', 'title', 'trigger', 'weather', 'worldborder'];
const order = lines => lines.map(l => l.slice(1).split(/[ (<\[]/)[0]).filter(n => VANILLA.includes(n));
const check = (lines, want) => JSON.stringify(order(lines)) === JSON.stringify(want);
const r = run('/help');
ok(r.ok, '/help runs');
const lines = r.ok ? r.lines.map(x => String(x.text || x)) : [];
ok(check(lines, VANILLA), '/help order: ' + order(lines).join(' '));
ok(lines.length > 50, 'lists the commands');
// anti-vacuity: a swapped pair and a dropped entry must both fail
const swapped = VANILLA.slice(); [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
okAv(!check(lines, swapped), 'swapped order is rejected');
okAv(!check(lines, VANILLA.slice(1)), 'dropped entry is rejected');
okAv(!check(lines.slice().reverse(), VANILLA), 'reversed list is rejected');
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
