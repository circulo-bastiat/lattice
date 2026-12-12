#!/usr/bin/env node
// precipicesnowcheck.mjs — ServerWorld.tickChunk "iceandsnow" (.decomp ServerWorld.java:420) + Biome.canSetIce/canSetSnow.
import { loadEngine } from './loadsrc.mjs';
const E = loadEngine({ extra: ['02f_tags.js', '07_world.js', '07b_behaviour.js', '07zq_snowgolem.js', '09b_sky.js'], dom: false });
const S = E.States, R = E.Reg, Bh = E.Behave;
const cells = new Map(), k = (x, y, z) => x + ',' + y + ',' + z;
let cold = true, light = 0, raining = true;
const W = { getBlock: (x, y, z) => cells.get(k(x, y, z)) || 0, setBlock: (x, y, z, s) => { cells.set(k(x, y, z), s); return true; },
  biomeAt: () => 0, blockLightAt: () => light };
E.World = W; Bh.init(W);
E.Biomes = { ready: true, warmEnoughToRain: () => !cold, precipitation: () => 1, snowsAt: () => cold };
E.Sky.weather = { rainLevel: raining ? 1 : 0 }; E.Sky.roofTop = () => 11;
const nm = (x, y, z) => R.names[S.block[cells.get(k(x, y, z))]] || 'air';
const stone = S.stateOf('stone'), water = S.stateOf('water');
let n = 0;
function run(mutate) {            // returns [passes, details] with the scenario built by mutate
  cells.clear(); cold = true; light = 0; E.Sky.weather.rainLevel = 1;
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) cells.set(k(x, 10, z), stone);
  mutate();
  return Bh.precipitationColumn(0, 0, () => 0);
}
const cases = [
  ['snow layer on cold stone while raining', () => run(() => {}), () => nm(0, 11, 0) === 'snow'],
  ['no snow when not raining', () => run(() => { E.Sky.weather.rainLevel = 0; }), () => nm(0, 11, 0) === 'air'],
  ['no snow in a warm biome', () => run(() => { cold = false; }), () => nm(0, 11, 0) === 'air'],
  ['no snow at block light 10', () => run(() => { light = 10; }), () => nm(0, 11, 0) === 'air'],
  ['snow at block light 9', () => run(() => { light = 9; }), () => nm(0, 11, 0) === 'snow'],
  ['no snow on ice', () => run(() => cells.set(k(0, 10, 0), S.stateOf('ice'))), () => nm(0, 11, 0) === 'air'],
  ['ice forms on exposed water, even dry', () => run(() => { E.Sky.weather.rainLevel = 0; cells.set(k(0, 10, 0), water); }), () => nm(0, 10, 0) === 'ice'],
  ['water enclosed on 4 sides stays', () => run(() => { for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) cells.set(k(x, 10, z), water); }), () => nm(0, 10, 0) === 'water'],
  ['no ice in a warm biome', () => run(() => { cold = false; cells.set(k(0, 10, 0), water); }), () => nm(0, 10, 0) === 'water'],
  ['no ice at block light 10', () => run(() => { light = 10; cells.set(k(0, 10, 0), water); }), () => nm(0, 10, 0) === 'water'],
];
const fails = [];
for (const [m, go, chk] of cases) { go(); if (!chk()) fails.push(m); n++; }
console.log((n - fails.length) + ' passed, ' + fails.length + ' failed');
for (const f of fails) console.log('FAIL ' + f);
// anti-vacuity: break the data (warm everywhere / always lit) and expect the positive cases to fail
let caught = 0;
for (const [m, go, chk] of [cases[0], cases[4], cases[6]]) {
  cold = false; cells.clear();
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) cells.set(k(x, 10, z), m.includes('ice') ? water : stone);
  E.Sky.weather.rainLevel = 1; Bh.precipitationColumn(0, 0, () => 0);
  if (!chk()) caught++;
}
light = 15; cells.clear(); cold = true;
for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) cells.set(k(x, 10, z), stone);
Bh.precipitationColumn(0, 0, () => 0); if (nm(0, 11, 0) === 'air') caught++;
console.log(caught + ' breaks caught');
process.exit(fails.length || caught < 4 ? 1 : 0);
