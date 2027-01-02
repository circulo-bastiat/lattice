#!/usr/bin/env node
// biomeclasses11770check.mjs — #11770: src/02q_biomeclasses.js (BiomeCoords, SeedMixer, CheckerboardBiomeSource, MultiNoiseUtil).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const src = readFileSync(fileURLToPath(new URL('../src/02q_biomeclasses.js', import.meta.url)), 'utf8');
function load(code) { const M = {}; new Function('MCL', code)(M); return M.BiomeClasses; }
function scenario(B) {
  const f = [], chk = (c, m) => { if (!c) f.push(m); };
  const C = B.BiomeCoords;
  chk(C.fromBlock(-1) === -1 && C.fromBlock(17) === 4 && C.method_39920(-1) === 3 && C.toBlock(-3) === -12 && C.fromChunk(3) === 12 && C.toChunk(-5) === -2, 'BiomeCoords');
  // SeedMixer.mixSeed(a,b): a *= a*636..+144..; a+b (hand: a=1 -> 1*(6364136223846793005+1442695040888963407)=7806831264735756412)
  chk(B.SeedMixer.mixSeed(1n, 5n) === 7806831264735756417n, 'mixSeed 1');
  chk(B.SeedMixer.mixSeed(0n, 7n) === 7n, 'mixSeed 0');
  chk(B.SeedMixer.mixSeed(-1n, 0n) === BigInt.asIntN(64, (-1n) * (-6364136223846793005n + 1442695040888963407n)), 'mixSeed -1 wraps');
  const ck = new B.CheckerboardBiomeSource(['a', 'b', 'c'], 0); // gridSize 2
  chk(ck.getBiome(0, 0, 0) === 'a' && ck.getBiome(4, 0, 0) === 'b' && ck.getBiome(4, 0, 4) === 'c' && ck.getBiome(8, 0, 4) === 'a' && ck.getBiome(-4, 0, 0) === 'c', 'checkerboard floorMod');
  chk(ck.withSeed(5) === ck, 'checkerboard withSeed');
  const M = B.MultiNoiseUtil, PR = M.ParameterRange;
  chk(M.method_38665(0.5) === 5000 && M.method_38665(-0.5) === -5000 && M.method_38665(0.99999) === 9999, 'toLong');
  const r = PR.of(-0.2, 0.3);
  chk(r.getDistance(0) === 0 && r.getDistance(5000) === 2000 && r.getDistance(-3000) === 1000 && r.getDistance(PR.of(0.5, 0.6)) === 2000 && r.getDistance(PR.of(-0.9, -0.5)) === 3000, 'range distance');
  chk(r.combine(PR.of(0.4, 0.9)).max === 9000 && r.combine(null) === r && String(PR.of(0.1)) === '1000' && String(r) === '[-2000-3000]', 'combine/toString');
  let threw = false; try { PR.of(1, 0); } catch (e) { threw = true; } chk(threw, 'min>max throws');
  // search tree must agree with the linear scan on a >10 entry grid (forces branch building)
  const ents = []; let n = 0;
  for (let t = -1; t < 1; t += 0.4) for (let h = -1; h < 1; h += 0.4) for (let w = -1; w < 1; w += 0.7)
    ents.push([M.createNoiseHypercube(PR.of(t, t + 0.4), PR.of(h, h + 0.4), PR.of(-1, 1), PR.of(-1, 1), 0, PR.of(w, w + 0.7), (n % 3) * 0.1), 'e' + n++]);
  const E = new M.Entries(ents); let rs = 12345, bad = 0;
  const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff * 2 - 1; };
  for (let i = 0; i < 300; i++) {
    const p = M.createNoiseValuePoint(rnd(), rnd(), rnd(), rnd(), 0, rnd());
    const a = E.get(p), b = E.getLinear(p);
    if (M.getSquaredDistance(ents.find(e => e[1] === a)[0], p) !== M.getSquaredDistance(ents.find(e => e[1] === b)[0], p)) bad++;
  }
  chk(bad === 0, 'tree vs linear scan: ' + bad + ' disagree');
  chk(ents.length > 10, 'grid exceeds simple-tree size');
  // fittest position: sampler that is the same everywhere returns origin (distance term grows with radius)
  const zero = { sample: () => 0 };
  const s = new M.MultiNoiseSampler(zero, zero, zero, zero, zero, zero, [M.createNoiseHypercube(0, 0, 0, 0, 0, 0, 0)]);
  const sp = s.findBestSpawnPosition(); chk(sp.x === 0 && sp.z === 0, 'spawn origin');
  const hot = { sample: (x, y, z) => (Math.abs(x - 1536) < 300 && Math.abs(z) < 300) ? 0 : 1 };
  const s2 = new M.MultiNoiseSampler(hot, zero, zero, zero, zero, zero, [M.createNoiseHypercube(0, 0, 0, 0, 0, 0, 0)]);
  const sp2 = s2.findBestSpawnPosition(); chk(Math.abs(sp2.x - 1536) < 300 && Math.abs(sp2.z) < 300, 'spawn finds the matching region ' + JSON.stringify(sp2));
  chk(new M.MultiNoiseSampler(zero, zero, zero, zero, zero, zero, []).findBestSpawnPosition().x === 0, 'empty targets -> origin');
  const BE = B.BiomeEffects, GM = BE.GrassColorModifier;
  const e = new BE.Builder().fogColor(1).waterColor(2).waterFogColor(3).skyColor(4).grassColor(7).build();
  chk(e.getFogColor() === 1 && e.getWaterColor() === 2 && e.getWaterFogColor() === 3 && e.getSkyColor() === 4 && e.getGrassColor() === 7 && e.getFoliageColor() === null && e.getGrassColorModifier() === GM.none && e.getMusic() === null, 'effects getters');
  let t2 = false; try { new BE.Builder().fogColor(1).waterColor(2).waterFogColor(3).build(); } catch (x) { t2 = /sky/.test(x.message); } chk(t2, 'missing sky throws');
  chk(GM.none.getModifiedGrassColor(0, 0, 123) === 123 && GM.dark_forest.getModifiedGrassColor(0, 0, 0x79C05A) === ((0x79C05A & 16711422) + 2634762 >> 1), 'grass modifiers');
  BE.foliageNoise = { sample: (x, z) => x };
  chk(GM.swamp.getModifiedGrassColor(-10, 0, 0) === 5011004 && GM.swamp.getModifiedGrassColor(10, 0, 0) === 6975545 && GM.byName('swamp') === GM.swamp && GM.byName('x') === undefined, 'swamp + byName');
  const TE = B.TheEndBiomeCreator, hl = TE.createEndHighlands(), te = TE.createTheEnd();
  chk(hl.features.length === 2 && hl.features[1][1] === 'CHORUS_PLANT' && te.features[0][1] === 'END_SPIKE' && TE.createSmallEndIslands().features[0][0] === 'field_13174' && TE.createEndBarrens().features.length === 0 && TE.createEndMidlands().features.length === 0, 'end features');
  chk(te.effects.getFogColor() === 10518688 && te.effects.getWaterColor() === 4159204 && te.effects.getWaterFogColor() === 329011 && te.effects.getSkyColor() === 0 && te.effects.getMoodSound() === 'cave' && te.temperature === 0.5 && te.downfall === 0.5, 'end effects');
  const BB = B.BuiltinBiomes, bk = BB.ENTRIES.map(x => x[0]), built = BB.build();
  chk(BB.ENTRIES.length === 61 && new Set(bk).size === 61 && bk[0] === 'field_9473' && bk[1] === 'field_9451' && BB.getDefaultBiomeKey() === 'field_9451' && BB.ENTRIES[60][2] === 'createEndBarrens', 'builtin order');
  chk(built.field_9411.features[0][1] === 'END_SPIKE' && built.field_9442.features.length === 2 && BB.ENTRIES[3][3].join() === 'false,true,false' && BB.ENTRIES[1][3].join() === 'false,false,false', 'builtin end wiring/args');
  const VT = B.VanillaTerrainParameters, Sp = B.Spline, fr = Math.fround;
  const pts = VT.createSurfaceParameters(false), ptsA = VT.createSurfaceParameters(true);
  const sp1 = Sp.builder(p => p.x).add(0, 1, 0).add(1, 3, 0).add(2, 3, 2).build();
  chk(sp1.apply({ x: 0.5 }) === 2 && sp1.apply({ x: 0 }) === 1 && sp1.apply({ x: 3 }) === 5 && sp1.apply({ x: -1 }) === 1 && sp1.min() === 1 && sp1.max() === 3, 'spline eval');
  let t3 = false; try { Sp.builder(p => p).add(1, 0, 0).add(1, 0, 0); } catch (x) { t3 = true; } chk(t3, 'spline ascending');
  chk(Sp.builder(p => p, v => v * 2).add(0, 1.5, 0).build().apply(0) === 3, 'amplifier on fixed points');
  chk(VT.getNormalizedWeirdness(0.6666667) === 1 && Math.abs(VT.getNormalizedWeirdness(0) + 1) < 1e-6 && VT.getNormalizedWeirdness(-0.6666667) === 1, 'normalized weirdness');
  const np = (c, e, w) => VT.createNoisePoint(c, e, w);
  // deep ocean knot (-1.02..-0.51 continentalness): offset spline is -0.2222 (+ -0.50375) regardless of erosion/ridges
  chk(Math.abs(pts.getOffset(np(-0.8, 0, 0)) - fr(-0.2222 - 0.50375)) < 1e-5 && Math.abs(ptsA.getOffset(np(-0.8, 0, 0)) - fr(-0.2222 * 1 - 0.50375)) < 1e-5, 'surface offset ocean knot');
  chk(Math.abs(pts.getFactor(np(-0.19, -0.6, 0)) - pts.factorSpline.apply(np(-0.19, -0.6, 0))) === 0 && pts.getFactor(np(-0.19, 0, 0)) > 3, 'factor');
  // amplified offset doubles positive spline values; non-amplified keeps them
  const hi = np(0.9, -0.8, 0.9); chk(ptsA.offsetSpline.apply(hi) > pts.offsetSpline.apply(hi) && pts.getPeak(np(0.9, -0.5, 0.9)) >= 0, 'amplified > normal');
  chk(pts.offsetSpline.min() < 0 && pts.offsetSpline.max() > 0.4 && pts.factorSpline.max() >= 6.25 && ptsA.offsetSpline.max() > pts.offsetSpline.max(), 'surface spline extremes ' + pts.offsetSpline.max() + ' ' + pts.factorSpline.max() + ' ' + ptsA.factorSpline.max());
  chk(pts.getFactor(np(-0.19, 0, 0)) === fr(3.95), 'factor knot 3.95');
  chk(Math.abs(ptsA.offsetSpline.max() - 2 * pts.offsetSpline.max()) < 1e-5, 'offset amplifier doubles');
  const am = x => 1.25 - 6.25 / (x + 5);
  chk(Math.abs(ptsA.factorSpline.apply(np(0.06, -0.6, 0)) - (am(6.3) + am(4.69)) / 2) < 1e-5 && Math.abs(pts.factorSpline.apply(np(0.06, -0.6, 0)) - (6.3 + 4.69) / 2) < 1e-5, 'factor amplifier');
  const VC = B.VanillaTerrainParametersCreator;
  chk(VC.createEndParameters().getFactor(np(0, 0, 0)) === 1 && VC.createNetherParameters().getOffset(np(0, 0, 0)) === fr(-0.50375) && VC.createCavesParameters().getPeak(np(0, 0, 0)) === 0, 'creator constants');
  const OW = B.OverworldBiomeCreator;
  chk(OW.getSkyColor(0.8) === 7907327 && OW.getSkyColor(2) === 7254527 && OW.getSkyColor(0.5) === 8103167 && OW.getSkyColor(0) === 8364543 && OW.getSkyColor(0.25) === 8233983, 'sky colors vs wiki');
  const pl = OW.createPlains(false, false, false), sn = OW.createPlains(false, true, false), sw = OW.createSwamp(), bd = OW.createBadlands(false);
  chk(pl.temperature === Math.fround(0.8) && pl.downfall === Math.fround(0.4) && pl.precipitation === 'rain' && sn.temperature === 0 && sn.precipitation === 'snow' && sn.category === 'icy', 'plains/snowy');
  chk(sw.effects.getWaterColor() === 6388580 && sw.effects.getWaterFogColor() === 2302743 && sw.effects.getFoliageColor() === 6975545 && sw.effects.getGrassColorModifier() === B.BiomeEffects.GrassColorModifier.swamp, 'swamp effects');
  chk(bd.effects.getGrassColor() === 9470285 && bd.effects.getFoliageColor() === 10387789 && OW.createDarkForest().effects.getGrassColorModifier().name === 'dark_forest', 'badlands/dark forest');
  const fo = OW.createFrozenOcean(false), bb = BB.build();
  chk(fo.temperatureModifier === 'frozen' && fo.effects.getWaterColor() === 3750089 && OW.createTaiga(true).temperature === -0.5 && OW.createColdOcean(false).effects.getWaterColor() === 4020182 && OW.createMeadow().effects.getWaterColor() === 937679 && OW.createFrozenPeaks().temperature === Math.fround(-0.7), 'ocean/taiga/meadow');
  chk(OW.createBeach(true, false).temperature === Math.fround(0.05) && OW.createBeach(false, true).temperature === Math.fround(0.2) && OW.createBeach(false, false).downfall === Math.fround(0.4), 'beach');
  chk(bb.field_9451.temperature === Math.fround(0.8) && bb.field_9473.category === 'none' && bb.field_9418.temperature === 0.5 && Object.values(bb).filter(x => x).length === 56, 'builtin resolves overworld+end (58 of 61; nether pending)');
  const VB = B.VanillaBiomeParameters, vbp = new VB(), VL = []; vbp.writeVanillaBiomeParameters(x => VL.push(x));
  chk(VL.length === 7578 && VL[0][1] === 'field_9462' && VL[VL.length - 1][1] === 'field_29218' && VL.every(x => typeof x[1] === 'string'), 'vanilla params count/order ' + VL.length);
  let hs = 2166136261; for (const [c, k] of VL) for (const t of (k + '|' + [c.temperature, c.humidity, c.continentalness, c.erosion, c.depth, c.weirdness].map(r => r.min + ',' + r.max).join('|') + '|' + c.offset)) hs = Math.imul(hs ^ t.charCodeAt(0), 16777619) >>> 0;
  chk(hs === 4152114340, 'full parameter list digest ' + hs);
  chk(VL.filter(x => x[1] === 'field_28107').length === 1 && VL[1][0].depth.min === 10000 && VL[0][0].continentalness.min === -12000 && VL[VL.length - 1][0].depth.max === 9000, 'ocean/cave hypercubes');
  const nz = M.createNoiseValuePoint(0, 0, -1.1, 0, 0, 0), VE = new M.Entries(VL.map(x => [x[0], x[1]]));
  chk(VE.get(nz) === 'field_9462' && VE.get(M.createNoiseValuePoint(0, 0, -0.8, 0, 0, 0)) === 'field_9446' && VE.get(M.createNoiseValuePoint(0.9, 0, -0.8, 0, 0, 0)) === 'field_9408', 'tree lookup mushroom/deep ocean');
  chk(VE.get(M.createNoiseValuePoint(0, 0, 0.5, 0, 0, 0)) === 'field_9438' && VE.get(M.createNoiseValuePoint(0, 0, 0.5, 0, 0, 0.5)) === 'field_9409' && VE.get(M.createNoiseValuePoint(-0.9, 0, 0.5, 0, 0, 0)) === 'field_9463', 'tree lookup plains');
  chk(vbp.getSpawnSuitabilityNoises().length === 2 && VB.getWeirdnessDescription(-1) === 'Valley' && VB.getWeirdnessDescription(0) === 'Mid' && VB.getWeirdnessDescription(1) === 'Peak' && vbp.getContinentalnessDescription(-1.1) === 'Mushroom fields' && vbp.getContinentalnessDescription(0.9) === 'Far inland' && vbp.getErosionDescription(0.5) === '5' && vbp.getTemperatureDescription(5) === '?', 'descriptions');
  chk(vbp.getBiomeOrWindsweptSavanna(2, 1, PR.of(0.1, 0.2)) === 'field_35116' && vbp.getBiomeOrWindsweptSavanna(3, 1, PR.of(0.1, 0.2), 'x') === 'field_35114' && vbp.getBiomeOrWindsweptSavanna(3, 1, PR.of(-0.2, -0.1), 'x') === 'x' && vbp.getPeakBiome(1, 0, PR.of(-0.2, -0.1)) === 'field_34474' && vbp.getBadlandsBiome(1, PR.of(0.1, 0.2)) === 'field_9415' && vbp.getShoreBiome(0, 0) === 'field_9478', 'selectors');
  // #11770 wiring: overworld source (7578 vanilla entries) answers through a sampler; tree agrees with linear scan.
  { const c = (v) => ({ sample: () => v }), S = B.createOverworldBiomeSource();
    const sm = (t, h, co, e, w) => new B.MultiNoiseUtil.MultiNoiseSampler(c(t), c(h), c(co), c(e), c(0), c(w));
    chk(S.entries.entries.length === 7578, 'source entries');
    chk(S.getBiome(0, 16, 0, sm(0, 0, 0.3, 0, 0)) === 'field_9438', 'inland biome');
    chk(S.getBiome(0, 16, 0, sm(-0.9, 0, -1.1, 0, 0)) === 'field_9462', 'deep ocean biome');
    const p = sm(0.2, -0.3, 0.1, 0.5, 0.4).sample(0, 16, 0);
    chk(S.entries.get(p) === S.entries.getLinear(p), 'tree==linear');
    const sx = new B.MultiNoiseUtil.MultiNoiseSampler(c(0), c(0), { sample: (x) => (x > 0 ? 0.5 : -1.1) }, c(0), c(0), c(0));
    const a = S.getBiome(400, 16, 0, sx), b = S.getBiome(0, 16, 400, sx);
    chk(a === S.entries.get(sx.sample(400, 16, 0)) && a !== b, 'getBiome axis order'); }
  return f;
}
const base = scenario(load(src));
let fail = base.length ? base : [];
const breaks = [
  ['return this.entries.get(sampler.sample(qx, qy, qz));', 'return this.entries.get(sampler.sample(qz, qy, qx));'],
  ["['field_9451', 'OverworldBiomeCreator', 'createPlains', [false, false, false]]", "['field_9451', 'OverworldBiomeCreator', 'createPlains', [true, false, false]]"],
  ["['field_9465', 'TheEndBiomeCreator', 'createEndBarrens', []]", "['field_9465', 'TheEndBiomeCreator', 'createEndMidlands', []]"],
  ["getDefaultBiomeKey: function () { return 'field_9451'; }", "getDefaultBiomeKey: function () { return 'field_9455'; }"],
  ['return v >> 2; }, method_39920', 'return v >>> 2; }, method_39920'],
  ['6364136223846793005n + 1442695040888963407n', '6364136223846793005n + 1442695040888963406n'],
  ['(x >> this.gridSize) + (z >> this.gridSize)', '(x >> this.gridSize) - (z >> this.gridSize)'],
  ['var d1 = lo - this.max, d2 = this.min - hi;', 'var d1 = lo - this.max, d2 = hi - this.min;'],
  ['if (best > rd) { best = rd; bn = r; }', 'if (best < rd) { best = rd; bn = r; }'],
  ['sq(hc.offset)', '0'],
  ['Math.max(d2, 0)', 'Math.max(d2, 1)'],
  ['[[2048, 512], [512, 32]]', '[[512, 512], [512, 32]]'],
  ['n < -0.1 ? 5011004 : 6975545', 'n < -0.1 ? 6975545 : 5011004'],
  ['this.o[need[i][0]] === undefined', 'false'],
  ['waterFogColor(329011)', 'waterFogColor(329012)'],
  ['field_13178, ','field_13178, '].slice(0,0).concat(["['field_13178', 'CHORUS_PLANT']", "['field_13178', 'CHORUS_PLANT2']"]),
  ['(c & 16711422) + 2634762', '(c & 16711422) + 2634764'],
  ['return Math.trunc(Math.fround(Math.fround(f) * 10000))', 'return Math.round(Math.fround(f) * 10000)'],
  ['.add(-1.02, -0.2222, 0)', '.add(-1.02, -0.2223, 0)'],
  ['0.62222224 - F(x * 0.05)', '0.62222224 - F(x * 0.06)'],
  ['case 3: r = p; g = q; b = v;', 'case 3: r = p; g = v; b = q;'],
  ["water: 6388580, waterFog: 2302743", "water: 6388580, waterFog: 2302744"],
  ["ovBiome('none', 'mesa', 2, 0, { foliage: 10387789", "ovBiome('none', 'mesa', 2, 0, { foliage: 10387788"],
  ["snowy ? 'snow' : 'rain', 'beach', snowy ? 0.05", "snowy ? 'snow' : 'rain', 'beach', snowy ? 0.06"],
  ["b.temperatureModifier = 'frozen'", "b.temperatureModifier = 'none'"],
  ['.add(-0.19, 3.95, 0)', '.add(-0.19, 3.5, 0)'],
  ['return x < 0 ? x : F(x * 2);', 'return x < 0 ? x : F(x * 3);'],
  ['F(1.25 - F(6.25 / F(x + 5)))', 'F(1.25 - F(6.25 / F(x + 4)))'],
  ['if (i < 0) return F(this.vals[0]', 'if (i <= 0) return F(this.vals[0]'],
  ['loc <= this.L[this.L.length - 1]', 'loc < this.L[this.L.length - 1]'],
  ['F(F(-F(F(Math.abs(F(Math.abs(w) - F(0.6666667))))', 'F(F(F(F(Math.abs(F(Math.abs(w) - F(0.6666667))))'],
  ['createEndParameters: function () { return new VanillaTerrainParameters(new Fixed(0), new Fixed(1)', 'createEndParameters: function () { return new VanillaTerrainParameters(new Fixed(0), new Fixed(0)'],
  ['this.shoreContinentalness = PR.of(-0.19, -0.11);', 'this.shoreContinentalness = PR.of(-0.19, -0.12);'],
  ["return v0 == 4 ? this.getBadlandsBiome(v1, v2)", "return v0 == 3 ? this.getBadlandsBiome(v1, v2)"],
  ["v0([M.createNoiseHypercube(v1, v2, v3, v4, PR.of(1), v5, v6), v7]);", "v0([M.createNoiseHypercube(v1, v2, v3, v4, PR.of(0), v5, v6), v7]);"],
  ["PR.of(-1, -0.45), PR.of(-0.45, -0.15)", "PR.of(-1, -0.45), PR.of(-0.45, -0.16)"],
  ["return v0 > 1 && v1 < 4 && v2.max >= 0", "return v0 > 1 && v1 < 3 && v2.max >= 0"],
  ["PR.of(0.2, 0.9), v5, v6), v7]);", "PR.of(0.2, 0.8), v5, v6), v7]);"],
  ["arguments.length > 3", "arguments.length > 4"]
];
const g = readFileSync(fileURLToPath(new URL('../src/04g_biomes.js', import.meta.url)), 'utf8');
if (!/B\.vanillaMultiNoiseSource = function[^\n]*createOverworldBiomeSource/.test(g)) { console.log('FAIL 04g entry point missing'); process.exit(1); }
let caught = 0;
for (const [a, b] of breaks) {
  if (!src.includes(a)) { console.log('FAIL break target missing: ' + a); process.exit(1); }
  let r; try { r = scenario(load(src.replace(a, b))); } catch (e) { r = ['threw']; }
  if (r.length) caught++; else fail.push('break not caught: ' + a);
}
if (fail.length) { console.log('FAIL', fail.join('; ')); process.exit(1); }
console.log('biomeclasses11770check: ok, ' + caught + ' breaks caught');
