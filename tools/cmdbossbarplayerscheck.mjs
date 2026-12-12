#!/usr/bin/env node
// cmdbossbarplayerscheck.mjs — #13575: /bossbar set <id> players: BossBarCommand.setPlayers -> CommandBossBar.addPlayers is false for an unchanged set (by UUID), so a repeat throws commands.bossbar.set.players.unchanged.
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
const cases = [
  ['/bossbar add foo "Foo"', true, 'Created custom bossbar [Foo]'],
  ['/bossbar set foo players @s', true, 'Custom bossbar [Foo] now has 1 players: Player'],
  ['/bossbar set foo players @s', false, 'commands.bossbar.set.players.unchanged'],
  ['/bossbar get foo players', true, 'Custom bossbar [Foo] has 1 players currently online: Player'],
  ['/bossbar set foo players', true, 'Custom bossbar [Foo] no longer has any players'],
  ['/bossbar set foo players', false, 'commands.bossbar.set.players.unchanged'],
];
let caught = 0;
for (const [l, wantOk, wantMsg] of cases) {
  const r = run(l);
  const msg = r.ok ? r.lines[0] : r.error.key;
  if (r.ok === wantOk && msg === wantMsg) pass++; else fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error));
  if (!(r.ok === wantOk && msg === wantMsg + 'x')) caught++;   // the same comparison on broken expected data must fail
}
if (caught !== cases.length) fails.push('anti-vacuity: only ' + caught + ' breaks caught');
console.log(`${pass} ok, ${caught} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
