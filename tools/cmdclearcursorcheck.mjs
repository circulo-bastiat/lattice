#!/usr/bin/env node
// cmdclearcursorcheck.mjs — #13575: /clear also counts/removes the crafting-input grid and the cursor stack (PlayerInventory.remove, .decomp).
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
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14g_menu.js', '14g2_invclasses.js', '14d_survival.js', '14h_brigadier.js', '07zzo2_scoreboard.js', '07s_raid.js', '15g_commands.js'];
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


const Mn = M.Menu, I = M.Inventory;
const IDI = M.Items.idOf ? M.Items.of('diamond') : null;
const dia = () => I.stack ? I.stack(M.Items.of('diamond'), 1) : null;
function setup(inv, grid, cur) {
  M.Player.inventory = I.create();
  M.Player.menu = Mn.playerMenu ? Mn.playerMenu(M.Player.inventory) : null;
  if (!M.Player.menu) throw new Error('no player menu builder');
  const m = M.Player.menu;
  if (inv) I.setItem(M.Player.inventory, 0, I.stack(M.Items.of('diamond'), inv));
  if (grid) m.grid.set(0, I.stack(M.Items.of('diamond'), grid));
  if (cur) Mn.setCarried(m, I.stack(M.Items.of('diamond'), cur));
  return m;
}
const tot = (m) => { let n = 0; const g = m.grid; for (let i = 0; i < g.size; i++) { const s = g.get(i); if (s) n += s.n; } const c = Mn.getCarried(m); if (c) n += c.n; return n; };
const rows = [
  // [inv, grid, cursor, cmd, ok, remaining on grid+cursor, expected result]
  [0, 5, 0, '/clear @s diamond', true, 0, 5],
  [0, 0, 7, '/clear @s diamond', true, 0, 7],
  [3, 5, 7, '/clear @s diamond', true, 0, 15],
  [3, 5, 7, '/clear @s diamond 0', true, 12, 15],
  [3, 5, 7, '/clear @s diamond 4', true, 11, 4],
  [3, 5, 7, '/clear @s diamond 5', true, 10, 5],
  [0, 0, 0, '/clear @s diamond', false, 0, 0],
];
const check = (want) => {
  for (const [a, b, c, l, ok, rem, res] of rows) {
    const m = setup(a, b, c); const r = run(l);
    const good = r.ok === ok && (!ok || (r.result === res + (want ? 0 : 1) && tot(m) === rem));
    if (want) { if (!good) fails.push(l + ' inv' + a + ' grid' + b + ' cur' + c + ' => ' + JSON.stringify(r.ok ? [r.result, tot(m), r.lines] : r.error)); else pass++; }
    else if (good) return false;
  }
  return true;
};
check(true);
// anti-vacuity: with every expected result off by one the same predicate must fail on every row that succeeds
let caughtAll = true;
for (const [a, b, c, l, ok, rem, res] of rows) {
  if (!ok) continue;
  const m = setup(a, b, c); const r = run(l);
  breaks++; if (r.result === res + 1 || tot(m) === rem + 1) caughtAll = false;
}
if (!caughtAll) fails.push('anti-vacuity: a broken expectation still matched');
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
