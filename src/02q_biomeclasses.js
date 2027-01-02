// NS.BiomeClasses: net/minecraft/world/biome/source ports (#11770), from .decomp. Cited: BiomeCoords SeedMixer BiomeSupplier
// CheckerboardBiomeSource util/MultiNoiseUtil (ParameterRange, NoiseHypercube, NoiseValuePoint, Entries, SearchTree, FittestPositionFinder,
// MultiNoiseSampler). Noise longs are plain Numbers (max |value| ~4e4, squared sums < 2^53); SeedMixer is BigInt (64-bit wrap).
(function (NS) {
  'use strict';
  var B = NS.BiomeClasses = {};
  var M64 = (1n << 64n) - 1n;
  var BC = B.BiomeCoords = {
    fromBlock: function (v) { return v >> 2; }, method_39920: function (v) { return v & 3; }, toBlock: function (v) { return v << 2; },
    fromChunk: function (v) { return v << 2; }, toChunk: function (v) { return v >> 2; }
  };
  B.SeedMixer = {
    mixSeed: function (a, b) {
      a = BigInt(a); b = BigInt(b);
      a = (a * ((a * 6364136223846793005n + 1442695040888963407n) & M64)) & M64;
      return BigInt.asIntN(64, a + b);
    }
  };
  // BiomeSupplier is an interface: getBiome(x,y,z,sampler). A function or {getBiome} both satisfy it.
  B.BiomeSupplier = { of: function (f) { return typeof f === 'function' ? { getBiome: f } : f; } };
  function floorMod(a, b) { return ((a % b) + b) % b; }
  B.CheckerboardBiomeSource = function (biomes, scale) {
    this.biomeArray = biomes; this.gridSize = scale + 2; this.scale = scale;
  };
  B.CheckerboardBiomeSource.prototype.withSeed = function () { return this; };
  B.CheckerboardBiomeSource.prototype.getBiome = function (x, y, z) {
    return this.biomeArray[floorMod((x >> this.gridSize) + (z >> this.gridSize), this.biomeArray.length)];
  };

  // ---- MultiNoiseUtil
  var M = B.MultiNoiseUtil = {};
  function jlong(f) { return Math.trunc(Math.fround(Math.fround(f) * 10000)); }
  M.method_38665 = jlong; // (long)(f * 10000.0F), float multiply
  M.method_38666 = function (l) { return Math.fround(Math.fround(l) / Math.fround(10000)); };
  function sq(v) { return v * v; }
  function PR(min, max) { this.min = min; this.max = max; }
  PR.of = function (a, b) {
    if (b === undefined) b = a;
    if (a > b) throw new Error('min > max: ' + a + ' ' + b);
    return new PR(jlong(a), jlong(b));
  };
  PR.combineRanges = function (a, b) { if (a.min > b.max) throw new Error('min > max'); return new PR(a.min, b.max); };
  PR.prototype.toString = function () { return this.min === this.max ? '' + this.min : '[' + this.min + '-' + this.max + ']'; };
  PR.prototype.getDistance = function (o) {
    var lo, hi;
    if (typeof o === 'object') { lo = o.min; hi = o.max; } else { lo = hi = o; }
    var d1 = lo - this.max, d2 = this.min - hi;
    return d1 > 0 ? d1 : Math.max(d2, 0);
  };
  PR.prototype.combine = function (o) { return o == null ? this : new PR(Math.min(this.min, o.min), Math.max(this.max, o.max)); };
  M.ParameterRange = PR;
  M.createNoiseValuePoint = function (t, h, c, e, d, w) {
    return { temperatureNoise: jlong(t), humidityNoise: jlong(h), continentalnessNoise: jlong(c), erosionNoise: jlong(e), depth: jlong(d), weirdnessNoise: jlong(w) };
  };
  M.noiseValueList = function (p) { return [p.temperatureNoise, p.humidityNoise, p.continentalnessNoise, p.erosionNoise, p.depth, p.weirdnessNoise, 0]; };
  function isR(x) { return x instanceof PR; }
  M.createNoiseHypercube = function (t, h, c, e, d, w, off) {
    var r = function (x) { return isR(x) ? x : PR.of(x); };
    return { temperature: r(t), humidity: r(h), continentalness: r(c), erosion: r(e), depth: r(d), weirdness: r(w), offset: jlong(off) };
  };
  M.getSquaredDistance = function (hc, p) {
    return sq(hc.temperature.getDistance(p.temperatureNoise)) + sq(hc.humidity.getDistance(p.humidityNoise)) +
      sq(hc.continentalness.getDistance(p.continentalnessNoise)) + sq(hc.erosion.getDistance(p.erosionNoise)) +
      sq(hc.depth.getDistance(p.depth)) + sq(hc.weirdness.getDistance(p.weirdnessNoise)) + sq(hc.offset);
  };
  M.getParameters = function (hc) {
    return [hc.temperature, hc.humidity, hc.continentalness, hc.erosion, hc.depth, hc.weirdness, new PR(hc.offset, hc.offset)];
  };
  // Java long division truncates toward zero
  function ldiv2(v) { return Math.trunc(v / 2); }
  function mid(r) { return ldiv2(r.min + r.max); }

  function Leaf(hc, value) { this.parameters = M.getParameters(hc); this.value = value; this.isLeaf = true; }
  function Branch(a, b) {
    if (b === undefined) { b = a; a = enclosing(b); }
    this.parameters = a; this.subTree = b.slice(); this.isLeaf = false;
  }
  function enclosing(nodes) {
    if (!nodes.length) throw new Error('SubTree needs at least one child');
    var out = [null, null, null, null, null, null, null];
    nodes.forEach(function (n) { for (var i = 0; i < 7; i++) out[i] = n.parameters[i].combine(out[i]); });
    return out;
  }
  function nodeDist(n, p) { var s = 0; for (var i = 0; i < 7; i++) s += sq(n.parameters[i].getDistance(p[i])); return s; }
  function result(node, p, prev, dist) {
    if (node.isLeaf) return node;
    var best = prev == null ? Infinity : dist(prev, p), bn = prev;
    for (var i = 0; i < node.subTree.length; i++) {
      var c = node.subTree[i], d = dist(c, p);
      if (best > d) {
        var r = result(c, p, bn, dist), rd = c === r ? d : dist(r, p);
        if (best > rd) { best = rd; bn = r; }
      }
    }
    return bn;
  }
  function cmp(i, abs) { return function (a, b) { var x = mid(a.parameters[i]), y = mid(b.parameters[i]); if (abs) { x = Math.abs(x); y = Math.abs(y); } return x - y; }; }
  function sortTree(list, dims, i, abs) {
    var cs = []; for (var k = 0; k < dims; k++) cs.push(cmp((i + k) % dims, abs));
    list.sort(function (a, b) { for (var k = 0; k < cs.length; k++) { var r = cs[k](a, b); if (r) return r; } return 0; });
  }
  function batched(list) {
    var out = [], cur = [], n = Math.trunc(Math.pow(10, Math.floor(Math.log(list.length - 0.01) / Math.log(10))));
    list.forEach(function (x) { cur.push(x); if (cur.length >= n) { out.push(new Branch(cur)); cur = []; } });
    if (cur.length) out.push(new Branch(cur));
    return out;
  }
  function rangeLenSum(ps) { var s = 0; ps.forEach(function (r) { s += Math.abs(r.max - r.min); }); return s; }
  function createNode(dims, list) {
    if (!list.length) throw new Error('Need at least one child to build a node');
    if (list.length === 1) return list[0];
    if (list.length <= 10) {
      var key = function (n) { var s = 0; for (var i = 0; i < dims; i++) s += Math.abs(mid(n.parameters[i])); return s; };
      list.sort(function (a, b) { return key(a) - key(b); });
      return new Branch(list);
    }
    var bestSum = Infinity, bestDim = -1, bestL = null;
    for (var d = 0; d < dims; d++) {
      sortTree(list, dims, d, false);
      var l = batched(list), s = 0;
      l.forEach(function (b) { s += rangeLenSum(b.parameters); });
      if (bestSum > s) { bestSum = s; bestDim = d; bestL = l; }
    }
    sortTree(bestL, dims, bestDim, true);
    return new Branch(bestL.map(function (b) { return createNode(dims, b.subTree); }));
  }
  M.SearchTree = {
    create: function (entries) {
      if (!entries.length) throw new Error('Need at least one value to build the search tree.');
      var n = M.getParameters(entries[0][0]).length;
      if (n !== 7) throw new Error('Expecting parameter space to be 7, got ' + n);
      return { first: createNode(n, entries.map(function (e) { return new Leaf(e[0], e[1]); })), prev: null,
        get: function (p, dist) { var r = result(this.first, M.noiseValueList(p), this.prev, dist || nodeDist); this.prev = r; return r.value; } };
    }
  };
  // Entries: [[hypercube, value], ...]. getLinear is method_39530 (the reference scan).
  M.Entries = function (entries) { this.entries = entries; this.tree = M.SearchTree.create(entries); };
  M.Entries.prototype.get = function (p) { return this.tree.get(p); };
  M.Entries.prototype.getLinear = function (p) {
    var best = M.getSquaredDistance(this.entries[0][0], p), v = this.entries[0][1];
    for (var i = 1; i < this.entries.length; i++) { var d = M.getSquaredDistance(this.entries[i][0], p); if (d < best) { best = d; v = this.entries[i][1]; } }
    return v;
  };
  // MultiNoiseSampler: six density functions ({sample(x,y,z)}) + spawn targets.
  M.MultiNoiseSampler = function (t, h, c, e, d, w, spawnTarget) { this.f = [t, h, c, e, d, w]; this.spawnTarget = spawnTarget || []; };
  M.MultiNoiseSampler.prototype.sample = function (qx, qy, qz) {
    var x = BC.toBlock(qx), y = BC.toBlock(qy), z = BC.toBlock(qz), f = this.f, v = [];
    for (var i = 0; i < 6; i++) v.push(f[i].sample(x, y, z));
    return M.createNoiseValuePoint(v[0], v[1], v[2], v[3], v[4], v[5]);
  };
  M.MultiNoiseSampler.prototype.findBestSpawnPosition = function () {
    return this.spawnTarget.length ? M.findFittestPosition(this.spawnTarget, this) : { x: 0, y: 0, z: 0 };
  };
  function fitness(list, sampler, x, z) {
    var s = Math.pow((x * x + z * z) / 6250000, 2), l = Math.trunc(Math.fround(10000 * 10000) * s);
    var p = sampler.sample(BC.fromBlock(x), 0, BC.fromBlock(z));
    var q = { temperatureNoise: p.temperatureNoise, humidityNoise: p.humidityNoise, continentalnessNoise: p.continentalnessNoise, erosionNoise: p.erosionNoise, depth: 0, weirdnessNoise: p.weirdnessNoise };
    var m = Infinity; list.forEach(function (h) { m = Math.min(m, M.getSquaredDistance(h, q)); });
    return { x: x, y: 0, z: z, fitness: l + m };
  }
  M.findFittestPosition = function (list, sampler) {
    var best = fitness(list, sampler, 0, 0);
    [[2048, 512], [512, 32]].forEach(function (pr) {
      var a = 0, r = Math.fround(pr[1]), max = pr[0], step = pr[1], loc = best;
      while (r <= max) {
        var x = loc.x + Math.trunc(Math.sin(a) * r), z = loc.z + Math.trunc(Math.cos(a) * r), c = fitness(list, sampler, x, z);
        if (c.fitness < best.fitness) best = c;
        a = Math.fround(a + Math.fround(step / r));
        if (a > Math.PI * 2) { a = 0; r += step; }
      }
    });
    return { x: best.x, y: best.y, z: best.z };
  };

  // ---- BiomeEffects (net/minecraft/world/biome/BiomeEffects; codec omitted). Optionals are null when absent.
  // Biome.FOLIAGE_NOISE is an OctaveSimplexNoiseSampler(LocalRandom(2345), 0..0); the swamp modifier calls its sample(x,y,false).
  var GCM = {
    none: { name: 'none', getModifiedGrassColor: function (x, z, c) { return c; } },
    dark_forest: { name: 'dark_forest', getModifiedGrassColor: function (x, z, c) { return ((c & 16711422) + 2634762) >> 1; } },
    swamp: { name: 'swamp', getModifiedGrassColor: function (x, z, c) {
      var n = B.BiomeEffects.foliageNoise.sample(x * 0.0225, z * 0.0225, false); return n < -0.1 ? 5011004 : 6975545; } }
  };
  var FIELDS = ['fogColor', 'waterColor', 'waterFogColor', 'skyColor', 'foliageColor', 'grassColor', 'grassColorModifier', 'particleConfig', 'loopSound', 'moodSound', 'additionsSound', 'music'];
  function BiomeEffects(o) { for (var i = 0; i < FIELDS.length; i++) this[FIELDS[i]] = o[FIELDS[i]]; }
  FIELDS.forEach(function (f) { BiomeEffects.prototype['get' + f[0].toUpperCase() + f.slice(1)] = function () { return this[f]; }; });
  BiomeEffects.GrassColorModifier = GCM;
  BiomeEffects.GrassColorModifier.byName = function (n) { return Object.prototype.hasOwnProperty.call(GCM, n) && n !== 'byName' ? GCM[n] : undefined; };
  BiomeEffects.foliageNoise = null;
  BiomeEffects.Builder = function () { this.o = { foliageColor: null, grassColor: null, grassColorModifier: GCM.none, particleConfig: null, loopSound: null, moodSound: null, additionsSound: null, music: null }; };
  FIELDS.forEach(function (f) {
    BiomeEffects.Builder.prototype[f === 'music' ? 'music' : f] = function (v) { this.o[f] = v == null ? null : v; return this; };
  });
  BiomeEffects.Builder.prototype.build = function () {
    var need = [['fogColor', 'fog'], ['waterColor', 'water'], ['waterFogColor', 'water fog'], ['skyColor', 'sky']];
    for (var i = 0; i < need.length; i++) if (this.o[need[i][0]] === undefined) throw new Error("Missing '" + need[i][1] + "' color.");
    return new BiomeEffects(this.o);
  };
  B.BiomeEffects = BiomeEffects;
  // ---- TheEndBiomeCreator (net/minecraft/world/biome/TheEndBiomeCreator). No Biome class exists here, so each creator returns a
  // plain descriptor: precipitation/category/temperature/downfall/effects + feature steps by GenerationStep ordinal (field_13173=SURFACE_STRUCTURES 3? see names: 13173 -> 'step', kept as names).
  function endBiome(features) {
    return { precipitation: 'none', category: 'the_end', temperature: 0.5, downfall: 0.5, mobs: 'end',
      effects: new BiomeEffects.Builder().waterColor(4159204).waterFogColor(329011).fogColor(10518688).skyColor(0).moodSound('cave').build(),
      features: features };
  }
  B.TheEndBiomeCreator = {
    createEndBarrens: function () { return endBiome([]); },
    createTheEnd: function () { return endBiome([['field_13173', 'END_SPIKE']]); },
    createEndMidlands: function () { return endBiome([]); },
    createEndHighlands: function () { return endBiome([['field_13173', 'END_GATEWAY_RETURN'], ['field_13178', 'CHORUS_PLANT']]); },
    createSmallEndIslands: function () { return endBiome([['field_13174', 'END_ISLAND_DECORATED']]); }
  };
  // ---- Spline (net/minecraft/util/math/Spline; codec/debug strings omitted) + VanillaTerrainParameters(+Creator). All float math is
  // Math.fround'd per operation to match Java float. A ToFloatFunction is a plain JS function; a Spline has apply/min/max.
  var F = Math.fround;
  function flerp(t, a, b) { return F(a + F(t * F(b - a))); }
  function Fixed(v) { this.value = F(v); }
  Fixed.prototype.apply = function () { return this.value; };
  Fixed.prototype.min = function () { return this.value; };
  Fixed.prototype.max = function () { return this.value; };
  function Impl(loc, locs, vals, ders) {
    if (locs.length !== vals.length || locs.length !== ders.length) throw new Error('All lengths must be equal, got: ' + locs.length + ' ' + vals.length + ' ' + ders.length);
    this.locationFunction = loc; this.locs = locs; this.vals = vals; this.ders = ders;
  }
  Impl.prototype.apply = function (c) {
    var x = this.locationFunction(c), L = this.locs, n = L.length, lo = 0, hi = n;
    while (lo < hi) { var m = (lo + hi) >>> 1; if (x < L[m]) hi = m; else lo = m + 1; }   // MathHelper.binarySearch: first index with pred true
    var i = lo - 1, last = n - 1;
    if (i < 0) return F(this.vals[0].apply(c) + F(this.ders[0] * F(x - L[0])));
    if (i === last) return F(this.vals[last].apply(c) + F(this.ders[last] * F(x - L[last])));
    var a = L[i], b = L[i + 1], t = F(F(x - a) / F(b - a));
    var v0 = this.vals[i].apply(c), v1 = this.vals[i + 1].apply(c), d0 = this.ders[i], d1 = this.ders[i + 1];
    var k0 = F(F(d0 * F(b - a)) - F(v1 - v0)), k1 = F(F(-d1 * F(b - a)) + F(v1 - v0));
    return F(flerp(t, v0, v1) + F(F(t * F(1 - t)) * flerp(t, k0, k1)));
  };
  Impl.prototype.min = function () { var r = Infinity; for (var i = 0; i < this.vals.length; i++) r = Math.min(r, this.vals[i].min()); return F(r); };
  Impl.prototype.max = function () { var r = -Infinity; for (var i = 0; i < this.vals.length; i++) r = Math.max(r, this.vals[i].max()); return F(r); };
  function SplineBuilder(loc, amp) { this.loc = loc; this.amp = amp || function (x) { return x; }; this.L = []; this.V = []; this.D = []; }
  SplineBuilder.prototype.add = function (loc, val, der) {
    loc = F(loc);
    if (this.L.length && loc <= this.L[this.L.length - 1]) throw new Error('Please register points in ascending order');
    if (typeof val === 'number') val = new Fixed(this.amp(F(val)));
    this.L.push(loc); this.V.push(val); this.D.push(F(der)); return this;
  };
  SplineBuilder.prototype.build = function () {
    if (!this.L.length) throw new Error('No elements added');
    return new Impl(this.loc, this.L.slice(), this.V.slice(), this.D.slice());
  };
  var Spline = B.Spline = { Fixed: Fixed, Implementation: Impl, Builder: SplineBuilder,
    fixedFloatFunction: function (v) { return new Fixed(v); },
    builder: function (loc, amp) { return new SplineBuilder(loc, amp); } };

  var CONT = function (p) { return p.continentalnessNoise; }, ERO = function (p) { return p.erosionNoise; },
      WEI = function (p) { return p.weirdnessNoise; }, RID = function (p) { return p.normalizedWeirdness; };
  var ID = function (x) { return x; };
  var ampOff = function (x) { return x < 0 ? x : F(x * 2); };
  var ampFac = function (x) { return F(1.25 - F(6.25 / F(x + 5))); };
  var ampJag = function (x) { return F(x * 2); };
  function normW(w) { return F(F(-F(F(Math.abs(F(Math.abs(w) - F(0.6666667)))) - F(0.33333334))) * 3); }
  function spl(loc, amp) { return Spline.builder(loc, amp); }
  function flatOffset(a, b, c, d, e, g, amp) {
    a = F(a); b = F(b); c = F(c); d = F(d); e = F(e);
    var s7 = F(Math.max(F(0.5 * F(b - a)), g)), s8 = F(5 * F(c - b));
    return spl(RID, amp).add(-1, a, s7).add(-0.4, b, F(Math.min(s7, s8))).add(0, c, s8)
      .add(0.4, d, F(2 * F(d - c))).add(1, e, F(0.7 * F(e - d))).build();
  }
  function slope(y0, y1, x0, x1) { return F(F(y1 - y0) / F(x1 - x0)); }
  function offsetValue(x, p, q) {
    var a = F(1 - F(F(1 - p) * 0.5)), b = F(0.5 * F(1 - p)), c = F(F(x + F(1.17)) * F(0.46082947)), d = F(F(c * a) - b);
    return x < q ? F(Math.max(d, F(-0.2222))) : F(Math.max(d, 0));
  }
  function m38217(p) { var a = F(1 - F(F(1 - p) * 0.5)), b = F(0.5 * F(1 - p)); return F(F(b / F(F(0.46082947) * a)) - F(1.17)); }
  function m38219(p, flag, amp) {
    var b = spl(RID, amp), q = F(-0.7), v1 = offsetValue(-1, p, q), v2 = offsetValue(1, p, q), k = m38217(p);
    if (F(-0.65) < k && k < 1) {
      var v3 = offsetValue(F(-0.65), p, q), v4 = offsetValue(F(-0.75), p, q), s = slope(v1, v4, -1, F(-0.75));
      b.add(-1, v1, s); b.add(-0.75, v4, 0); b.add(-0.65, v3, 0);
      var v5 = offsetValue(k, p, q), s2 = slope(v5, v2, k, 1);
      b.add(F(k - F(0.01)), v5, 0); b.add(k, v5, s2); b.add(1, v2, s2);
    } else {
      var s3 = slope(v1, v2, -1, 1);
      if (flag) { b.add(-1, F(Math.max(F(0.2), v1)), 0); b.add(0, flerp(0.5, v1, v2), s3); } else b.add(-1, v1, s3);
      b.add(1, v2, s3);
    }
    return b.build();
  }
  function landSpline(p0, p1, p2, p3, p4, p5, f6, f7, amp) {
    var s12 = m38219(flerp(p3, F(0.6), F(1.5)), f7, amp), s13 = m38219(flerp(p3, F(0.6), 1), f7, amp), s14 = m38219(p3, f7, amp);
    var s15 = flatOffset(F(p0 - F(0.15)), F(0.5 * p3), F(flerp(0.5, 0.5, 0.5) * p3), F(0.5 * p3), F(F(0.6) * p3), 0.5, amp);
    var s16 = flatOffset(p0, F(p4 * p3), F(p1 * p3), F(0.5 * p3), F(F(0.6) * p3), 0.5, amp);
    var s17 = flatOffset(p0, p4, p4, p1, p2, 0.5, amp), s18 = flatOffset(p0, p4, p4, p1, p2, 0.5, amp);
    var s19 = spl(RID, amp).add(-1, p0, 0).add(-0.4, s17, 0).add(0, F(p2 + F(0.07)), 0).build();
    var s20 = flatOffset(-0.02, p5, p5, p1, p2, 0, amp);
    var b = spl(ERO, amp).add(-0.85, s12, 0).add(-0.7, s13, 0).add(-0.4, s14, 0).add(-0.35, s15, 0).add(-0.1, s16, 0).add(0.2, s17, 0);
    if (f6) b.add(0.4, s18, 0).add(0.45, s19, 0).add(0.55, s19, 0).add(0.58, s18, 0);
    b.add(0.7, s20, 0);
    return b.build();
  }
  function erosionFactor(p0, flag, amp) {
    var s3 = spl(WEI, amp).add(-0.2, 6.3, 0).add(0.2, p0, 0).build();
    var b = spl(ERO, amp).add(-0.6, s3, 0)
      .add(-0.5, spl(WEI, amp).add(-0.05, 6.3, 0).add(0.05, 2.67, 0).build(), 0).add(-0.35, s3, 0).add(-0.25, s3, 0)
      .add(-0.1, spl(WEI, amp).add(-0.05, 2.67, 0).add(0.05, 6.3, 0).build(), 0).add(0.03, s3, 0);
    if (flag) {
      var s5 = spl(WEI, amp).add(0, p0, 0).add(0.1, 0.625, 0).build(), s6 = spl(RID, amp).add(-0.9, p0, 0).add(-0.69, s5, 0).build();
      b.add(0.35, p0, 0).add(0.45, s6, 0).add(0.55, s6, 0).add(0.62, p0, 0);
    } else {
      var s7 = spl(RID, amp).add(-0.7, s3, 0).add(-0.15, 1.37, 0).build(), s8 = spl(RID, amp).add(0.45, s3, 0).add(0.7, 1.56, 0).build();
      b.add(0.05, s8, 0).add(0.4, s8, 0).add(0.45, s7, 0).add(0.55, s7, 0).add(0.58, p0, 0);
    }
    return b.build();
  }
  function m38857(p, amp) { return spl(WEI, amp).add(-0.01, F(F(0.63) * p), 0).add(0.01, F(F(0.3) * p), 0).build(); }
  function m38855(p0, p1, amp) {
    var a = normW(F(0.4)), c = normW(F(0.56666666)), m = F(F(a + c) / 2), b = spl(RID, amp);
    b.add(a, 0, 0);
    b.add(m, p1 > 0 ? m38857(p1, amp) : 0, 0);
    b.add(1, p0 > 0 ? m38857(p0, amp) : 0, 0);
    return b.build();
  }
  function m38856(p0, p1, p2, p3, amp) {
    var s6 = m38855(p0, p2, amp), s7 = m38855(p1, p3, amp);
    return spl(ERO, amp).add(-1, s6, 0).add(-0.78, s7, 0).add(-0.5775, s7, 0).add(-0.375, 0, 0).build();
  }
  function VanillaTerrainParameters(offset, factor, peak) { this.offsetSpline = offset; this.factorSpline = factor; this.peakSpline = peak; }
  VanillaTerrainParameters.prototype.getOffset = function (p) { return F(this.offsetSpline.apply(p) + F(-0.50375)); };
  VanillaTerrainParameters.prototype.getFactor = function (p) { return this.factorSpline.apply(p); };
  VanillaTerrainParameters.prototype.getPeak = function (p) { return this.peakSpline.apply(p); };
  VanillaTerrainParameters.getNormalizedWeirdness = normW;
  VanillaTerrainParameters.createNoisePoint = function (c, e, w) { return { continentalnessNoise: F(c), erosionNoise: F(e), normalizedWeirdness: normW(F(w)), weirdnessNoise: F(w) }; };
  VanillaTerrainParameters.createSurfaceParameters = function (b) {
    var a1 = b ? ampOff : ID, a2 = b ? ampFac : ID, a3 = b ? ampJag : ID;
    var s4 = landSpline(-0.15, 0, 0, 0.1, 0, -0.03, false, false, a1), s5 = landSpline(-0.1, 0.03, 0.1, 0.1, 0.01, -0.03, false, false, a1);
    var s6 = landSpline(-0.1, 0.03, 0.1, 0.7, 0.01, -0.03, true, true, a1), s7 = landSpline(-0.05, 0.03, 0.1, 1.0, 0.01, 0.01, true, true, a1);
    var s12 = spl(CONT, a1).add(-1.1, 0.044, 0).add(-1.02, -0.2222, 0).add(-0.51, -0.2222, 0).add(-0.44, -0.12, 0).add(-0.18, -0.12, 0)
      .add(-0.16, s4, 0).add(-0.15, s4, 0).add(-0.1, s5, 0).add(0.25, s6, 0).add(1, s7, 0).build();
    var s13 = spl(CONT, ID).add(-0.19, 3.95, 0).add(-0.15, erosionFactor(F(6.25), true, ID), 0).add(-0.1, erosionFactor(F(5.47), true, a2), 0)
      .add(0.03, erosionFactor(F(5.08), true, a2), 0).add(0.06, erosionFactor(F(4.69), false, a2), 0).build();
    var s15 = spl(CONT, a3).add(-0.11, 0, 0).add(0.03, m38856(1, 0.5, 0, 0, a3), 0).add(0.65, m38856(1, 1, 1, 0, a3), 0).build();
    return new VanillaTerrainParameters(s12, s13, s15);
  };
  B.VanillaTerrainParameters = VanillaTerrainParameters;
  var zero3 = function () { return new VanillaTerrainParameters(new Fixed(0), new Fixed(0), new Fixed(0)); };
  B.VanillaTerrainParametersCreator = {
    createSurfaceParameters: function (b) { return VanillaTerrainParameters.createSurfaceParameters(b); },
    createCavesParameters: zero3, createFloatingIslandsParameters: zero3, createNetherParameters: zero3,
    createEndParameters: function () { return new VanillaTerrainParameters(new Fixed(0), new Fixed(1), new Fixed(0)); }
  };
  // ---- OverworldBiomeCreator (net/minecraft/world/biome/OverworldBiomeCreator): the biome-level layer (precipitation, category,
  // temperature, downfall, temperatureModifier, effects). Feature lists and spawn tables belong to DefaultBiomeFeatures/SpawnSettings
  // (not ported here) so `features`/`spawns` are null. MathHelper.hsvToRgb is float-exact.
  function hsvToRgb(h, s, v) {
    h = F(h); s = F(s); v = F(v);
    var i = Math.trunc(F(h * 6)) % 6, f = F(F(h * 6) - i);
    var p = F(v * F(1 - s)), q = F(v * F(1 - F(f * s))), t = F(v * F(1 - F(F(1 - f) * s))), r, g, b;
    switch (i) {
      case 0: r = v; g = t; b = p; break; case 1: r = q; g = v; b = p; break; case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break; case 4: r = t; g = p; b = v; break; case 5: r = v; g = p; b = q; break;
      default: throw new Error('Something went wrong when converting from HSV to RGB. Input was ' + h + ', ' + s + ', ' + v);
    }
    var c = function (x) { return Math.min(255, Math.max(0, Math.trunc(F(x * 255)))); };
    return c(r) << 16 | c(g) << 8 | c(b);
  }
  function getSkyColor(t) {
    var x = F(t / 3); x = Math.min(1, Math.max(-1, x));
    return hsvToRgb(F(0.62222224 - F(x * 0.05)), F(0.5 + F(x * 0.1)), 1);
  }
  function ovBiome(precip, cat, temp, down, o) {
    o = o || {}; temp = F(temp); down = F(down);
    var e = new BiomeEffects.Builder().waterColor(o.water === undefined ? 4159204 : o.water).waterFogColor(o.waterFog === undefined ? 329011 : o.waterFog)
      .fogColor(12638463).skyColor(getSkyColor(temp));
    if (o.foliage !== undefined) e.foliageColor(o.foliage);
    if (o.grass !== undefined) e.grassColor(o.grass);
    if (o.gcm) e.grassColorModifier(o.gcm);
    e.moodSound('cave');
    if (o.music) e.music(o.music);
    return { precipitation: precip, category: cat, temperature: temp, temperatureModifier: o.tm || 'none', downfall: down,
      effects: e.build(), features: null, spawns: null };
  }
  var GCMs = BiomeEffects.GrassColorModifier;
  var OW = B.OverworldBiomeCreator = { getSkyColor: getSkyColor, hsvToRgb: hsvToRgb,
    createOldGrowthTaiga: function (s) { return ovBiome('rain', 'taiga', s ? 0.25 : 0.3, 0.8); },
    createSparseJungle: function () { return ovBiome('rain', 'jungle', 0.95, 0.8); },
    createJungle: function () { return ovBiome('rain', 'jungle', 0.95, 0.9); },
    createNormalBambooJungle: function () { return ovBiome('rain', 'jungle', 0.95, 0.9); },
    createWindsweptHills: function () { return ovBiome('rain', 'extreme_hills', 0.2, 0.3); },
    createDesert: function () { return ovBiome('none', 'desert', 2, 0); },
    createPlains: function (sunflower, snowy) { return snowy ? ovBiome('snow', 'icy', 0, 0.5) : ovBiome('rain', 'plains', 0.8, 0.4); },
    createMushroomFields: function () { return ovBiome('rain', 'mushroom', 0.9, 1); },
    createSavanna: function () { return ovBiome('none', 'savanna', 2, 0); },
    createBadlands: function () { return ovBiome('none', 'mesa', 2, 0, { foliage: 10387789, grass: 9470285 }); },
    createColdOcean: function () { return ovBiome('rain', 'ocean', 0.5, 0.5, { water: 4020182 }); },
    createNormalOcean: function () { return ovBiome('rain', 'ocean', 0.5, 0.5); },
    createLukewarmOcean: function () { return ovBiome('rain', 'ocean', 0.5, 0.5, { water: 4566514, waterFog: 267827 }); },
    createWarmOcean: function () { return ovBiome('rain', 'ocean', 0.5, 0.5, { water: 4445678, waterFog: 270131 }); },
    createFrozenOcean: function (deep) { var b = ovBiome(deep ? 'rain' : 'snow', 'ocean', deep ? 0.5 : 0, 0.5, { water: 3750089 }); b.temperatureModifier = 'frozen'; return b; },
    createNormalForest: function (birch, tall, flower) { return ovBiome('rain', 'forest', birch ? 0.6 : 0.7, birch ? 0.6 : 0.8); },
    createTaiga: function (snowy) { return ovBiome(snowy ? 'snow' : 'rain', 'taiga', snowy ? -0.5 : 0.25, snowy ? 0.4 : 0.8, { water: snowy ? 4020182 : 4159204 }); },
    createDarkForest: function () { return ovBiome('rain', 'forest', 0.7, 0.8, { gcm: GCMs.dark_forest }); },
    createSwamp: function () { return ovBiome('rain', 'swamp', 0.8, 0.9, { water: 6388580, waterFog: 2302743, foliage: 6975545, gcm: GCMs.swamp }); },
    createRiver: function (frozen) { return ovBiome(frozen ? 'snow' : 'rain', 'river', frozen ? 0 : 0.5, 0.5, { water: frozen ? 3750089 : 4159204 }); },
    createBeach: function (snowy, stony) { var plain = !stony && !snowy;
      return ovBiome(snowy ? 'snow' : 'rain', 'beach', snowy ? 0.05 : stony ? 0.2 : 0.8, plain ? 0.4 : 0.3, { water: snowy ? 4020182 : 4159204 }); },
    createTheVoid: function () { return ovBiome('none', 'none', 0.5, 0.5); },
    createMeadow: function () { return ovBiome('rain', 'mountain', 0.5, 0.8, { water: 937679, music: 'field_35348' }); },
    createFrozenPeaks: function () { return ovBiome('snow', 'mountain', -0.7, 0.9, { music: 'field_35349' }); },
    createJaggedPeaks: function () { return ovBiome('snow', 'mountain', -0.7, 0.9, { music: 'field_35346' }); },
    createStonyPeaks: function () { return ovBiome('rain', 'mountain', 1, 0.3, { music: 'field_35351' }); },
    createSnowySlopes: function () { return ovBiome('snow', 'mountain', -0.3, 0.9, { music: 'field_35350' }); },
    createGrove: function () { return ovBiome('snow', 'forest', -0.2, 0.8, { music: 'field_35345' }); },
    createLushCaves: function () { return ovBiome('rain', 'underground', 0.5, 0.5, { music: 'field_35347' }); },
    createDripstoneCaves: function () { return ovBiome('rain', 'underground', 0.8, 0.4, { music: 'field_35344' }); }
  };
  // ---- VanillaBiomeParameters (net/minecraft/world/biome/source/util/VanillaBiomeParameters), mechanically ported from .decomp.
  // Biome keys are the intermediary field names ('field_9451' = plains), as in BuiltinBiomes.ENTRIES. writeVanillaBiomeParameters(cb)
  // calls cb([hypercube, key]) in vanilla's exact order (SharedConstants.DEBUG_BIOME_SOURCE is false).
  var PR2 = M.ParameterRange;
  function VanillaBiomeParameters() {
    var PR = PR2;
    this.defaultParameter = PR.of(-1, 1);
    this.temperatureParameters = [PR.of(-1, -0.45), PR.of(-0.45, -0.15), PR.of(-0.15, 0.2), PR.of(0.2, 0.55), PR.of(0.55, 1)];
    this.humidityParameters = [PR.of(-1, -0.35), PR.of(-0.35, -0.1), PR.of(-0.1, 0.1), PR.of(0.1, 0.3), PR.of(0.3, 1)];
    this.erosionParameters = [PR.of(-1, -0.78), PR.of(-0.78, -0.375), PR.of(-0.375, -0.2225), PR.of(-0.2225, 0.05), PR.of(0.05, 0.45), PR.of(0.45, 0.55), PR.of(0.55, 1)];
    this.frozenTemperature = this.temperatureParameters[0];
    this.nonFrozenTemperatureParameters = PR.combineRanges(this.temperatureParameters[1], this.temperatureParameters[4]);
    this.mushroomFieldsContinentalness = PR.of(-1.2, -1.05);
    this.deepOceanContinentalness = PR.of(-1.05, -0.455);
    this.oceanContinentalness = PR.of(-0.455, -0.19);
    this.shoreContinentalness = PR.of(-0.19, -0.11);
    this.riverContinentalness = PR.of(-0.11, 0.55);
    this.nearInlandContinentalness = PR.of(-0.11, 0.03);
    this.midInlandContinentalness = PR.of(0.03, 0.3);
    this.farInlandContinentalness = PR.of(0.3, 1);
    this.oceanBiomes = [
        ['field_9418', 'field_9470', 'field_9446', 'field_9439', 'field_9408'],
        ['field_9435', 'field_9467', 'field_9423', 'field_9441', 'field_9408']
    ];
    this.commonBiomes = [
        ['field_35117', 'field_35117', 'field_35117', 'field_9454', 'field_9420'],
        ['field_9451', 'field_9451', 'field_9409', 'field_9420', 'field_35113'],
        ['field_9414', 'field_9451', 'field_9409', 'field_9412', 'field_9475'],
        ['field_9449', 'field_9449', 'field_9409', 'field_9417', 'field_9417'],
        ['field_9424', 'field_9424', 'field_9424', 'field_9424', 'field_9424']
    ];
    this.uncommonBiomes = [
        ['field_9453', null, 'field_9454', null, null],
        [null, null, null, null, 'field_35119'],
        ['field_9455', null, null, 'field_35112', null],
        [null, null, 'field_9451', 'field_35118', 'field_9440'],
        [null, null, null, null, null]
    ];
    this.nearMountainBiomes = [
        ['field_35117', 'field_35117', 'field_35117', 'field_9454', 'field_9454'],
        ['field_34470', 'field_34470', 'field_9409', 'field_9420', 'field_35113'],
        ['field_34470', 'field_34470', 'field_34470', 'field_34470', 'field_9475'],
        ['field_9430', 'field_9430', 'field_9409', 'field_9409', 'field_9417'],
        ['field_9415', 'field_9415', 'field_9415', 'field_35110', 'field_35110']
    ];
    this.specialNearMountainBiomes = [
        ['field_9453', null, null, null, null],
        [null, null, 'field_34470', 'field_34470', 'field_35119'],
        [null, null, 'field_9409', 'field_9412', null],
        [null, null, null, null, null],
        ['field_9443', 'field_9443', null, null, null]
    ];
    this.windsweptBiomes = [
        ['field_35111', 'field_35111', 'field_35116', 'field_35120', 'field_35120'],
        ['field_35111', 'field_35111', 'field_35116', 'field_35120', 'field_35120'],
        ['field_35116', 'field_35116', 'field_35116', 'field_35120', 'field_35120'],
        [null, null, null, null, null],
        [null, null, null, null, null]
    ];
  }
  var P = VanillaBiomeParameters.prototype;
  function hc(t, h, c, e, d, w, off) { return M.createNoiseHypercube(t, h, c, e, d, w, off); }
  var PR = PR2;
    P.getSpawnSuitabilityNoises = function () {
        var v0 = PR.of(0.0);
        var v1 = 0.16;
        return [
            hc(
                this.defaultParameter,
                this.defaultParameter,
                PR.combineRanges(this.riverContinentalness, this.defaultParameter),
                this.defaultParameter,
                v0,
                PR.of(-1.0, -0.16),
                0
            ),
            hc(
                this.defaultParameter,
                this.defaultParameter,
                PR.combineRanges(this.riverContinentalness, this.defaultParameter),
                this.defaultParameter,
                v0,
                PR.of(0.16, 1.0),
                0
            )
        ];
  };

  P.writeVanillaBiomeParameters = function (v0) {
        // SharedConstants.DEBUG_BIOME_SOURCE is false in release builds
        this.writeOceanBiomes(v0);
        this.writeLandBiomes(v0);
        this.writeCaveBiomes(v0);
  };

  P.writeOceanBiomes = function (v0) {
        this.writeBiomeParameters(
            v0,
            this.defaultParameter,
            this.defaultParameter,
            this.mushroomFieldsContinentalness,
            this.defaultParameter,
            this.defaultParameter,
            0.0,
            'field_9462'
        );

        for (var v1 = 0; v1 < this.temperatureParameters.length; v1++) {
            var v2 = this.temperatureParameters[v1];
            this.writeBiomeParameters(
                v0, v2, this.defaultParameter, this.deepOceanContinentalness, this.defaultParameter, this.defaultParameter, 0.0, this.oceanBiomes[0][v1]
            );
            this.writeBiomeParameters(
                v0, v2, this.defaultParameter, this.oceanContinentalness, this.defaultParameter, this.defaultParameter, 0.0, this.oceanBiomes[1][v1]
            );
        }
  };

  P.writeLandBiomes = function (v0) {
        this.writeMixedBiomes(v0, PR.of(-1.0, -0.93333334));
        this.writePlainBiomes(v0, PR.of(-0.93333334, -0.7666667));
        this.writeMountainousBiomes(v0, PR.of(-0.7666667, -0.56666666));
        this.writePlainBiomes(v0, PR.of(-0.56666666, -0.4));
        this.writeMixedBiomes(v0, PR.of(-0.4, -0.26666668));
        this.writeBiomesNearRivers(v0, PR.of(-0.26666668, -0.05));
        this.writeRiverBiomes(v0, PR.of(-0.05, 0.05));
        this.writeBiomesNearRivers(v0, PR.of(0.05, 0.26666668));
        this.writeMixedBiomes(v0, PR.of(0.26666668, 0.4));
        this.writePlainBiomes(v0, PR.of(0.4, 0.56666666));
        this.writeMountainousBiomes(v0, PR.of(0.56666666, 0.7666667));
        this.writePlainBiomes(v0, PR.of(0.7666667, 0.93333334));
        this.writeMixedBiomes(v0, PR.of(0.93333334, 1.0));
  };

  P.writeMountainousBiomes = function (v0, v1) {
        for (var v2 = 0; v2 < this.temperatureParameters.length; v2++) {
            var v3 = this.temperatureParameters[v2];

            for (var v4 = 0; v4 < this.humidityParameters.length; v4++) {
                var v5 = this.humidityParameters[v4];
                var v6 = this.getRegularBiome(v2, v4, v1);
                var v7 = this.getBadlandsOrRegularBiome(v2, v4, v1);
                var v8 = this.getMountainStartBiome(v2, v4, v1);
                var v9 = this.getNearMountainBiome(v2, v4, v1);
                var v10 = this.getBiomeOrWindsweptSavanna3(v2, v4, v1);
                var v11 = this.getBiomeOrWindsweptSavanna4(v2, v4, v1, v10);
                var v12 = this.getPeakBiome(v2, v4, v1);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[0],
                    v1,
                    0.0,
                    v12
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.nearInlandContinentalness),
                    this.erosionParameters[1],
                    v1,
                    0.0,
                    v8
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[1],
                    v1,
                    0.0,
                    v12
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.nearInlandContinentalness),
                    PR.combineRanges(this.erosionParameters[2], this.erosionParameters[3]),
                    v1,
                    0.0,
                    v6
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[2],
                    v1,
                    0.0,
                    v9
                );
                this.writeBiomeParameters(v0, v3, v5, this.midInlandContinentalness, this.erosionParameters[3], v1, 0.0, v7);
                this.writeBiomeParameters(v0, v3, v5, this.farInlandContinentalness, this.erosionParameters[3], v1, 0.0, v9);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[4],
                    v1,
                    0.0,
                    v6
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.nearInlandContinentalness),
                    this.erosionParameters[5],
                    v1,
                    0.0,
                    v11
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[5],
                    v1,
                    0.0,
                    v10
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[6],
                    v1,
                    0.0,
                    v6
                );
            }
        }
  };

  P.writePlainBiomes = function (v0, v1) {
        for (var v2 = 0; v2 < this.temperatureParameters.length; v2++) {
            var v3 = this.temperatureParameters[v2];

            for (var v4 = 0; v4 < this.humidityParameters.length; v4++) {
                var v5 = this.humidityParameters[v4];
                var v6 = this.getRegularBiome(v2, v4, v1);
                var v7 = this.getBadlandsOrRegularBiome(v2, v4, v1);
                var v8 = this.getMountainStartBiome(v2, v4, v1);
                var v9 = this.getNearMountainBiome(v2, v4, v1);
                var v10 = this.getBiomeOrWindsweptSavanna3(v2, v4, v1);
                var v11 = this.getBiomeOrWindsweptSavanna4(v2, v4, v1, v6);
                var v12 = this.getMountainSlopeBiome(v2, v4, v1);
                var v13 = this.getPeakBiome(v2, v4, v1);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    this.shoreContinentalness,
                    PR.combineRanges(this.erosionParameters[0], this.erosionParameters[1]),
                    v1,
                    0.0,
                    v6
                );
                this.writeBiomeParameters(v0, v3, v5, this.nearInlandContinentalness, this.erosionParameters[0], v1, 0.0, v12);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[0],
                    v1,
                    0.0,
                    v13
                );
                this.writeBiomeParameters(v0, v3, v5, this.nearInlandContinentalness, this.erosionParameters[1], v1, 0.0, v8);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[1],
                    v1,
                    0.0,
                    v12
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.nearInlandContinentalness),
                    PR.combineRanges(this.erosionParameters[2], this.erosionParameters[3]),
                    v1,
                    0.0,
                    v6
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[2],
                    v1,
                    0.0,
                    v9
                );
                this.writeBiomeParameters(v0, v3, v5, this.midInlandContinentalness, this.erosionParameters[3], v1, 0.0, v7);
                this.writeBiomeParameters(v0, v3, v5, this.farInlandContinentalness, this.erosionParameters[3], v1, 0.0, v9);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[4],
                    v1,
                    0.0,
                    v6
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.nearInlandContinentalness),
                    this.erosionParameters[5],
                    v1,
                    0.0,
                    v11
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[5],
                    v1,
                    0.0,
                    v10
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[6],
                    v1,
                    0.0,
                    v6
                );
            }
        }
  };

  P.writeMixedBiomes = function (v0, v1) {
        this.writeBiomeParameters(
            v0,
            this.defaultParameter,
            this.defaultParameter,
            this.shoreContinentalness,
            PR.combineRanges(this.erosionParameters[0], this.erosionParameters[2]),
            v1,
            0.0,
            'field_9419'
        );
        this.writeBiomeParameters(
            v0,
            this.nonFrozenTemperatureParameters,
            this.defaultParameter,
            PR.combineRanges(this.nearInlandContinentalness, this.farInlandContinentalness),
            this.erosionParameters[6],
            v1,
            0.0,
            'field_9471'
        );

        for (var v2 = 0; v2 < this.temperatureParameters.length; v2++) {
            var v3 = this.temperatureParameters[v2];

            for (var v4 = 0; v4 < this.humidityParameters.length; v4++) {
                var v5 = this.humidityParameters[v4];
                var v6 = this.getRegularBiome(v2, v4, v1);
                var v7 = this.getBadlandsOrRegularBiome(v2, v4, v1);
                var v8 = this.getMountainStartBiome(v2, v4, v1);
                var v9 = this.getBiomeOrWindsweptSavanna3(v2, v4, v1);
                var v10 = this.getNearMountainBiome(v2, v4, v1);
                var v11 = this.getShoreBiome(v2, v4);
                var v12 = this.getBiomeOrWindsweptSavanna4(v2, v4, v1, v6);
                var v13 = this.getFlatShoreBiome(v2, v4, v1);
                var v14 = this.getMountainSlopeBiome(v2, v4, v1);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.nearInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[0],
                    v1,
                    0.0,
                    v14
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.nearInlandContinentalness, this.midInlandContinentalness),
                    this.erosionParameters[1],
                    v1,
                    0.0,
                    v8
                );
                this.writeBiomeParameters(v0, v3, v5, this.farInlandContinentalness, this.erosionParameters[1], v1, 0.0, v2 == 0 ? v14 : v10);
                this.writeBiomeParameters(v0, v3, v5, this.nearInlandContinentalness, this.erosionParameters[2], v1, 0.0, v6);
                this.writeBiomeParameters(v0, v3, v5, this.midInlandContinentalness, this.erosionParameters[2], v1, 0.0, v7);
                this.writeBiomeParameters(v0, v3, v5, this.farInlandContinentalness, this.erosionParameters[2], v1, 0.0, v10);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.shoreContinentalness, this.nearInlandContinentalness),
                    this.erosionParameters[3],
                    v1,
                    0.0,
                    v6
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[3],
                    v1,
                    0.0,
                    v7
                );
                if (v1.max < 0) {
                    this.writeBiomeParameters(v0, v3, v5, this.shoreContinentalness, this.erosionParameters[4], v1, 0.0, v11);
                    this.writeBiomeParameters(
                        v0,
                        v3,
                        v5,
                        PR.combineRanges(this.nearInlandContinentalness, this.farInlandContinentalness),
                        this.erosionParameters[4],
                        v1,
                        0.0,
                        v6
                    );
                } else {
                    this.writeBiomeParameters(
                        v0,
                        v3,
                        v5,
                        PR.combineRanges(this.shoreContinentalness, this.farInlandContinentalness),
                        this.erosionParameters[4],
                        v1,
                        0.0,
                        v6
                    );
                }

                this.writeBiomeParameters(v0, v3, v5, this.shoreContinentalness, this.erosionParameters[5], v1, 0.0, v13);
                this.writeBiomeParameters(v0, v3, v5, this.nearInlandContinentalness, this.erosionParameters[5], v1, 0.0, v12);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[5],
                    v1,
                    0.0,
                    v9
                );
                if (v1.max < 0) {
                    this.writeBiomeParameters(v0, v3, v5, this.shoreContinentalness, this.erosionParameters[6], v1, 0.0, v11);
                } else {
                    this.writeBiomeParameters(v0, v3, v5, this.shoreContinentalness, this.erosionParameters[6], v1, 0.0, v6);
                }

                if (v2 == 0) {
                    this.writeBiomeParameters(
                        v0,
                        v3,
                        v5,
                        PR.combineRanges(this.nearInlandContinentalness, this.farInlandContinentalness),
                        this.erosionParameters[6],
                        v1,
                        0.0,
                        v6
                    );
                }
            }
        }
  };

  P.writeBiomesNearRivers = function (v0, v1) {
        this.writeBiomeParameters(
            v0,
            this.defaultParameter,
            this.defaultParameter,
            this.shoreContinentalness,
            PR.combineRanges(this.erosionParameters[0], this.erosionParameters[2]),
            v1,
            0.0,
            'field_9419'
        );
        this.writeBiomeParameters(
            v0,
            this.nonFrozenTemperatureParameters,
            this.defaultParameter,
            PR.combineRanges(this.nearInlandContinentalness, this.farInlandContinentalness),
            this.erosionParameters[6],
            v1,
            0.0,
            'field_9471'
        );

        for (var v2 = 0; v2 < this.temperatureParameters.length; v2++) {
            var v3 = this.temperatureParameters[v2];

            for (var v4 = 0; v4 < this.humidityParameters.length; v4++) {
                var v5 = this.humidityParameters[v4];
                var v6 = this.getRegularBiome(v2, v4, v1);
                var v7 = this.getBadlandsOrRegularBiome(v2, v4, v1);
                var v8 = this.getMountainStartBiome(v2, v4, v1);
                var v9 = this.getShoreBiome(v2, v4);
                var v10 = this.getBiomeOrWindsweptSavanna4(v2, v4, v1, v6);
                var v11 = this.getFlatShoreBiome(v2, v4, v1);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    this.nearInlandContinentalness,
                    PR.combineRanges(this.erosionParameters[0], this.erosionParameters[1]),
                    v1,
                    0.0,
                    v7
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    PR.combineRanges(this.erosionParameters[0], this.erosionParameters[1]),
                    v1,
                    0.0,
                    v8
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    this.nearInlandContinentalness,
                    PR.combineRanges(this.erosionParameters[2], this.erosionParameters[3]),
                    v1,
                    0.0,
                    v6
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    PR.combineRanges(this.erosionParameters[2], this.erosionParameters[3]),
                    v1,
                    0.0,
                    v7
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    this.shoreContinentalness,
                    PR.combineRanges(this.erosionParameters[3], this.erosionParameters[4]),
                    v1,
                    0.0,
                    v9
                );
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.nearInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[4],
                    v1,
                    0.0,
                    v6
                );
                this.writeBiomeParameters(v0, v3, v5, this.shoreContinentalness, this.erosionParameters[5], v1, 0.0, v11);
                this.writeBiomeParameters(v0, v3, v5, this.nearInlandContinentalness, this.erosionParameters[5], v1, 0.0, v10);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    this.erosionParameters[5],
                    v1,
                    0.0,
                    v6
                );
                this.writeBiomeParameters(v0, v3, v5, this.shoreContinentalness, this.erosionParameters[6], v1, 0.0, v9);
                if (v2 == 0) {
                    this.writeBiomeParameters(
                        v0,
                        v3,
                        v5,
                        PR.combineRanges(this.nearInlandContinentalness, this.farInlandContinentalness),
                        this.erosionParameters[6],
                        v1,
                        0.0,
                        v6
                    );
                }
            }
        }
  };

  P.writeRiverBiomes = function (v0, v1) {
        this.writeBiomeParameters(
            v0,
            this.frozenTemperature,
            this.defaultParameter,
            this.shoreContinentalness,
            PR.combineRanges(this.erosionParameters[0], this.erosionParameters[1]),
            v1,
            0.0,
            v1.max < 0 ? 'field_9419' : 'field_9463'
        );
        this.writeBiomeParameters(
            v0,
            this.nonFrozenTemperatureParameters,
            this.defaultParameter,
            this.shoreContinentalness,
            PR.combineRanges(this.erosionParameters[0], this.erosionParameters[1]),
            v1,
            0.0,
            v1.max < 0 ? 'field_9419' : 'field_9438'
        );
        this.writeBiomeParameters(
            v0,
            this.frozenTemperature,
            this.defaultParameter,
            this.nearInlandContinentalness,
            PR.combineRanges(this.erosionParameters[0], this.erosionParameters[1]),
            v1,
            0.0,
            'field_9463'
        );
        this.writeBiomeParameters(
            v0,
            this.nonFrozenTemperatureParameters,
            this.defaultParameter,
            this.nearInlandContinentalness,
            PR.combineRanges(this.erosionParameters[0], this.erosionParameters[1]),
            v1,
            0.0,
            'field_9438'
        );
        this.writeBiomeParameters(
            v0,
            this.frozenTemperature,
            this.defaultParameter,
            PR.combineRanges(this.shoreContinentalness, this.farInlandContinentalness),
            PR.combineRanges(this.erosionParameters[2], this.erosionParameters[5]),
            v1,
            0.0,
            'field_9463'
        );
        this.writeBiomeParameters(
            v0,
            this.nonFrozenTemperatureParameters,
            this.defaultParameter,
            PR.combineRanges(this.shoreContinentalness, this.farInlandContinentalness),
            PR.combineRanges(this.erosionParameters[2], this.erosionParameters[5]),
            v1,
            0.0,
            'field_9438'
        );
        this.writeBiomeParameters(
            v0, this.frozenTemperature, this.defaultParameter, this.shoreContinentalness, this.erosionParameters[6], v1, 0.0, 'field_9463'
        );
        this.writeBiomeParameters(
            v0,
            this.nonFrozenTemperatureParameters,
            this.defaultParameter,
            this.shoreContinentalness,
            this.erosionParameters[6],
            v1,
            0.0,
            'field_9438'
        );
        this.writeBiomeParameters(
            v0,
            this.nonFrozenTemperatureParameters,
            this.defaultParameter,
            PR.combineRanges(this.riverContinentalness, this.farInlandContinentalness),
            this.erosionParameters[6],
            v1,
            0.0,
            'field_9471'
        );
        this.writeBiomeParameters(
            v0,
            this.frozenTemperature,
            this.defaultParameter,
            PR.combineRanges(this.riverContinentalness, this.farInlandContinentalness),
            this.erosionParameters[6],
            v1,
            0.0,
            'field_9463'
        );

        for (var v2 = 0; v2 < this.temperatureParameters.length; v2++) {
            var v3 = this.temperatureParameters[v2];

            for (var v4 = 0; v4 < this.humidityParameters.length; v4++) {
                var v5 = this.humidityParameters[v4];
                var v6 = this.getBadlandsOrRegularBiome(v2, v4, v1);
                this.writeBiomeParameters(
                    v0,
                    v3,
                    v5,
                    PR.combineRanges(this.midInlandContinentalness, this.farInlandContinentalness),
                    PR.combineRanges(this.erosionParameters[0], this.erosionParameters[1]),
                    v1,
                    0.0,
                    v6
                );
            }
        }
  };

  P.writeCaveBiomes = function (v0) {
        this.writeCaveBiomeParameters(
            v0,
            this.defaultParameter,
            this.defaultParameter,
            PR.of(0.8, 1.0),
            this.defaultParameter,
            this.defaultParameter,
            0.0,
            'field_28107'
        );
        this.writeCaveBiomeParameters(
            v0,
            this.defaultParameter,
            PR.of(0.7, 1.0),
            this.defaultParameter,
            this.defaultParameter,
            this.defaultParameter,
            0.0,
            'field_29218'
        );
  };

  P.getRegularBiome = function (v0, v1, v2) {
        if (v2.max < 0) {
            return this.commonBiomes[v0][v1];
        } else {
            var v3 = this.uncommonBiomes[v0][v1];
            return v3 == null ? this.commonBiomes[v0][v1] : v3;
        }
  };

  P.getBadlandsOrRegularBiome = function (v0, v1, v2) {
        return v0 == 4 ? this.getBadlandsBiome(v1, v2) : this.getRegularBiome(v0, v1, v2);
  };

  P.getMountainStartBiome = function (v0, v1, v2) {
        return v0 == 0 ? this.getMountainSlopeBiome(v0, v1, v2) : this.getBadlandsOrRegularBiome(v0, v1, v2);
  };

  P.getBiomeOrWindsweptSavanna4 = function (v0, v1, v2, v3) {
        return v0 > 1 && v1 < 4 && v2.max >= 0 ? 'field_35114' : v3;
  };

  P.getFlatShoreBiome = function (v0, v1, v2) {
        var v3 = v2.max >= 0 ? this.getRegularBiome(v0, v1, v2) : this.getShoreBiome(v0, v1);
        return this.getBiomeOrWindsweptSavanna4(v0, v1, v2, v3);
  };

  P.getShoreBiome = function (v0, v1) {
        if (v0 == 0) {
            return 'field_9478';
        } else {
            return v0 == 4 ? 'field_9424' : 'field_9434';
        }
  };

  P.getBadlandsBiome = function (v0, v1) {
        if (v0 < 2) {
            return v1.max < 0 ? 'field_9443' : 'field_9415';
        } else {
            return v0 < 3 ? 'field_9415' : 'field_35110';
        }
  };

  P.getNearMountainBiome = function (v0, v1, v2) {
        if (v2.max < 0) {
            return this.nearMountainBiomes[v0][v1];
        } else {
            var v3 = this.specialNearMountainBiomes[v0][v1];
            return v3 == null ? this.nearMountainBiomes[v0][v1] : v3;
        }
  };

  P.getPeakBiome = function (v0, v1, v2) {
        if (v0 <= 2) {
            return v2.max < 0 ? 'field_34474' : 'field_35115';
        } else {
            return v0 == 3 ? 'field_34475' : this.getBadlandsBiome(v1, v2);
        }
  };

  P.getMountainSlopeBiome = function (v0, v1, v2) {
        if (v0 >= 3) {
            return this.getNearMountainBiome(v0, v1, v2);
        } else {
            return v1 <= 1 ? 'field_34472' : 'field_34471';
        }
  };

  P.getBiomeOrWindsweptSavanna3 = function (v0, v1, v2) {
        var v3 = this.windsweptBiomes[v0][v1];
        return v3 == null ? this.getRegularBiome(v0, v1, v2) : v3;
  };

  P.getBiomeOrWindsweptSavanna = function (a, b, c, d) { return arguments.length > 3 ? this.getBiomeOrWindsweptSavanna4(a, b, c, d) : this.getBiomeOrWindsweptSavanna3(a, b, c); };

  P.writeBiomeParameters = function (v0, v1, v2, v3, v4, v5, v6, v7) {
    v0([M.createNoiseHypercube(v1, v2, v3, v4, PR.of(0), v5, v6), v7]);
    v0([M.createNoiseHypercube(v1, v2, v3, v4, PR.of(1), v5, v6), v7]);
  };
  P.writeCaveBiomeParameters = function (v0, v1, v2, v3, v4, v5, v6, v7) {
    v0([M.createNoiseHypercube(v1, v2, v3, v4, PR.of(0.2, 0.9), v5, v6), v7]);
  };
  // Java 'return $$3 + ""' / '?' for out-of-range
  function noiseRangeIndex(d, ranges) {
    var v = M.method_38665(d);
    for (var i = 0; i < ranges.length; i++) if (v < ranges[i].max) return '' + i;
    return '?';
  }
  VanillaBiomeParameters.getWeirdnessDescription = function (d) {
    var N = B.VanillaTerrainParameters.getNormalizedWeirdness;
    if (d < N(0.05)) return 'Valley';
    if (d < N(0.26666668)) return 'Low';
    if (d < N(0.4)) return 'Mid';
    return d < N(0.56666666) ? 'High' : 'Peak';
  };
  P.getContinentalnessDescription = function (d) {
    var v = M.method_38665(d);
    if (v < this.mushroomFieldsContinentalness.max) return 'Mushroom fields';
    if (v < this.deepOceanContinentalness.max) return 'Deep ocean';
    if (v < this.oceanContinentalness.max) return 'Ocean';
    if (v < this.shoreContinentalness.max) return 'Coast';
    if (v < this.nearInlandContinentalness.max) return 'Near inland';
    return v < this.midInlandContinentalness.max ? 'Mid inland' : 'Far inland';
  };
  P.getErosionDescription = function (d) { return noiseRangeIndex(d, this.erosionParameters); };
  P.getTemperatureDescription = function (d) { return noiseRangeIndex(d, this.temperatureParameters); };
  P.getHumidityDescription = function (d) { return noiseRangeIndex(d, this.humidityParameters); };
  P.getTemperatureParameters = function () { return this.temperatureParameters; };
  P.getHumidityParameters = function () { return this.humidityParameters; };
  P.getErosionParameters = function () { return this.erosionParameters; };
  P.getContinentalnessParameters = function () {
    return [this.mushroomFieldsContinentalness, this.deepOceanContinentalness, this.oceanContinentalness, this.shoreContinentalness,
      this.nearInlandContinentalness, this.midInlandContinentalness, this.farInlandContinentalness];
  };
  P.getWeirdnessParameters = function () {
    var N = B.VanillaTerrainParameters.getNormalizedWeirdness;
    return [PR.of(-2, N(0.05)), PR.of(N(0.05), N(0.26666668)), PR.of(N(0.26666668), N(0.4)), PR.of(N(0.4), N(0.56666666)), PR.of(N(0.56666666), 2)];
  };
  P.method_40015 = function () { return [PR.of(-2, 0), PR.of(0, 2)]; };
  B.VanillaBiomeParameters = VanillaBiomeParameters;
  // ---- MultiNoiseBiomeSource (net/minecraft/world/biome/source/MultiNoiseBiomeSource, overworld preset): quart coords -> noise point -> Entries.
  B.MultiNoiseBiomeSource = function (entries) { this.entries = entries; };
  B.MultiNoiseBiomeSource.prototype.getBiome = function (qx, qy, qz, sampler) { return this.entries.get(sampler.sample(qx, qy, qz)); };
  B.createOverworldBiomeSource = function () {
    var list = []; new VanillaBiomeParameters().writeVanillaBiomeParameters(function (e) { list.push(e); });
    return new B.MultiNoiseBiomeSource(new M.Entries(list));
  };
  B.BiomeSupplier.fromSource = function (src, sampler) { return function (x, y, z) { return src.getBiome(x, y, z, sampler); }; };
  // ---- BuiltinBiomes (net/minecraft/world/biome/BuiltinBiomes): the static registration order, key -> [creator class, method, args].
  // getDefaultBiome() is field_9451 (plains). Creators resolve through B[<class>]; unported classes (OverworldBiomeCreator,
  // TheNetherBiomeCreator) give undefined from build() until they land.
  B.BuiltinBiomes = {
    ENTRIES: [
    ['field_9473', 'OverworldBiomeCreator', 'createTheVoid', []],
    ['field_9451', 'OverworldBiomeCreator', 'createPlains', [false, false, false]],
    ['field_9455', 'OverworldBiomeCreator', 'createPlains', [true, false, false]],
    ['field_35117', 'OverworldBiomeCreator', 'createPlains', [false, true, false]],
    ['field_9453', 'OverworldBiomeCreator', 'createPlains', [false, true, true]],
    ['field_9424', 'OverworldBiomeCreator', 'createDesert', []],
    ['field_9471', 'OverworldBiomeCreator', 'createSwamp', []],
    ['field_9409', 'OverworldBiomeCreator', 'createNormalForest', [false, false, false]],
    ['field_9414', 'OverworldBiomeCreator', 'createNormalForest', [false, false, true]],
    ['field_9412', 'OverworldBiomeCreator', 'createNormalForest', [true, false, false]],
    ['field_9475', 'OverworldBiomeCreator', 'createDarkForest', []],
    ['field_35112', 'OverworldBiomeCreator', 'createNormalForest', [true, true, false]],
    ['field_35119', 'OverworldBiomeCreator', 'createOldGrowthTaiga', [false]],
    ['field_35113', 'OverworldBiomeCreator', 'createOldGrowthTaiga', [true]],
    ['field_9420', 'OverworldBiomeCreator', 'createTaiga', [false]],
    ['field_9454', 'OverworldBiomeCreator', 'createTaiga', [true]],
    ['field_9449', 'OverworldBiomeCreator', 'createSavanna', [false, false]],
    ['field_9430', 'OverworldBiomeCreator', 'createSavanna', [false, true]],
    ['field_35116', 'OverworldBiomeCreator', 'createWindsweptHills', [false]],
    ['field_35111', 'OverworldBiomeCreator', 'createWindsweptHills', [false]],
    ['field_35120', 'OverworldBiomeCreator', 'createWindsweptHills', [true]],
    ['field_35114', 'OverworldBiomeCreator', 'createSavanna', [true, false]],
    ['field_9417', 'OverworldBiomeCreator', 'createJungle', []],
    ['field_35118', 'OverworldBiomeCreator', 'createSparseJungle', []],
    ['field_9440', 'OverworldBiomeCreator', 'createNormalBambooJungle', []],
    ['field_9415', 'OverworldBiomeCreator', 'createBadlands', [false]],
    ['field_9443', 'OverworldBiomeCreator', 'createBadlands', [false]],
    ['field_35110', 'OverworldBiomeCreator', 'createBadlands', [true]],
    ['field_34470', 'OverworldBiomeCreator', 'createMeadow', []],
    ['field_34471', 'OverworldBiomeCreator', 'createGrove', []],
    ['field_34472', 'OverworldBiomeCreator', 'createSnowySlopes', []],
    ['field_35115', 'OverworldBiomeCreator', 'createFrozenPeaks', []],
    ['field_34474', 'OverworldBiomeCreator', 'createJaggedPeaks', []],
    ['field_34475', 'OverworldBiomeCreator', 'createStonyPeaks', []],
    ['field_9438', 'OverworldBiomeCreator', 'createRiver', [false]],
    ['field_9463', 'OverworldBiomeCreator', 'createRiver', [true]],
    ['field_9434', 'OverworldBiomeCreator', 'createBeach', [false, false]],
    ['field_9478', 'OverworldBiomeCreator', 'createBeach', [true, false]],
    ['field_9419', 'OverworldBiomeCreator', 'createBeach', [false, true]],
    ['field_9408', 'OverworldBiomeCreator', 'createWarmOcean', []],
    ['field_9441', 'OverworldBiomeCreator', 'createLukewarmOcean', [false]],
    ['field_9439', 'OverworldBiomeCreator', 'createLukewarmOcean', [true]],
    ['field_9423', 'OverworldBiomeCreator', 'createNormalOcean', [false]],
    ['field_9446', 'OverworldBiomeCreator', 'createNormalOcean', [true]],
    ['field_9467', 'OverworldBiomeCreator', 'createColdOcean', [false]],
    ['field_9470', 'OverworldBiomeCreator', 'createColdOcean', [true]],
    ['field_9435', 'OverworldBiomeCreator', 'createFrozenOcean', [false]],
    ['field_9418', 'OverworldBiomeCreator', 'createFrozenOcean', [true]],
    ['field_9462', 'OverworldBiomeCreator', 'createMushroomFields', []],
    ['field_28107', 'OverworldBiomeCreator', 'createDripstoneCaves', []],
    ['field_29218', 'OverworldBiomeCreator', 'createLushCaves', []],
    ['field_9461', 'TheNetherBiomeCreator', 'createNetherWastes', []],
    ['field_22075', 'TheNetherBiomeCreator', 'createWarpedForest', []],
    ['field_22077', 'TheNetherBiomeCreator', 'createCrimsonForest', []],
    ['field_22076', 'TheNetherBiomeCreator', 'createSoulSandValley', []],
    ['field_23859', 'TheNetherBiomeCreator', 'createBasaltDeltas', []],
    ['field_9411', 'TheEndBiomeCreator', 'createTheEnd', []],
    ['field_9442', 'TheEndBiomeCreator', 'createEndHighlands', []],
    ['field_9447', 'TheEndBiomeCreator', 'createEndMidlands', []],
    ['field_9457', 'TheEndBiomeCreator', 'createSmallEndIslands', []],
    ['field_9465', 'TheEndBiomeCreator', 'createEndBarrens', []]
    ],
    getDefaultBiomeKey: function () { return 'field_9451'; },
    build: function () {
      var r = {};
      this.ENTRIES.forEach(function (e) { var C = B[e[1]]; r[e[0]] = C && C[e[2]] ? C[e[2]].apply(C, e[3]) : undefined; });
      return r;
    }
  };
})(MCL);
