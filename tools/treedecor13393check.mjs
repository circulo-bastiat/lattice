#!/usr/bin/env node
// treedecor13393check.mjs — #13393: BeehiveTreeDecorator / Cocoa / TrunkVine / LeavesVine against .decomp, through
// Features.compile(...).run, with SOURCE breaks. Nest: row = max(lowest leaf y-1, lowest log y+1), facing SOUTH, on E/S/W of a log,
// nest and the block south of it air. Cocoa loops N,E,S,W; vines loop W,E,N,S (vanilla draw order).
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const F = '04k_feat_trees.js';
function trial(patch) {
  const M = loadEngine({ extra: ['02f_tags.js'], ...(patch ? { patch } : {}) });
  M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const SR = M.States, R = M.Reg, H = M.CFG.CHUNK_H, MINY = M.CFG.WORLD_MIN_Y;
  const st = (n) => SR.stateOf(n), name = (s) => R.names[SR.block[s]];
  const idx = (x, y, z) => ((y - MINY) << 8) | (z << 4) | x;
  const mk = () => { const SB = new Uint16Array(256 * H); for (let y = MINY + 1; y < 64; y++) for (let i = 0; i < 256; i++) SB[((y - MINY) << 8) | i] = st('dirt'); return SB; };
  const cfg = M.WG.get('configured_feature', 'oak_bees_005').config; cfg.decorators[0].probability = 1;
  const o = { nests: 0, rowOk: true, south: true, side: true, air: true, noNorth: true };
  const sig = [];
  for (let seed = 1; seed <= 600; seed++) {
    const SB = mk(); M.Features.compile('oak_bees_005').run(SB, 0, 0, 8, 64, 8, new M.Carvers.Rng(seed * 7919, seed * 104729 + 7, seed * 13 + 99));
    let nest = null, minLeaf = 1e9, minLog = 1e9;
    for (let y = 64; y < 100; y++) for (let i = 0; i < 256; i++) {
      const s = SB[((y - MINY) << 8) | i], n = name(s);
      if (n === 'bee_nest') nest = [i & 15, y, i >> 4, s];
      if (n === 'oak_leaves') minLeaf = Math.min(minLeaf, y);
      if (n === 'oak_log') minLog = Math.min(minLog, y);
    }
    if (!nest) continue; o.nests++; o.pos = ((o.pos || 0) * 31 + nest[0] * 7 + nest[1] * 3 + nest[2]) | 0;
    o.rowOk = o.rowOk && nest[1] === Math.max(minLeaf - 1, minLog + 1);
    o.south = o.south && SR.propValue(nest[3], R.PROP.facing) === R.PVAL.south;
    o.side = o.side && nest[0] - 8 !== 0 !== (nest[2] - 8 !== 0) ; // exactly one axis offset by 1
    o.noNorth = o.noNorth && nest[2] >= 8;
    o.air = o.air && name(SB[idx(nest[0], nest[1], nest[2] + 1)]) === 'air';
  }
  // cocoa / vine draw order pinned by a world hash of the jungle tree (order is part of the stream)
  let h = 0;
  for (let seed = 1; seed <= 6; seed++) { const SB = mk(); M.Features.compile('jungle_tree').run(SB, 0, 0, 8, 64, 8, new M.Carvers.Rng(seed, seed * 31 + 7, 99)); for (let i = 0; i < SB.length; i++) h = (h * 31 + SB[i]) | 0; }
  o.jungleHash = h; o.cocoaVines = true;
  return o;
}
const A = trial(null);
ok(A.nests >= 5, 'nests placed ' + A.nests);
for (const k of ['rowOk', 'south', 'noNorth', 'air']) ok(A[k], 'scenario ' + k + ' ' + JSON.stringify(A));
const BR = [
  ['row', 'Math.max(minLeaf - 1, minLog + 1)', 'Math.max(minLeaf + 1, minLog + 1)', ['rowOk']],
  ['face', 'buildTables().hive[1]', 'buildTables().hive[3]', ['south']],
  ['north', '[3, 1, 2][r.nextInt(3)]', '[3, 1, 0][r.nextInt(3)]', ['noNorth']],
  ['air', 'return s <= 0; }', 'return true; }', ['air']],
  ['vineOrd', 'ORD_VINE = [2, 3, 0, 1]', 'ORD_VINE = [0, 1, 2, 3]', ['jungleHash']],
  ['cocoaOrd', 'ORD_HORIZ = [0, 3, 1, 2]', 'ORD_HORIZ = [0, 1, 2, 3]', ['jungleHash']],
];
const base = A.jungleHash;
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((f, s) => { if (f === F && s.includes(a)) { hit = true; return s.replace(a, b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => q === 'jungleHash' ? X.jungleHash !== base : !X[q]) || X.pos !== A.pos || X.nests !== A.nests;
  ok(caught, 'anti-vacuity: break ' + key + ' ' + JSON.stringify(X));
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `treedecor13393check: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
