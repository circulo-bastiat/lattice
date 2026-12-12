#!/usr/bin/env node
// cmditemparitycheck.mjs — #13575: /item replace (entity|block) with|from, against ItemCommand.java: feedback keys/args + resulting state.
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
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07zzo2_scoreboard.js', '07s_raid.js', '07y_equip.js', '15g_commands.js'];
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



const P = M.Player, Inv = M.Inventory, SR = M.States;
const st = (n, c) => Inv.stack(n, c, 0, null);
P.inventory.selected = 0;
M.BlockEntities.init(); W.setBlock(5, 64, 5, SR.stateOf("chest")); if (!M.BlockEntities.get(5, 64, 5)) M.BlockEntities.create(5, 64, 5, "chest");
const chestItems = () => { const be = M.BlockEntities.get(5, 64, 5); return be && be.items; };
const nm = (s) => (!s || Inv.isEmpty(s)) ? null : M.Items.nameOf(s.i) + 'x' + s.n;
const cases = [
  // [command, ok, message-or-error-key, state getter, expected state]
  ['/item replace entity @s hotbar.0 with stick 3', true, 'Replaced a slot on Player with [Stick]', () => nm(Inv.getItem(P.inventory, 0)), 'stickx3'],
  ['/item replace entity @s hotbar.1 from entity @s hotbar.0', true, 'Replaced a slot on Player with [Stick]', () => nm(Inv.getItem(P.inventory, 1)), 'stickx3'],
  ['/item replace entity @s hotbar.2 from entity @s hotbar.8', true, 'Replaced a slot on Player with [Air]', () => nm(Inv.getItem(P.inventory, 2)), null],
  ['/item replace entity @s armor.chest with stick', false, 'commands.item.target.no_changed.known_item', () => nm(Inv.getItem(P.inventory, 38)), null],
  ['/item replace entity @s armor.head with stick', true, 'Replaced a slot on Player with [Stick]', () => nm(Inv.getItem(P.inventory, 39)), 'stickx1'],   // head takes anything (#13575 slice 10)
  ['/item replace entity @s hotbar.0 from entity @s horse.saddle', false, 'commands.item.source.no_such_slot', () => nm(Inv.getItem(P.inventory, 0)), 'stickx3'],
  ['/item replace block 5 64 5 container.4 with apple 2', true, 'Replaced a slot at 5, 64, 5 with [Apple]', () => nm(chestItems()[4]), 'applex2'],
  ['/item replace block 5 64 5 container.30 with apple', false, 'commands.item.target.no_such_slot', () => nm(chestItems()[26]), null],
  ['/item replace block 9 64 9 container.0 with apple', false, 'commands.item.target.not_a_container', () => 0, 0],
  ['/item replace entity @s hotbar.5 from block 5 64 5 container.4', true, 'Replaced a slot on Player with [Apple]', () => nm(Inv.getItem(P.inventory, 5)), 'applex2'],
  ['/item replace block 5 64 5 container.7 from entity @s hotbar.1', true, 'Replaced a slot at 5, 64, 5 with [Stick]', () => nm(chestItems()[7]), 'stickx3'],
  ['/item replace entity @s hotbar.6 from block 9 64 9 container.0', false, 'commands.item.source.not_a_container', () => 0, 0],
  ['/item replace entity @s hotbar.6 from block 5 64 5 container.40', false, 'commands.item.source.no_such_slot', () => 0, 0],
  // #13575: vanilla has no item modifiers (data packs only), so every modify id is item_modifier.unknown (IdentifierArgumentType.getItemModifierArgument)
  ['/item modify entity @s hotbar.0 foo:bar', false, 'item_modifier.unknown', () => nm(Inv.getItem(P.inventory, 0)), 'stickx3'],
  ['/item modify block 5 64 5 container.4 bar', false, 'item_modifier.unknown', () => nm(chestItems()[4]), 'applex2'],
  ['/item replace entity @s hotbar.1 from entity @s hotbar.0 foo:bar', false, 'item_modifier.unknown', () => nm(Inv.getItem(P.inventory, 1)), 'stickx3'],
  ['/item replace block 5 64 5 container.7 from block 5 64 5 container.4 x', false, 'item_modifier.unknown', () => nm(chestItems()[7]), 'stickx3'],
];
let caught = 0;
for (const [l, wantOk, wantMsg, get, wantState] of cases) {
  const r = run(l);
  const msg = r.ok ? r.lines[0] : r.error.key;
  const state = get();
  const good = r.ok === wantOk && msg === wantMsg && state === wantState;
  if (good) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error) + ' state=' + state);
  if (!(r.ok === !wantOk && msg === wantMsg && state === wantState) && !(r.ok === wantOk && msg === wantMsg + "x" && state === wantState) && !(r.ok === wantOk && msg === wantMsg && state === "broken")) caught++;
}
if (caught !== cases.length) fails.push('anti-vacuity: only ' + caught + ' breaks caught');
console.log(`${pass} ok, ${caught} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
