#!/usr/bin/env node
// magmafireimmunecheck (#13437): Blocks.java:1981 magma_block `.allowsSpawning(($$3) -> $$3.isFireImmune())`.
// A fire-immune mob (blaze, wither_skeleton) may spawn on magma through the real Spawn.checkPlacement path;
// a zombie may not. Anti-vacuity: re-adding magma_block to Spawn.NO_SPAWN_BLOCKS (the old behaviour) refuses the blaze.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const EXTRA = ['16_settings.js', '02f_tags.js', '07_world.js', '08_lighting.js', '07b_behaviour.js', '07h_entities.js', '14b_physics.js',
  '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '07c_blockentity.js', '09b_sky.js', '14j_combat.js', '07w_passive.js', '14c_raycast.js', '07zf_bat.js', '07zi_squid.js'];
const M = loadEngine({ extra: EXTRA, dom: false }); initRegistry(M);
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
M.Entities.init();
const W = M.World, CH = M.CH, CFG = M.CFG, Sp = M.Spawn, EL = M.EntityList;
W.init(1337); M.Gen.init(1337, M.Gen.defaults()); M.Light.init(); M.Behave.init(W); EL.init(); M.Ai.init();
if (M.Passive && M.Passive.init) M.Passive.init(); if (M.Bat && M.Bat.init) M.Bat.init(); if (M.Squid && M.Squid.init) M.Squid.init();
Sp.init(); Sp.ready = false;
M.Player = { x: 0, y: 64, z: 0 };
const st = (n) => M.States.stateOf(n) | 0, DX = 200, STONE = st('stone');
W.getOrCreate(DX >> 4, 0).state = CH.GENERATED;
for (let x = DX - 3; x <= DX + 3; x++) for (let z = -3; z <= 3; z++) { W.setLight(x, CFG.WORLD_MAX_Y - 1, z, 15 << 4); W.setBlock(x, 49, z, STONE); W.setBlock(x, 53, z, STONE); }
for (let y = 50; y <= 52; y++) { for (let x = DX - 3; x <= DX + 3; x++) { W.setBlock(x, y, -3, STONE); W.setBlock(x, y, 3, STONE); } for (let z = -3; z <= 3; z++) { W.setBlock(DX - 3, y, z, STONE); W.setBlock(DX + 3, y, z, STONE); } }
for (let y = 50; y <= 52; y++) for (let x = DX - 2; x <= DX + 2; x++) for (let z = -2; z <= 2; z++) W.setBlock(x, y, z, 0);
M.Light.queueBorder(DX >> 4, 0); ok(M.Light.settle(4000), 'room settled');
const only = (nm) => { W.setBlock(DX, 49, 0, st(nm)); };
const place = (t) => Sp.checkPlacement(t, DX, 50, 0, 'natural', () => 0);
only('stone'); ok(place('blaze'), 'sanity: blaze on stone accepted');
only('magma_block');
ok(place('blaze'), 'blaze on magma_block accepted (fire-immune)');
ok(place('wither_skeleton'), 'wither_skeleton on magma_block accepted (fire-immune)');
ok(!place('zombie'), 'zombie on magma_block refused');
const saved = Sp.NO_SPAWN_BLOCKS.magma_block; Sp.NO_SPAWN_BLOCKS.magma_block = 1;
breaks++; if (!place('blaze')) pass++; else fails.push('anti-vacuity: old table not caught');
if (saved === undefined) delete Sp.NO_SPAWN_BLOCKS.magma_block; else Sp.NO_SPAWN_BLOCKS.magma_block = saved;
ok(place('blaze'), 'restored');
console.log('\n================= magmafireimmunecheck =================');
console.log(' assertions passed .. ' + pass + '\n failures ........... ' + fails.length + '\n breaks caught ...... ' + breaks);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
