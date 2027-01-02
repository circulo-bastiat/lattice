#!/usr/bin/env node
// #13401: 04j's IntProvider and BlockPredicate ports vs .decomp 1.18.2 (util/math/intprovider, world/gen/blockpredicate).
// Providers: 100000 samples each, exact sequence against a transcription of the Java over the same Java Random.
// Predicates: each type over a block grid. Anti-vacuity: mutants of 04j must fail.
import { loadEngine } from './loadsrc.mjs';
const N = 100000;
const init = E => E.Gen.init(1, Object.assign(E.Gen.defaults(), { climate: 'vanilla', features: true }));
const P = (type, value) => ({ type: 'minecraft:' + type, value });
const range = (a, b) => ({ min_inclusive: a, max_inclusive: b });
const normal = (mean, deviation, a, b) => Object.assign({ mean, deviation }, range(a, b));
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
// the Java bodies
const J = {
  constant: v => () => v.value,
  uniform: v => r => r.nextInt(v.value.max_inclusive - v.value.min_inclusive + 1) + v.value.min_inclusive,
  biased_to_bottom: v => r => v.value.min_inclusive + r.nextInt(r.nextInt(v.value.max_inclusive - v.value.min_inclusive + 1) + 1),
  clamped: v => { const s = java(v.value.source); return r => clamp(s(r), v.value.min_inclusive, v.value.max_inclusive); },
  clamped_normal: ({ value: c }) => r => {
    const g = Math.fround(r.nextGaussian());
    return Math.trunc(clamp(Math.fround(Math.fround(c.mean) + Math.fround(g * Math.fround(c.deviation))), c.min_inclusive, c.max_inclusive));
  },
  weighted_list: v => {
    const l = v.distribution.map(e => [e.weight, java(e.data)]), total = l.reduce((a, e) => a + e[0], 0);
    return r => { let x = r.nextInt(total); for (const [w, f] of l) { x -= w; if (x < 0) return f(r); } throw new Error('empty'); };
  },
};
function java(v) { return typeof v === 'number' ? () => v : J[v.type.slice(10)](v); }
const PROVIDERS = [7, P('constant', 3), P('uniform', range(-4, 11)), P('uniform', range(5, 5)),
  P('biased_to_bottom', range(2, 9)), P('clamped', Object.assign({ source: P('uniform', range(0, 20)) }, range(3, 12))),
  P('clamped_normal', normal(0, 3, -8, 8)), P('clamped_normal', normal(2.7, 0.3, 1, 5)),
  { type: 'minecraft:weighted_list', distribution: [{ weight: 19, data: 0 }, { weight: 3, data: P('uniform', range(1, 4)) }, { weight: 1, data: P('clamped_normal', normal(9, 2, 4, 12)) }] }];

