#!/usr/bin/env node
// #13666: NbtHelper.matches(standard, subject, true): an EMPTY standard list matches only an empty list.
// Real path: Commands.nbtSubset (/execute if data, selector nbt=) and Advancements.pred.nbt (NbtPredicate).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
const EXTRA = ['02g_items.js', '02h_recipes.js', '07e_loot.js', '02j_sounds.js', '16_settings.js', '02f_tags.js', '07_world.js', '08_lighting.js', '07b_behaviour.js',
  '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js',
  '07c_blockentity.js', '09b_sky.js', '14j_combat.js', '07w_passive.js', '14c_raycast.js',
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07zzo2_scoreboard.js', '07s_raid.js', '07y_equip.js', '02l_advancements.js', '15g_gamerules.js', '15g_commands.js', '07q_effects.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
initRegistry(M);
const cases = [  // [standard, subject, expected]
  [{ a: [] }, { a: [1] }, false], [{ a: [] }, { a: [] }, true], [{ a: [1] }, { a: [2, 1] }, true],
  [{ a: [1, 3] }, { a: [1] }, false], [{ a: {} }, { a: { x: 1 } }, true], [{ a: 1 }, {}, false],
];
const run = (fn) => cases.filter(([s, h, e]) => !!fn(s, h) !== e).length;
const impls = { 'Commands.nbtSubset': M.Commands.nbtSubset, 'Advancements.pred.nbt': (s, h) => M.Adv ? M.Adv.pred.nbt(s, h) : M.Advancements.pred.nbt(s, h) };
let bad = 0;
for (const [n, f] of Object.entries(impls)) { const k = run(f); if (k) { console.log('FAIL', n, k, 'case(s) wrong'); bad++; } else console.log('ok', n); }
// anti-vacuity: the pre-fix algorithm (no empty-list rule) must be caught by the same cases
const old = (a, b) => a && typeof a === 'object' ? (Array.isArray(a) ? Array.isArray(b) && a.every((x) => b.some((y) => old(x, y))) : !!b && typeof b === 'object' && Object.keys(a).every((k) => old(a[k], b[k]))) : a === b;
const caught = run(old) > 0 ? 1 : 0;
console.log(caught + ' breaks caught');
process.exit(bad || !caught ? 1 : 0);
