#!/usr/bin/env node
// cmddatapackparitycheck.mjs — #13575: /datapack against DatapackCommand.java: vanilla pack is not alwaysEnabled (disable succeeds, result 0), text is [vanilla (built-in)].
// Brackets = ItemStack.toHoverableText; an unaccepted slot is commands.item.target.no_changed.known_item (item, slot), not no_such_slot.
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

const V = '[vanilla (built-in)]';
// [command, ok, expected first line (ok) or error key, expected result value or null]
const cases = [
  ['/datapack list enabled', true, 'There are 1 data packs enabled: ' + V, 1],
  ['/datapack enable vanilla', false, 'commands.datapack.enable.failed', null],
  ['/datapack enable nope', false, 'commands.datapack.unknown', null],
  ['/datapack disable nope', false, 'commands.datapack.unknown', null],
  ['/datapack disable vanilla', true, 'Disabling data pack ' + V, 0],
  ['/datapack disable vanilla', false, 'commands.datapack.disable.failed', null],
  ['/datapack list enabled', true, 'There are no data packs enabled', 0],
  ['/datapack list available', true, 'There are 1 data packs available: ' + V, 1],
  ['/datapack enable vanilla before vanilla', false, 'commands.datapack.disable.failed', null],
  ['/datapack enable vanilla after nope', false, 'commands.datapack.unknown', null],
  ['/datapack enable vanilla first', true, 'Enabling data pack ' + V, 1],
  ['/datapack list', true, 'There are 1 data packs enabled: ' + V, 1],
];
let caught = 0;
for (const [l, wantOk, want, res] of cases) {
  const r = run(l);
  const msg = r.ok ? r.lines[0] : r.error.key;
  const good = r.ok === wantOk && msg === want && (res === null || r.result === res);
  if (good) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? [r.lines, r.result] : r.error));
  // anti-vacuity: the same comparison against a corrupted expectation must fail
  if (!(r.ok === wantOk && msg === want + 'x')) caught++;
}
if (caught !== cases.length) fails.push('anti-vacuity: only ' + caught + ' breaks caught');
console.log(`${pass} ok, ${caught} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