function run(E) {
  const bad = [], F = E.Features, S = E.States, A = F.api, chk = (c, m) => { if (!c) bad.push(m); };
  for (const v of PROVIDERS) {
    const f = A.intProvider(v, 't'), g = java(v), a = new E.JRandom(13401), b = new E.JRandom(13401);
    for (let i = 0; i < N; i++) {
      const x = f(a), y = g(b);
      if (x !== y) { bad.push(JSON.stringify(v).slice(0, 90) + ' sample ' + i + ': ' + x + ' != ' + y); break; }
    }
  }
  const id = n => { const s = S.stateOf(n); if (!s && n !== 'air') throw new Error('no block ' + n); return s; };
  const prop = (n, key, val) => {
    for (let s = id(n); s < S.count && S.name(s) === n; s++) if (S.propValue(s, E.Reg.PROP[key]) === E.Reg.PVAL[val]) return s;
    for (let s = id(n); s >= 0 && S.name(s) === n; s--) if (S.propValue(s, E.Reg.PROP[key]) === E.Reg.PVAL[val]) return s;
    throw new Error(n + ' has no ' + key + '=' + val);
  };
  const pred = (type, more) => A.predicate(Object.assign({ type: 'minecraft:' + type }, more));
  const on = (p, st) => p(st, 0, 70, 0);
  const table = (label, p, yes, no) => {
    for (const s of yes) chk(on(p, s), label + ' must accept ' + S.name(s) + '#' + s);
    for (const s of no) chk(!on(p, s), label + ' must refuse ' + S.name(s) + '#' + s);
  };
  const water = id('water'), flowing = prop('water', 'level', '3'), wetStairs = prop('oak_stairs', 'waterlogged', 'true');
  table('matching_fluids water', pred('matching_fluids', { fluids: 'minecraft:water' }), [water, id('kelp'), id('seagrass'), wetStairs], [flowing, 0, id('lava'), id('stone')]);
  table('matching_fluids flowing_water', pred('matching_fluids', { fluids: ['minecraft:flowing_water'] }), [flowing], [water, id('kelp'), 0]);
  table('matching_fluids lava', pred('matching_fluids', { fluids: 'minecraft:lava' }), [id('lava')], [prop('lava', 'level', '3'), water]);
  // Material.isSolid / isReplaceable
  table('solid', pred('solid'), [id('stone'), id('oak_leaves'), id('cobweb'), id('oak_slab')], [0, water, id('torch'), id('dandelion')]);
  table('replaceable', pred('replaceable'), [0, water, id('lava'), id('grass'), id('tall_grass')], [id('torch'), id('dandelion'), id('oak_sapling'), id('stone'), id('rail')]);
  table('matching_blocks', pred('matching_blocks', { blocks: ['minecraft:water', 'minecraft:stone'] }), [water, flowing, id('stone')], [0, id('dirt')]);
  for (const t of ['matching_block_tag', 'tag_match']) table(t, pred(t, { tag: 'minecraft:dirt' }), ['dirt', 'grass_block', 'podzol', 'coarse_dirt', 'mycelium', 'rooted_dirt', 'moss_block'].map(id), [0, id('stone'), id('farmland'), id('mud_bricks' in {} ? 'mud' : 'clay')]);
  table('true', pred('true'), [0, water, id('stone')], []);
  table('has_sturdy_face up', pred('has_sturdy_face', { direction: 'up' }), [id('stone'), prop('oak_slab', 'type', 'top')], [0, prop('oak_slab', 'type', 'bottom'), id('oak_leaves'), id('torch')]);
  table('has_sturdy_face down', pred('has_sturdy_face', { direction: 'down' }), [id('stone'), prop('oak_slab', 'type', 'bottom')], [prop('oak_slab', 'type', 'top')]);
  const inb = pred('inside_world_bounds');
  for (let y = -70; y < 262; y++) chk(inb(0, 0, y, 0) === (y >= -64 && y < 256), 'inside_world_bounds at y ' + y);
  const lift = pred('inside_world_bounds', { offset: [0, -1, 0] });
  chk(lift(0, 0, -63, 0) && !lift(0, 0, -64, 0), 'inside_world_bounds offset');
  // the grid: offsets and combinators over a filled chunk buffer
  const MINY = E.CFG.WORLD_MIN_Y, SB = new Uint16Array(256 * (E.CFG.WORLD_MAX_Y - MINY));
  const mix = [0, id('stone'), id('dirt'), water, flowing, id('sand'), id('cactus'), id('sugar_cane'), id('grass_block'), id('farmland')], r = new E.JRandom(7);
  const at = (x, y, z) => ((y - MINY) << 8) | (z << 4) | x;
  for (let y = 60; y < 68; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) SB[at(x, y, z)] = mix[r.nextInt(mix.length)];
  const get = (x, y, z) => SB[at(x, y, z)], isAir = s => s === 0, isStone = s => S.name(s) === 'stone';
  const off = (blocks, offset) => ({ type: 'minecraft:matching_blocks', blocks, offset });
  const A0 = off(['minecraft:air'], [0, 0, 0]), B = off(['minecraft:stone'], [0, -1, 0]), C = off(['minecraft:stone'], [1, 1, -1]);
  const b = (x, y, z) => isStone(get(x, y - 1, z)), c = (x, y, z) => isStone(get(x + 1, y + 1, z - 1));
  const DIRT = new Set(['dirt', 'grass_block']);
  const solid = s => ['stone', 'dirt', 'sand', 'cactus', 'grass_block', 'farmland'].includes(S.name(s));   // Material.isSolid
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const cases = [
    ['offset', B, b],
    ['all_of', { type: 'minecraft:all_of', predicates: [A0, B] }, (x, y, z) => isAir(get(x, y, z)) && b(x, y, z)],
    ['any_of', { type: 'minecraft:any_of', predicates: [B, C] }, (x, y, z) => b(x, y, z) || c(x, y, z)],
    ['not', { type: 'minecraft:not', predicate: B }, (x, y, z) => !b(x, y, z)],
    // CactusBlock.canPlaceAt
    ['would_survive cactus', { type: 'minecraft:would_survive', state: { Name: 'minecraft:cactus' } }, (x, y, z) =>
      !sides.some(([dx, dz]) => solid(get(x + dx, y, z + dz))) && ['cactus', 'sand'].includes(S.name(get(x, y - 1, z))) && S.name(get(x, y + 1, z)) !== 'water'],
    // SugarCaneBlock.canPlaceAt
    ['would_survive sugar_cane', { type: 'minecraft:would_survive', state: { Name: 'minecraft:sugar_cane' } }, (x, y, z) => {
      const d = S.name(get(x, y - 1, z));
      return d === 'sugar_cane' || ((DIRT.has(d) || d === 'sand') && sides.some(([dx, dz]) => S.name(get(x + dx, y - 1, z + dz)) === 'water'));
    }],
    // SaplingBlock: PlantBlock.canPlantOnTop = #dirt or farmland
    ['would_survive sapling', { type: 'minecraft:would_survive', state: { Name: 'minecraft:oak_sapling' } }, (x, y, z) => DIRT.has(S.name(get(x, y - 1, z))) || S.name(get(x, y - 1, z)) === 'farmland'],
  ];
  F.withContext(SB, 0, 0, () => {
    for (const [label, json, want] of cases) {
      const p = A.predicate(json); let yes = 0, wrong = 0, first = '';
      for (let y = 62; y < 66; y++) for (let z = 1; z < 15; z++) for (let x = 1; x < 15; x++) {
        const w = want(x, y, z); if (w) yes++;
        if (p(get(x, y, z), x, y, z) !== w && !wrong++) first = `${x},${y},${z} want ${w}`;
      }
      chk(yes > 0, 'grid ' + label + ' never true (vacuous)');
      chk(!wrong, 'grid ' + label + ': ' + wrong + ' cells differ, first ' + first);
    }
  });
  return bad;
}

