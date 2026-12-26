#!/usr/bin/env node
// smalldripstone14484check.mjs — #14484: SmallDripstoneFeature (feature type pointed_dripstone) is implemented, and
// freeze_top_layer sets snowy=true under the snow it lays (FreezeTopLayerFeature, .decomp 1.18.2).
import { loadEngine } from './loadsrc.mjs';
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };

function trial(patch) {
  const M = loadEngine({ extra: ['07_world.js'], dom: false, ...(patch ? { patch } : {}) });
  const F = M.Features, S = M.States;
  M.Gen.init(20260924, Object.assign(M.Gen.defaults(), { climate: 'vanilla', features: true }));
  F.init(M.Gen);
  const supported = !Object.keys(F.unsupported).some((k) => k.startsWith('pointed_dripstone'));
  const STONE = S.stateOf('stone'), DRIP = S.stateOf('dripstone_block');
  const pointed = new Set(); for (let l = 0; l < 20; l++) pointed.add(S.withLocal('pointed_dripstone', l));
  // run the generator in real caves of the oracle: any open cell with rock under it
  let spikes = 0, bases = 0, orphan = 0;
  const gen = F.placedList[F.placedIds.pointed_dripstone];
  if (supported && gen) {
    const W = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
    const world = { getBlock: (x, y, z) => W.get(key(x, y, z)) ?? (M.Caves.carve(x, y, z) ? 0 : STONE),
      setBlock: (x, y, z, id) => { W.set(key(x, y, z), id); return true; } };
    let tried = 0;
    for (let x = 0; x < 400 && tried < 300; x += 3) for (let y = -40; y < 40 && tried < 300; y++) {
      if (!M.Caves.carve(x, y, 8) || M.Caves.carve(x, y - 1, 8)) continue;
      tried++; F.placeAt(world, 'pointed_dripstone', x, y, 8, x * 977 + y);
    }
    for (const [k, id] of W) {
      if (id === DRIP) bases++;
      if (!pointed.has(id)) continue;
      spikes++;
      const [x, y, z] = k.split(',').map(Number);
      const held = [y - 1, y + 1].some((yy) => { const b = world.getBlock(x, yy, z); return b === DRIP || pointed.has(b); });
      if (!held) orphan++;
    }
  }
  // freeze pass over a snowy plain of grass
  const GRASS = S.stateOf('grass_block'), SNOWY = S.withLocal('grass_block', 0), SNOW = S.withLocal('snow', 0);
  const W2 = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
  const flat = { getBlock: (x, y, z) => W2.get(key(x, y, z)) ?? (y <= 200 ? GRASS : 0), setBlock: (x, y, z, id) => { W2.set(key(x, y, z), id); return true; } };
  // y 200 is below the snow line in warm biomes: scan chunks until one freezes
  let snow = 0, snowy = 0;
  for (let c = 0; c < 400 && !snow; c++) {
    F.placeAt(flat, 'freeze_top_layer', c * 512, 0, 0, 1);
    for (const [k, id] of W2) if (id === SNOW) { snow++; const [x, y, z] = k.split(',').map(Number); if (flat.getBlock(x, y - 1, z) === SNOWY) snowy++; }
  }
  return { supported, spikes, bases, orphan, snow, snowy };
}
const A = trial();
ok(A.supported, 'pointed_dripstone is implemented');
ok(A.spikes > 0 && A.bases > 0, 'spikes (' + A.spikes + ') and dripstone_block bases (' + A.bases + ') are placed');
ok(A.orphan === 0, 'every spike hangs off dripstone (' + A.orphan + ' orphans)');
ok(A.snow > 0 && A.snowy === A.snow, 'grass under worldgen snow is snowy=true (' + A.snowy + '/' + A.snow + ')');
const B = [
  [(f, t) => f === '04p_feat_cold.js' ? t.replace("F.register('pointed_dripstone'", "F.register('pointed_dripstone_off'") : t, (g) => !g.supported],
  [(f, t) => f === '04p_feat_cold.js' ? t.replace('block(x, by, z);\n        for', 'for') : t, (g) => g.bases < A.bases],
  [(f, t) => f === '04p_feat_cold.js' ? t.replace('if (SNOWY[NS', 'if (0 && SNOWY[NS') : t, (g) => g.snowy < g.snow],
];
let breaks = 0;
B.forEach(([p, seen], i) => {
  let applied = false; // a patch that matches nothing is a no-op break
  const g = trial((f, t) => { const u = p(f, t); if (u !== t) applied = true; return u; });
  if (!applied) fails.push('anti-vacuity: break ' + i + ' patch not found');
  else if (seen(g)) breaks++; else fails.push('anti-vacuity: break ' + i + ' not seen');
});
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
