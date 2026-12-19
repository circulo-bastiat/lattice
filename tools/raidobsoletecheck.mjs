#!/usr/bin/env node
// #13506: Raid.removeObsoleteRaiders (Raid.java:435-460) + the isChunkLoaded(center) gate (247-256).
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ dom: false, extra: ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07d_mining.js',
  '07e_loot.js', '07h_entities.js', '07y_equip.js', '14b_physics.js', '14c_raycast.js', '07i_entitylist.js', '07k_goals.js',
  '07l_spawn.js', '14d_survival.js', '14f_inventory.js', '14j_combat.js', '14l_use.js', '07za_explosion.js', '07z_potion.js',
  '07m_breed.js', '07zh_rabbit.js', '07zj_fox.js', '07zj_goat.js', '07zl_panda.js', '07q_effects.js', '07zm_axolotl.js', '07s_raid.js'] });
const Rd = M.Raid || (M.NS && M.NS.Raid);
const fails = []; let breaks = 0;
const ok = (c, m) => { if (!c) fails.push(m); };
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
const mk = (o) => Object.assign({ type: 'pillager', x: 0, y: 64, z: 0, age: 700 }, o);
// run a tick where ticksActive becomes 20 (the % 20 pass) with the given raiders
const run = (raiders, ctxx) => {
  const r = Rd.create(1, { x: 0, y: 64, z: 0 }, 'normal'); r.ticksActive = 19; r.wavesSpawned = 1; r.raiders = raiders.slice();
  const ctx = Object.assign({ isNearVillage: () => true, rand: { nextFloat: () => 0.5, nextInt: () => 0 }, heightAt: () => 64 }, ctxx || {});
  Rd.tick(r, ctx); return r;
};
const far = mk({ x: 112 }), near = mk({ x: 111 }), gone = mk({ removed: true });
let r = run([far, near, gone]);
ok(r.raiders.length === 1 && r.raiders[0] === near, 'far(112)/removed dropped, 111 kept');
brk(run([far]).raiders.length === 0, 'far raider dropped');
brk(run([gone]).raiders.length === 0, 'removed raider dropped');
r = run([mk({ outOfRaidCounter: 30 })]); ok(r.raiders.length === 0, 'outOfRaid>=30 dropped');
brk(run([mk({ outOfRaidCounter: 29 })]).raiders.length === 1, 'outOfRaid 29 kept');
const o = mk({ outOfRaidCounter: 29, despawnCounter: 2401 });
run([o], { isNearVillage: (p) => !!(p && false) || false }); ok(o.outOfRaidCounter === 30, 'counter increments away from village');
const y = mk({ age: 500, outOfRaidCounter: 99 }); brk(run([y]).raiders.length === 1, 'age<=600 not culled');
brk(run([mk()], { hasEntity: () => false }).raiders.length === 0, 'absent from world dropped');
// chunk gate
const g = Rd.create(1, { x: 0, y: 64, z: 0 }, 'normal'); g.ticksActive = 5;
Rd.tick(g, { isChunkLoaded: () => false, isNearVillage: () => true, rand: { nextFloat: () => 0.5, nextInt: () => 0 } });
brk(g.ticksActive === 5, 'unloaded centre freezes the raid');
if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log(breaks + ' breaks caught');