const E0 = loadEngine({}); init(E0);
const base = run(E0);
if (base.length) { console.log('FAIL\n' + base.join('\n')); process.exit(1); }
const cuts = [
  ['clamped_normal rounds', 'return x | 0;', 'return Math.round(x);'],
  ['biased shifted', 'return bl + r.nextInt(x - bl + 1); }', 'return bl + r.nextInt(x - bl); }'],
  ['weighted off by one', 'if (x < 0) return list[j].f(r);', 'if (x <= 0) return list[j].f(r);'],
  ['uniform exclusive', 'return lo + r.nextInt(hi - lo + 1);', 'return lo + r.nextInt(hi - lo || 1);'],
  ['flowing counts as water', "kind = 'flowing_' + kind;", 'kind = kind;'],
  ['solid by collider', 'SR.solidMat[SR.block[st]] === 1', 'SR.solid[st] === 1'],
  ['replaceable by collider', 'return SR.replaceable[st] === 1; };', 'return st === 0 || SR.solid[st] !== 1; };'],
  ['sturdy by collider', 'st > 0 && SR.faceSturdy(st, face, SR.SUPPORT_FULL)', 'SR.solid[st] === 1'],
  ['bounds exclude floor', 'y >= MINY && y < MAXY', 'y > MINY && y < MAXY'],
  ['survive rule unasked', 'if (rule) {', 'if (false) {'],
];
let breaks = 0;
for (const [what, from, to] of cuts) {
  let caught = false;
  const E = loadEngine({ patch: (f, s) => s.replace(from, to) }); init(E);
  try { caught = run(E).length > 0; } catch (e) { caught = true; }
  if (!caught) { console.log('FAIL anti-vacuity: ' + what); process.exit(1); }
  breaks++;
}
console.log(`${breaks} breaks caught, 0 failed; ${PROVIDERS.length} providers x ${N} samples`);
