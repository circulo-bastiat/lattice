#!/usr/bin/env node
// #13812: LevelDat.fromSave (Save payload -> level.dat) and LevelDat.toSave (level.dat -> Save fields) round-trip seed64, spawn, time, weather, rules, border. Breaks its own source.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
const payload = { seed: 5, seed64: '-9150000000000000123', t: 1700000000000, spawn: { x: 12, y: 70, z: -33, angle: 90 }, sky: { t: 6000, r: true, th: false, ct: 0, rt: 4000, tt: 9000 },
  difficulty: 3, hardcore: true, cheats: false, player: { mode: 1 }, gameRules: { doDaylightCycle: false, randomTickSpeed: 7, keepInventory: true },
  border: { BorderCenterX: 1.5, BorderCenterZ: -2.5, BorderSize: 1000, BorderSizeLerpTarget: 500, BorderSizeLerpTime: 20, BorderSafeZone: 5, BorderDamagePerBlock: 0.2, BorderWarningBlocks: 5, BorderWarningTime: 15 } };
function trial(patch) {
  const M = loadEngine({ extra: ['02n_nbt.js', '16bs_region.js', '16bl_leveldat.js'], dom: false, ...(patch ? { patch } : {}) });
  const f = [];
  try {
    const L = M.LevelDat, N = M.Nbt, D = L.fromBytes(L.toBytes(L.fromSave(payload))), s = L.toSave(D);
    const eq = (k, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) f.push(k + ' ' + JSON.stringify(a) + ' != ' + JSON.stringify(b)); };
    eq('seed64', s.seed64, payload.seed64); eq('spawn', s.spawn, payload.spawn); eq('sky', s.sky, payload.sky); eq('difficulty', s.difficulty, 3);
    eq('rules', s.gameRules, payload.gameRules); eq('border', s.border, payload.border); eq('gameType', s.gameType, 1); eq('hardcore', s.hardcore, true); eq('cheats', s.cheats, false);
    const dims = N.get(N.get(D, 'WorldGenSettings'), 'dimensions');
    if (!dims || [...dims.value.keys()].join() !== 'minecraft:overworld,minecraft:the_nether,minecraft:the_end') f.push('dimensions');
    if (L.fromSave({ ...payload, worldType: 'flat' }).dimensions) f.push('flat has dimensions');
  } catch (e) { f.push('threw ' + e.message); }
  return f;
}
const base = trial();
if (base.length) { console.log('FAIL: ' + base.join('; ')); process.exit(1); }
const src = readFileSync(new URL('../src/16bl_leveldat.js', import.meta.url), 'utf8');
const muts = [["seed = BigInt.asIntN(64, BigInt(o.seed64", "seed = BigInt.asIntN(32, BigInt(o.seed64"], ["spawnZ: sp.z | 0", "spawnZ: sp.x | 0"], ["dayTime: sky.t | 0", "dayTime: 0"],
  ["raining: !!sky.r", "raining: !!sky.th"], ["gameRules: o.gameRules || {}", "gameRules: {}"], ["BorderSize: gv(D, 'BorderSize')", "BorderSize: gv(D, 'BorderSafeZone')"],
  ["s === 'true' ? true", "s === 'true' ? 1"], ["difficulty: o.difficulty === undefined ? 2 : o.difficulty", "difficulty: 2"], ["allowCommands: o.cheats !== false", "allowCommands: true"],
  ["if (!o.worldType || o.worldType === 'default')", "if (true)"]];
let caught = 0;
for (const [a, b] of muts) { if (!src.includes(a)) { console.log('FAIL: mutation target gone: ' + a); process.exit(1); } const r = trial((n, s2) => n === '16bl_leveldat.js' ? s2.replace(a, b) : s2); if (r.length) caught++; else console.log('uncaught', a); }
if (caught !== muts.length) { console.log('FAIL: only ' + caught + '/' + muts.length + ' breaks caught'); process.exit(1); }
console.log('leveldat save wiring: 0 failures, ' + caught + ' breaks caught');
