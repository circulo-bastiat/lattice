#!/usr/bin/env node
// cmdcloneparitycheck.mjs — #13575: /clone filtered takes a BlockPredicateArgumentType (any state of the block, #tags, listed properties), not one exact state.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
const store = new Map();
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

W.loadedAt = () => true; W.getBlock = ((g) => (x, y, z) => (store.has(x + ',' + y + ',' + z) ? store.get(x + ',' + y + ',' + z) : 0))(0); W.setBlock = (x, y, z, s) => { store.set(x + ',' + y + ',' + z, s); return true; };
const SR = M.States;
const st = (n) => SR.stateOf(n);
const bn = (x, y, z) => W.getBlock(x, y, z);
const clear = () => { for (let x = 300; x < 312; x++) for (let z = 0; z < 4; z++) W.setBlock(x, 100, z, 0); };
const setup = () => { clear(); run('/setblock 300 100 0 minecraft:oak_stairs[half=top]'); run('/setblock 301 100 0 minecraft:oak_stairs[half=bottom]'); run('/setblock 302 100 0 minecraft:stone'); };
// [command, expect ok, expect result, [dx cells that should be non-air (x=306..308)]]
const cases = [
  ['/clone 300 100 0 302 100 0 306 100 0 filtered minecraft:oak_stairs', true, 2, [1, 1, 0]],
  ['/clone 300 100 0 302 100 0 306 100 0 filtered minecraft:oak_stairs[half=top]', true, 1, [1, 0, 0]],
  ['/clone 300 100 0 302 100 0 306 100 0 filtered #minecraft:stairs', true, 2, [1, 1, 0]],
  ['/clone 300 100 0 302 100 0 306 100 0 filtered minecraft:stone', true, 1, [0, 0, 1]],
  ['/clone 300 100 0 302 100 0 306 100 0 filtered minecraft:dirt', false, null, [0, 0, 0]],
  ['/clone 300 100 0 302 100 0 306 100 0 filtered minecraft:oak_stairs[half=top] move', true, 1, [1, 0, 0]],
];
let caught = 0;
for (const [l, wantOk, res, cells] of cases) {
  setup();
  const r = run(l);
  const got = [306, 307, 308].map((x) => (bn(x, 100, 0) ? 1 : 0));
  const good = r.ok === wantOk && (res === null || r.result === res) && got.join() === cells.join();
  if (good) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? [r.result, got] : r.error) + ' got ' + got);
  if (!(r.ok === wantOk && got.join() === cells.map((v) => 1 - v).join())) caught++;
}
{ setup(); const r = run('/clone 300 100 0 302 100 0 306 100 0 filtered minecraft:dirt'); if (!(r.error && r.error.key === 'commands.clone.failed')) fails.push('dirt filter error ' + JSON.stringify(r.error)); else pass++; }
{ setup(); run('/clone 300 100 0 302 100 0 306 100 0 filtered minecraft:oak_stairs[half=top] move'); if (bn(300, 100, 0) !== 0 || bn(301, 100, 0) === 0) fails.push('move cleared wrong cells'); else pass++; }
if (caught !== cases.length) fails.push('anti-vacuity: only ' + caught + ' breaks caught');
console.log(`${pass} ok, ${caught} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
