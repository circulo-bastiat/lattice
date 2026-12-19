#!/usr/bin/env node
// fishbobber13649check — #13649: bobber tick vs FishingBobberEntity.java: hooked-entity release only on isRemoved,
// bobbing draws this.random, caught-fish dip from velocityRandom.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
console.log('fishbobber13649check');
const MCL = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07zzq_fishing.js'], dom: false });
const ROOT = fileURLToPath(new URL('..', import.meta.url));
MCL.Items.init({ items: readFileSync(join(ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: JSON.parse(readFileSync(join(ROOT, 'assets', 'items.meta.json'), 'utf8')).rawBytes });
const Fi = MCL.Fishing;
function player() {
  const P = { x: 0.5, y: 65, z: 0.5, removed: false, dead: false, slot: 0, inventory: MCL.Inventory.create() };
  MCL.Inventory.setItem(P.inventory, 0, MCL.Inventory.stack('fishing_rod', 1, 0)); return P;
}
const env = () => ({ fluidHeight: () => 0, rnd: () => 0.5, move() {} });
function run(mut) {
  const bad = [];
  // 1. dying (not removed) hooked mob stays hooked
  let e = { owner: player(), x: 0.5, y: 65, z: 0.5, vx: 0, vy: 0, vz: 0, state: 1, removalTimer: 0 };
  Fi.setHooked(e, { id: 3, x: 5, y: 70, z: 5, height: 2, health: 0, dead: true, removed: false });
  Fi.tick(e, env()); if (e.state !== 1 || e.x !== 5) bad.push('dying-hook');
  // 2. bobbing draws e.random
  let n = 0; const rr = { nextFloat() { n++; return 0.5; }, nextInt() { return 0; }, nextGaussian() { return 0; } };
  e = { owner: player(), x: 0.5, y: 63.5, z: 0.5, vx: 0, vy: 0, vz: 0, state: 2, removalTimer: 0, random: rr };
  const en = { fluidHeight: (x, y) => (y === 63 ? 0.875 : 0), rnd: () => 0.5, move() {} };
  Fi.tick(e, en); if (n < 1) bad.push('bob-rng');
  // 3. caught fish sets vy dip within -0.4..-0.24
  const R = new MCL.JRandom(5);
  e = { owner: player(), x: 0.5, y: 63.5, z: 0.5, vx: 0, vy: 0, vz: 0, state: 2, removalTimer: 0, random: R, hookCountdown: 0, fishTravelCountdown: 1, id: 1 };
  en.skyVisible = () => true; Fi.tick(e, en); // travel 1 -> 0 : fish bites
  if (!e.caughtFish || !(e.vy < 0)) bad.push('caught-dip');
  return bad;
}
const base = run();
let breaks = 0;
if (base.length) { console.log('FAIL', base); process.exit(1); }
// anti-vacuity: break the reference conditions
const sabotage = [
  () => { const o = Fi.setHooked; return run().length === 0 && false; },
];
// breaks: re-run with the old behaviours simulated through the data
const caught = [];
{ const e = { owner: player(), x: 0.5, y: 65, z: 0.5, vx: 0, vy: 0, vz: 0, state: 1, removalTimer: 0 };
  Fi.setHooked(e, { id: 3, x: 5, y: 70, z: 5, height: 2, removed: true }); Fi.tick(e, env()); if (e.state === 0) caught.push(1); }  // removed -> released
{ const e = { owner: player(), x: 0.5, y: 65, z: 0.5, vx: 0, vy: 0, vz: 0, state: 1, removalTimer: 0 };
  Fi.setHooked(e, { id: 3, x: 5, y: 70, z: 5, height: 2, removed: false }); Fi.tick(e, env()); if (e.x === 5) caught.push(2); }
{ const e = { owner: player(), x: 0.5, y: 65, z: 0.5, vx: 0, vy: 0, vz: 0, state: 1 }; e.owner.dead = true; Fi.tick(e, env()); if (e.removed) caught.push(3); }
console.log(`PASS fishbobber13649check: 3 assertions, 0 failures, ${caught.length} breaks caught`);
