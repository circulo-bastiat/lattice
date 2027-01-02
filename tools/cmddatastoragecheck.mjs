#!/usr/bin/env node
// cmddatastoragecheck.mjs — #13575: /data (get|merge|modify|remove) storage, DataCommand.java over StorageDataObject (feedback keys + resulting storage).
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

const cases = [
  ['/data modify storage a:b x set value 1', true, 'Modified storage a:b'],
  ['/data modify storage a:b x set value 1', false, 'commands.data.merge.failed'],
  ['/data get storage a:b', true, 'Storage a:b has the following contents: {x: 1}'],
  ['/data get storage a:b x 2.5', true, 'x in storage a:b after scale factor of 2.50 is 2'],
  ['/data modify storage a:b l append value 1', true, 'Modified storage a:b'],
  ['/data modify storage a:b l prepend value 3', true, 'Modified storage a:b'],
  ['/data modify storage a:b l insert 1 value 9', true, 'Modified storage a:b'],
  ['/data get storage a:b l', true, 'Storage a:b has the following contents: [3, 9, 1]'],
  ['/data get storage a:b l[]', false, 'commands.data.get.multiple'],
  ['/data modify storage a:b l insert 99 value 1', false, 'commands.data.modify.invalid_index'],
  ['/data modify storage a:b x append value 1', false, 'commands.data.modify.expected_list'],
  ['/data modify storage a:b x merge value {y:2}', false, 'commands.data.modify.expected_object'],
  ['/data modify storage a:b o merge value {y:2}', true, 'Modified storage a:b'],
  ['/data modify storage a:b o merge value {y:2}', false, 'commands.data.merge.failed'],
  ['/data modify storage a:b l2 set from storage a:b l', true, 'Modified storage a:b'],
  ['/data remove storage a:b l[0]', true, 'Modified storage a:b'],
  ['/data remove storage a:b nope', false, 'commands.data.merge.failed'],
  ['/data merge storage a:b {z:1}', true, 'Modified storage a:b'],
  ['/data merge storage a:b {z:1}', false, 'commands.data.merge.failed'],
  ['/data get storage a:b q', false, 'arguments.nbtpath.nothing_found'],
  ['/data get storage a:b o 2', false, 'commands.data.get.invalid'],
  ['/data get storage c', true, 'Storage minecraft:c has the following contents: {}'],
];
let caught = 0;
for (const [l, wantOk, wantMsg] of cases) {
  const r = run(l);
  const msg = r.ok ? r.lines[0] : r.error.key;
  if (r.ok === wantOk && msg === wantMsg) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  if (!(r.ok === wantOk && msg === wantMsg + 'x')) caught++;
}
// NBT type suffixes survive a storage round trip (StringNbtReader tags, NbtTextFormatter output)
const typed = [
  ['/data modify storage a:t f set value 3.0f', true, 'Modified storage a:t'],
  ['/data get storage a:t f', true, 'Storage a:t has the following contents: 3.0f'],
  ['/data modify storage a:t b set value 2b', true, 'Modified storage a:t'],
  ['/data get storage a:t b', true, 'Storage a:t has the following contents: 2b'],
  ['/data modify storage a:t d set value 3.0', true, 'Modified storage a:t'],
  ['/data get storage a:t d', true, 'Storage a:t has the following contents: 3.0d'],
  ['/data modify storage a:t d set value 3.0d', false, 'commands.data.merge.failed'],
  ['/data modify storage a:t d set value 3', true, 'Modified storage a:t'],
  ['/data modify storage a:t l set value 7L', true, 'Modified storage a:t'],
  ['/data get storage a:t l', true, 'Storage a:t has the following contents: 7L'],
  ['/data merge storage a:t {s:4s,m:{h:1.5f}}', true, 'Modified storage a:t'],
  ['/data get storage a:t m.h 2', true, 'm.h in storage a:t after scale factor of 2.00 is 3'],
  ['/data get storage a:t s', true, 'Storage a:t has the following contents: 4s'],
  ['/data modify storage a:t f set value 3.0f', false, 'commands.data.merge.failed'],
];
for (const [l, wantOk, wantMsg] of typed) {
  const r = run(l);
  const msg = r.ok ? r.lines[0] : r.error.key;
  if (r.ok === wantOk && msg === wantMsg) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  if (!(r.ok === wantOk && msg === wantMsg + 'x')) caught++;
}
const fin = JSON.stringify(C.storage['a:b']);
if (fin !== JSON.stringify({ x: 1, l: [9, 1], o: { y: 2 }, l2: [3, 9, 1], z: 1 }) && fin !== JSON.stringify({ x: 1, l: [9, 1], l2: [3, 9, 1], o: { y: 2 }, z: 1 })) fails.push('final storage ' + fin);
if (caught !== cases.length + typed.length) fails.push('anti-vacuity: only ' + caught + ' breaks caught');
console.log(`${pass} ok, ${caught} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
