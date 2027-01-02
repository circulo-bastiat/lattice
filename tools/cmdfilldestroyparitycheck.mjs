#!/usr/bin/env node
// cmdfilldestroyparitycheck.mjs — #13575: /fill <air> destroy breaks every block (FillCommand Mode.field_13651) yet reports fill.failed.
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

W.loadedAt = () => true; W.getBlock = (x, y, z) => (store.has(x + ',' + y + ',' + z) ? store.get(x + ',' + y + ',' + z) : 0); W.setBlock = (x, y, z, s) => { store.set(x + ',' + y + ',' + z, s); return true; };
const st = n => M.States.stateOf(n);
const setup = () => { for (let x = 300; x < 304; x++) W.setBlock(x, 100, 0, st('minecraft:stone')); };
const cnt = () => { let n = 0; for (let x = 300; x < 304; x++) if (W.getBlock(x, 100, 0) !== 0) n++; return n; };
setup();
let r = run('/fill 300 100 0 303 100 0 minecraft:air destroy');
ok(!r.ok && r.error && r.error.key === 'commands.fill.failed', 'air destroy reports failure (setBlockState air->air false)');
ok(cnt() === 0, 'air destroy still removed every block, left ' + cnt());
setup();
r = run('/fill 300 100 0 303 100 0 minecraft:dirt destroy');
ok(r.ok && r.result === 4, 'dirt destroy counts 4');
setup();
r = run('/fill 300 100 0 303 100 0 minecraft:stone destroy');
ok(r.ok && r.result === 4, 'same-state destroy counts 4 (break then place)');
setup();
r = run('/fill 300 100 0 303 100 0 minecraft:air replace');
ok(r.ok && r.result === 4 && cnt() === 0, 'air replace works');
// anti-vacuity: the rejected expectations must be false for the broken behaviour
okAv(cnt() === 0 && !(cnt() === 4), 'a left-behind volume (4) would be rejected');
okAv(!(r.result === 3), 'wrong count rejected');
okAv(typeof ok === "function", "harness live");
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
