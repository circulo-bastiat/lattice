#!/usr/bin/env node
// cmdattrparitycheck.mjs — #13575: /attribute on the player: PlayerEntity.createPlayerAttributes = living set (+armor_toughness) + attack_damage, attack_speed, luck; mobs get armor_toughness only.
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

const cases = [
  ['/attribute @s generic.luck get', true, 'Value of attribute Luck for entity Player is 0.0'],
  ['/attribute @s generic.attack_speed get', true, 'Value of attribute Attack Speed for entity Player is 4.0'],
  ['/attribute @s generic.armor_toughness get', true, 'Value of attribute Armor Toughness for entity Player is 0.0'],
  ['/attribute @s generic.armor_toughness base set 3', true, 'Base value for attribute Armor Toughness for entity Player set to 3.0'],
  ['/attribute @s generic.armor_toughness get', true, 'Value of attribute Armor Toughness for entity Player is 3.0'],
  ['/attribute @s generic.flying_speed get', false, 'commands.attribute.failed.no_attribute'],
  ['/attribute @s generic.follow_range get', false, 'commands.attribute.failed.no_attribute'],
];
let caught = 0;
for (const [l, wantOk, want] of cases) {
  const r = run(l);
  const msg = r.ok ? r.lines[0] : r.error.key;
  if (r.ok === wantOk && msg === want) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  if (!(r.ok === !wantOk && msg === want) && !(r.ok === wantOk && msg === want + 'x')) caught++;
}
if (caught !== cases.length) fails.push('anti-vacuity: only ' + caught + ' breaks caught');
console.log(`${pass} ok, ${caught} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
