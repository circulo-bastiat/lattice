#!/usr/bin/env node
// audit14008check.mjs — #14008: line-by-line .decomp comparison of 04p_feat_cold.js / 04q_feat_coral.js found three
// divergences, fixed here and pinned:
//   1. coral top decoration draws from the CORALS tag = 5 plants THEN 5 standing fans (jar tags/blocks/corals.json),
//      so nextInt(10), and standing fans appear on reefs (the engine drew nextInt(5): plants only)
//   2. coral directions follow Direction.Type.HORIZONTAL = N,E,S,W (shuffle / random consume the rng in that order)
//   3. ice_spike draws lift (nextInt(4)) BEFORE the height (nextInt(4)+7), as IceSpikeFeature does
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };

function trial(patch) {
  const M = loadEngine({ extra: ['07_world.js'], dom: false, ...(patch ? { patch } : {}) });
  const F = M.Features, S = M.States;
  M.Gen.init(20260924, Object.assign(M.Gen.defaults(), { climate: 'vanilla', features: true }));
  F.init(M.Gen);
  const STONE = S.stateOf('stone'), WATER = S.stateOf('water');
  const W = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
  const get = (x, y, z) => W.has(key(x, y, z)) ? W.get(key(x, y, z)) : (y < 40 ? STONE : y < 63 ? WATER : 0);
  const world = { getBlock: get, setBlock: (x, y, z, id) => { W.set(key(x, y, z), id); return true; } };
  for (let seed = 1; seed <= 60; seed++) F.placeAt(world, 'warm_ocean_vegetation', 8, 41, 8, seed * 977);
  const fans = new Set(); for (const f of ['tube', 'brain', 'bubble', 'fire', 'horn']) for (const d of ['', 'dead_']) { fans.add(S.stateOf(d + f + '_coral_fan')); }
  let nFan = 0; for (const id of W.values()) if (fans.has(id)) nFan++;
  // wall fans: every one hangs off a coral block (its facing points away from it)
  const walls = new Map(); for (const f of ['tube', 'brain', 'bubble', 'fire', 'horn']) for (let d = 0; d < 4; d++) {
    walls.set(S.withLocal(f + '_coral_wall_fan', [0, 3, 1, 2][d] * 2), d);
  }
  const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0]; // N,E,S,W
  const blocks = new Set(); for (const f of ['tube', 'brain', 'bubble', 'fire', 'horn']) for (const d of ['', 'dead_']) blocks.add(S.stateOf(d + f + '_coral_block'));
  const anyWall = new Set(); for (const f of ['tube', 'brain', 'bubble', 'fire', 'horn']) for (let l = 0; l < 8; l++) anyWall.add(S.withLocal(f + '_coral_wall_fan', l));
  let nWall = 0, anchored = 0, total = 0;
  for (const id of W.values()) if (anyWall.has(id)) total++;
  for (const [k, id] of W) if (walls.has(id)) {
    nWall++; const [x, y, z] = k.split(',').map(Number), d = walls.get(id);
    if (blocks.has(get(x - DX[d], y, z - DZ[d]))) anchored++;
  }
  // ice_spike: the order of its first two rng draws, read off the module source the engine ran
  return { nFan, nWall, anchored, total, spike: spikeOrder(patch) };
}
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MCLITE_ROOT } from './loadsrc.mjs';
function spikeOrder(patch) {
  let t = readFileSync(join(MCLITE_ROOT, 'src', '04p_feat_cold.js'), 'utf8');
  if (patch) t = patch('04p_feat_cold.js', t);
  const a = t.indexOf("F.register('ice_spike'"), l = t.indexOf('var lift = r.nextInt(4)', a), h = t.indexOf('var h = r.nextInt(4) + 7', a);
  return l > 0 && h > 0 && l < h;
}
function largeDrip(patch) {
  let t = readFileSync(join(MCLITE_ROOT, 'src', '04p_feat_cold.js'), 'utf8');
  if (patch) t = patch('04p_feat_cold.js', t);
  const a = t.indexOf("F.register('large_dripstone'");
  const b = t.indexOf('function cone(', a);
  const body = t.slice(a, b);
  return body.includes('r.nextFloat() * Math.PI;') && body.includes('radMin + r.nextInt(cap - radMin + 1)');
}
const A = trial();
ok(largeDrip(), 'large_dripstone: radius = nextBetween(min, clamp(int(h*ratio))), wind angle in [0, PI] (LargeDripstoneFeature)');
ok(A.nFan > 0, 'reefs carry standing coral fans on top (' + A.nFan + ')');
ok(A.nWall > 0 && A.anchored === A.total, 'every wall fan faces away from a coral block (' + A.anchored + '/' + A.total + ')');
ok(A.spike, 'ice_spike draws lift before height (IceSpikeFeature)');
// breaks: revert each fix
const B = [
  (f, t) => f === '04q_feat_coral.js' ? t.replace('r.nextInt(10)', 'r.nextInt(5)') : t,
  (f, t) => f === '04q_feat_coral.js' ? t.replace('var FACE = [0, 3, 1, 2];', 'var FACE = [0, 1, 2, 3];') : t,
  (f, t) => f === '04p_feat_cold.js' ? t.replace('var lift = r.nextInt(4);\n        var h = r.nextInt(4) + 7;', 'var h = r.nextInt(4) + 7;\n        var lift = r.nextInt(4);') : t,
  (f, t) => f === '04p_feat_cold.js' ? t.replace('r.nextFloat() * Math.PI;', 'r.nextFloat() * Math.PI * 2;') : t,
];
B.forEach((p, i) => {
  breaks++;
  const g = trial(p);
  ok(i === 0 ? g.nFan === 0 : i === 1 ? (g.anchored !== g.total || g.total !== A.total) : i === 2 ? !g.spike : !largeDrip(p),
     'anti-vacuity: break ' + i + ' must be seen');
});
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
