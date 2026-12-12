#!/usr/bin/env node
// #13574 (slice 1): level.dat. The engine's NS.LevelDat must emit exactly the keys + tag types LevelProperties.updateProperties
// and WorldBorder.Properties.writeNbt write (parsed from .decomp, not hand-listed), survive gzip write->read, and break when mutated.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
const T = { putInt: 3, putLong: 4, putBoolean: 1, putByte: 1, putFloat: 5, putDouble: 6, putString: 8, putUuid: 11, put: -1 };
const dec = (f) => readFileSync(new URL('../.decomp/net/minecraft/world/' + f, import.meta.url), 'utf8');
const lp = dec('level/LevelProperties.java'), wb = dec('border/WorldBorder.java');
const body = lp.slice(lp.indexOf('private void updateProperties'), lp.indexOf('public int getSpawnX'));
const vanilla = new Map();
for (const src of [body, wb.slice(wb.lastIndexOf('"BorderCenterX"') - 300, wb.lastIndexOf('"BorderWarningTime"') + 100)])
  for (const m of src.matchAll(/\$\$\d+\.(put\w*)\("(\w+)"/g)) if (m[2] !== 'Name' && m[2] !== 'Id' && m[2] !== 'Snapshot' && m[2] !== 'Series') vanilla.set(m[2], T[m[1]]);
function trial(patch) {
  const M = loadEngine({ extra: ['02n_nbt.js', '16bs_region.js', '16bl_leveldat.js'], dom: false, ...(patch ? { patch } : {}) });
  const N = M.Nbt, L = M.LevelDat, f = [];
  try { return run(N, L, f); } catch (e) { f.push('threw ' + e.message); return f; }
}
function run(N, L, f) {
  const p = { seed: -123456789012n, spawnX: 5, spawnY: 70, spawnZ: -9, time: 1234n, dayTime: 6000n, levelName: 'T', gameType: 1, difficulty: 3, raining: true, player: N.compound(), wanderingTraderId: [1, 2, 3, 4] };
  const d = L.fromBytes(L.toBytes(p));
  for (const [k, t] of vanilla) {
    const v = N.get(d, k);
    if (!v) { if (!['Player', 'CustomBossEvents', 'WanderingTraderId'].includes(k) || (k === 'Player' || k === 'WanderingTraderId')) f.push('missing ' + k); continue; }
    if (t > 0 && v.type !== t) f.push('type ' + k + ' ' + v.type + '!=' + t);
  }
  if (vanilla.size < 34) f.push('decomp parse found only ' + vanilla.size);
  if (N.get(L.fromBytes(L.toBytes({})), 'Player')) f.push('Player must be absent when unset');
  if (N.intValue(N.get(d, 'DataVersion')) !== 2975 || N.intValue(N.get(d, 'SpawnZ')) !== -9 || N.longValue(N.get(N.get(d, 'WorldGenSettings'), 'seed')) !== -123456789012n) f.push('value roundtrip');
  if (N.intValue(N.get(d, 'version')) !== 19133 || N.byteValue(N.get(d, 'Difficulty')) !== 3 || N.get(d, 'Version') === null || N.get(N.get(d, 'Version'), 'Series').value !== 'main') f.push('Difficulty/Version');
  return f;
}
const base = trial();
if (base.length) { console.log('FAIL: ' + base.join('; ')); process.exit(1); }
const src = readFileSync(new URL('../src/16bl_leveldat.js', import.meta.url), 'utf8');
const muts = [["put('version', N.int(19133))", "put('version', N.int(19132))"], ["N.int(num(p.spawnX, 0))", "N.long(num(p.spawnX, 0))"], ["put('DataVersion', N.int(L.DATA_VERSION));", ""],
  ["put('Difficulty', N.byte(", "put('Difficulty', N.int("], ["N.long(num(p.seed, 0))", "N.int(num(p.seed, 0))"], ["put('BorderWarningTime', N.double", "put('BorderWarningTim', N.double"].slice(0, 2), ["L.DATA_VERSION = 2975", "L.DATA_VERSION = 2974"]];
let caught = 0;
for (const [a, b] of muts) { if (!src.includes(a)) { console.log('FAIL: mutation target gone: ' + a); process.exit(1); } { const r = trial((n, s) => n === '16bl_leveldat.js' ? s.replace(a, b) : s); if (r.length) caught++; else console.log('uncaught', a); } }
if (caught !== muts.length) { console.log('FAIL: only ' + caught + '/' + muts.length + ' breaks caught'); process.exit(1); }
console.log(vanilla.size + ' vanilla level.dat keys matched, 0 failures, ' + caught + ' breaks caught');
