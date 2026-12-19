#!/usr/bin/env node
// cmdselectortypeparitycheck.mjs — #13575: @e[type=minecraft:zombie] must parse (vanilla reads an Identifier); it failed with argument.entity.options.unterminated.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const okAv = (c, m) => { breaks++; if (c) pass++; else fails.push('anti-vacuity: ' + m); };
const EXTRA = ['02g_items.js', '02h_recipes.js', '07e_loot.js', '02j_sounds.js', '16_settings.js', '02f_tags.js', '07_world.js', '08_lighting.js', '07b_behaviour.js',
  '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js',
  '07c_blockentity.js', '09b_sky.js', '14j_combat.js', '07w_passive.js', '14c_raycast.js',
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07q_effects.js', '07zzo2_scoreboard.js', '07s_raid.js', '07y_equip.js', '15g_commands.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
initRegistry(M);
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
{ const raw = readFileSync(join(MCLITE_ROOT, 'assets', 'lang.bin')); M.Text.init({ lang: raw.toString('base64'), langBytes: inflateRawSync(raw).length }); }
{ const meta = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'items.meta.json'), 'utf8')); M.Items.init({ items: readFileSync(join(MCLITE_ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes }); }
M.Entities.init();
const C = M.Commands;
M.World.init(1337); M.Gen.init(1337, M.Gen.defaults()); M.Light.init(); M.Behave.init(M.World); M.EntityList.init(); M.Ai.init();
M.Spawn.init(); M.Spawn.ready = false;
M.Player = { x: 300, y: 64, z: 0, yaw: 0, pitch: 0, mode: 0, health: 20, inventory: M.Inventory.create(), syncHotbar() {} };
C.build();
const run = l => C.run(l, M.Player, {});
const bad = r => r.error && /options\.unterminated/.test(r.error.key);
for (const t of ['zombie', 'minecraft:zombie', '!minecraft:zombie', '!zombie', 'minecraft:player']) {
  const r = run('/execute if entity @e[type=' + t + ']');
  ok(!bad(r), 'type=' + t + ' parses, got ' + (r.error && r.error.key));
}
ok(!bad(run('/execute as @e[type=minecraft:zombie,limit=1] run say hi')), 'type with a following option parses');
ok(run('/execute if entity @e[type=minecraft:player]').ok, 'type=minecraft:player matches the player');
okAv(bad(run('/execute if entity @e[type=minecraft:zombie')), 'a really unterminated list is still rejected');
okAv(!run('/execute if entity @e[type=minecraft:zombie]').ok === !run('/execute if entity @e[type=zombie]').ok, 'namespaced and bare agree');
okAv(!run('/execute if entity @e[type=minecraft:player]').error, 'player matches (would fail if the id were cut at the colon)');
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
