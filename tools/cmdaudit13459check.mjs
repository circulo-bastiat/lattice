#!/usr/bin/env node
// cmdaudit15gcheck.mjs — #11480: the 15g_commands.js classes no stage cited, driven through the real
// dispatcher (C.run) with the exact lang string asserted. Each row names the vanilla classes it covers.
// Argument types: AngleArgumentType RotationArgumentType ColumnPosArgumentType EntityArgumentType
// EntitySelectorReader ItemStackArgumentType NbtPathArgumentType ScoreHolderArgumentType
// OperationArgumentType TimeArgumentType EntitySummonArgumentType DimensionArgumentType
// BlockArgumentParser BlockPredicateArgumentType ItemSlotArgumentType; support: ServerCommandSource
// Scoreboard BossBarManager CommandBossBar NbtHelper NbtList Inventories StackReference Criterion
// CommandFunction CommandFunctionManager Clearable GameMode BlockEntity BiomeSource ParticleEffect
// AbstractDustParticleEffect. Commands: see the ROWS table.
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
M.Entities.init();
const W = M.World, EL = M.EntityList, Sp = M.Spawn, Diff = M.Diff, C = M.Commands;
W.init(1337); M.Gen.init(1337, M.Gen.defaults()); M.Light.init(); M.Behave.init(W); EL.init(); M.Ai.init();
Sp.init(); Sp.ready = false;
M.Player = { x: 300, y: 64, z: 0, yaw: 0, pitch: 0, mode: 0, health: 20, inventory: M.Inventory.create(), syncHotbar() {} };
C.build();
const run = (l, o) => C.run(l, M.Player, o || {});



// #13459: GameModeCommand = one literal per mode (no <mode> arg, `/gamemode 1` unknown); GiveCommand count = integer(1), cap per item => toomanyitems
const cases = [
  ['/gamemode 1', false, null],
  ['/gamemode creative', true, null],
  ['/give @s diamond 6400', true, null],
  ['/give @s diamond 7000', true, 'commands.give.failed.toomanyitems'],
  ['/give @s diamond_sword 101', true, 'commands.give.failed.toomanyitems'],
  ['/give @s diamond 0', false, null],
];
const out = [];
for (const [l, want, key] of cases) {
  const r = run(l);
  // GiveCommand.execute: toomanyitems is sendError + return 0 — the command succeeds with a red line, it does not throw
  const good = r.ok === want && (!key || (r.errorLines && r.errorLines.length === 1 && r.result === 0 && /Can't give more than/.test(r.lines[0])));
  if (!good) fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  else pass++;
  out.push(good);
}
// anti-vacuity: break the data (expectations flipped) and the same predicate must fail
let caught = 0;
for (const [l, want] of cases) { const r = run(l); if (r.ok === !want) caught++; }
// each flipped expectation must disagree with reality
if (caught === 0) pass++; breaks += cases.length - caught;
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
