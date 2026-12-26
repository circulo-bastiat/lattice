// 04jf_flatdeco.js — #14091: the EXACT decoration pass for FLAT worlds (#14044 / #13607).
//
// A flat world's decoration is vanilla's ChunkGenerator.generateFeatures with ONE biome (FixedBiomeSource), so the feature order is the
// biome's own list and every feature is reseeded: ChunkRandom(Xoroshiro).setPopulationSeed(worldSeed, ox, oz), then per feature
// setDecoratorSeed(popSeed, indexInStep, step) = popSeed + index + 10000*step. The placement modifiers and the feature draw from the SAME stream, depth
// first (Java's lazy flatMap): count, then per position in_square / height_range / ..., then the feature. ChunkRandom extends java.util.Random: nextInt(bound),
// nextFloat, nextDouble and nextLong are Random's, built on next(bits) = (int)(xoroshiro.nextLong() >>> 64 - bits).
// A source chunk's features reach 16+ blocks into the neighbours, so the target chunk takes the writes of its 3x3 sources. The writes of one source are
// cached; a feature this file cannot run yet is skipped (it has its own seed, so skipping it disturbs no other feature).
(function (NS) {
  'use strict';
  var FD = NS.FlatDeco = { cache: new Map(), seedKey: null, supported: Object.create(null) };
  var M64 = (1n << 64n) - 1n;

  function ChunkRandom() { this.x = null; }
  ChunkRandom.prototype.setSeed = function (seed) { this.x = NS.Noise.Xoro.fromSeed(BigInt.asIntN(64, BigInt(seed))); };
  ChunkRandom.prototype.next = function (bits) { return Number(BigInt.asIntN(32, this.x.next() >> BigInt(64 - bits))); };
  ChunkRandom.prototype.nextInt = function (bound) {
    if (bound === undefined) return this.next(32);
    var r = this.next(31), m = bound - 1;
    if ((bound & m) === 0) return Number((BigInt(bound) * BigInt(r)) >> 31n);
    for (var u = r; u - (r = u % bound) + m > 2147483647; u = this.next(31));
    return r;
  };
  ChunkRandom.prototype.nextFloat = function () { return this.next(24) / 16777216; };
  ChunkRandom.prototype.nextDouble = function () { return (this.next(26) * 134217728 + this.next(27)) * 1.1102230246251565e-16; };
  ChunkRandom.prototype.nextLong = function () { var hi = BigInt(this.next(32)); return BigInt.asIntN(64, (hi << 32n) + BigInt(this.next(32))); };
  FD.ChunkRandom = ChunkRandom;

  /** populationSeed(worldSeed, ox, oz) -> BigInt (also leaves `rng` seeded with it) */
  FD.populationSeed = function (rng, seed, ox, oz) {
    rng.setSeed(seed);
    var a = rng.nextLong() | 1n, b = rng.nextLong() | 1n;
    var s = BigInt.asIntN(64, BigInt(ox) * a + BigInt(oz) * b) ^ BigInt.asIntN(64, BigInt(seed));
    s = BigInt.asIntN(64, s);
    rng.setSeed(s);
    return s;
  };

  /** the flat biome's feature list as vanilla builds it: [step] -> [placed feature short names] */
  FD.featureLists = function () {
    var B = NS.Biomes, G = NS.Gen, bi = B.indexOf[G.FLAT_BIOME] | 0, raw = (B.at(bi).features || []).map(function (l) { return l.map(function (n) { return n.replace('minecraft:', ''); }); });
    var o = G.FLAT_OVERRIDES || {}, out = [];
    for (var s = 0; s < 11; s++) out.push(((raw[s]) || []).slice());
    if (s3(o.lakes)) out[1] = ['lake_lava_underground', 'lake_lava_surface'].concat(out[1]);
    out[3] = []; out[4] = [];                         // FlatChunkGeneratorConfig.createBiome drops UNDERGROUND_STRUCTURES and SURFACE_STRUCTURES
    return out;
  };
  // MathHelper.sin(float): the 65536-entry table, index (int)(f * 10430.378F) & 65535, entries (float)Math.sin(i * PI * 2 / 65536)
  function mhSin(f) {                                // the ONE shared table lives in 01_util.js (NS.sineIdx, #12863)
    return NS.sineIdx(Math.fround(f * Math.fround(10430.378)) | 0);
  }
  function s3(v) { return !!v; }

  function floorDiv(a, b) { return Math.floor(a / b); }

  /** run one source chunk's features; returns Map key->state, key = ((y-MINY)*48 + (z-(oz-16)))*48 + (x-(ox-16)) with ox,oz the source's block origin */
  var tuffId = -1;
  function runSource(scx, scz, ctx) {
    var F = NS.Features, G = NS.Gen, MINY = NS.CFG.WORLD_MIN_Y, col = G.FLAT_COL, H = col.length;
    var ox = scx << 4, oz = scz << 4, wr = ctx.wr;
    var rng = new ChunkRandom(), pop = FD.populationSeed(rng, G.seed64 !== undefined ? G.seed64 : G.seed, ox, oz);
    var lists = FD.featureLists();
    function key(x, y, z) { var lx = x - ctx.bx, lz = z - ctx.bz; var W = ctx.W || 80; return ((y - MINY) * W + lz) * W + lx; }
    function inReg(x, y, z) { return x >= ox - 16 && x < ox + 32 && z >= oz - 16 && z < oz + 32 && y >= MINY && y < MINY + H; }
    function get(x, y, z) { if (!inReg(x, y, z)) return -1; var k = wr.get(key(x, y, z)); return k !== undefined ? k : col[y - MINY]; }
    function set(x, y, z, st) { if (inReg(x, y, z)) wr.set(key(x, y, z), st); }
    var topY = NS.Column.FLAT_TOP + 1, pf_gen = null, term = null, SS0 = NS.States;
    var hmSurf = 0, hmFloor = 0;   // WORLD_SURFACE_WG / OCEAN_FLOOR_WG of the preset's layer stack (uniform over the world)
    for (var hy = H - 1; hy >= 0; hy--) if (col[hy] !== 0) { hmSurf = hy + 1 + MINY; break; }   // (a surface at exactly y 0 must not look unset)
    for (hy = H - 1; hy >= 0; hy--) if (SS0.solid[col[hy]] === 1) { hmFloor = hy + 1 + MINY; break; }
    var ctxF = { get: get, set: set, rng: rng, MINY: MINY, H: H, survive: function (x, y, z) { return treesPlains.survive(ctxF, x, y, z); } };
    for (var step = 0; step < 11; step++) {
      for (var idx = 0; idx < lists[step].length; idx++) {
        var nm = lists[step][idx], id = F.placedIds[nm];
        if (FD.only && FD.only !== nm) continue;
        if (FD.SPECIAL[nm]) { term = FD.SPECIAL[nm]; pf_gen = null; }
        else {
          if (id === undefined || id < 0) continue;
          var pf = F.placedList[id], g = pf.gen;
          if (g.kind !== 'ore') continue;
          term = oreFeature; pf_gen = g;
        }
        rng.setSeed(BigInt.asIntN(64, pop + BigInt(idx) + BigInt(10000 * step)));
        var ch = F.chainVanilla(lists[step][idx]); if (ch) chain(ch, 0, ox, 0, oz);
      }
    }
    if (lists[10].indexOf('freeze_top_layer') >= 0) {   // SnowAndFreezeFeature: no random draws; per column of THIS chunk, the topmost block (MOTION_BLOCKING) and the height-adjusted temperature there
      var SS = NS.States, bidx = NS.Biomes.indexOf[G.FLAT_BIOME] | 0;
      var snowId = SS.withLocal('snow', 0);
      if (snowId > 0) for (var fz = 0; fz < 16; fz++) for (var fx = 0; fx < 16; fx++) {
        var wx = ox + fx, wz = oz + fz, ty = MINY + H - 1;
        while (ty >= MINY && get(wx, ty, wz) === 0) ty--;
        if (ty < MINY || ty + 1 >= MINY + H) continue;
        if (NS.Biomes.temperatureAt(bidx, wx, ty + 1, wz) >= 0.15) continue;
        var under = get(wx, ty, wz), un = SS.name(under);
        if (SS.solid[under] !== 1) continue;
        set(wx, ty + 1, wz, snowId);
        if (un === 'grass_block' || un === 'podzol' || un === 'mycelium') set(wx, ty, wz, SS.withLocal(un, 0));   // snowy=true
      }
    }
    function chain(ch, si, x, y, z) {
      if (si >= ch.length) { term(pf_gen, x, y, z, ctxF); return; }
      var m = ch[si], i;
      switch (m.kind) {
        case 'count': { var n = m.n(rng); for (i = 0; i < n; i++) chain(ch, si + 1, x, y, z); return; }
        case 'in_square': { var dx = rng.nextInt(16), dz = rng.nextInt(16); return chain(ch, si + 1, x + dx, y, z + dz); }
        case 'height': return chain(ch, si + 1, x, m.h(rng), z);
        case 'rarity': if (rng.nextFloat() >= Math.fround(1 / m.chance)) return; return chain(ch, si + 1, x, y, z);
        case 'noiseThreshold': { var nn = NS.Features.biomeInfoNoiseValue(x, z), cn = nn < m.level ? m.below : m.above; for (i = 0; i < cn; i++) chain(ch, si + 1, x, y, z); return; }
        case 'biome': return chain(ch, si + 1, x, y, z);
        case 'waterDepth': return chain(ch, si + 1, x, y, z);   // a flat preset has no water above its ground here (the layer stack is the surface)
        case 'predicate': if (term && term.survive && term.survive(ctxF, x, y, z)) return chain(ch, si + 1, x, y, z); return;   // would_survive(sapling)
        case 'heightmap': return chain(ch, si + 1, x, m.hm ? hmFloor : hmSurf, z);
        case 'relThreshold': { var hh2 = m.hm ? hmFloor : hmSurf; if (y >= hh2 + m.min && y <= hh2 + m.max) return chain(ch, si + 1, x, y, z); return; }
        case 'scan': {       // EnvironmentScan: only the lake's own condition (not air, 5 blocks above the world bottom) is modelled
          var cy = y, dir = m.dir, ok = false;
          for (var stp = 0; stp < m.steps; stp++) {
            if (!FD.isAir(ctxF, x, cy, z) && cy - 5 >= MINY) { ok = true; break; }
            cy += dir; if (cy < MINY || cy >= MINY + 384) return;
          }
          if (!ok && !(!FD.isAir(ctxF, x, cy, z) && cy - 5 >= MINY)) return;
          return chain(ch, si + 1, x, cy, z);
        }
        default: return;                             // a modifier this pass cannot run: skip the feature
      }
    }
    function oreFeature(g, x, y, z) {
      if (g.scattered) return scattered(g, x, y, z);
      var r = rng, size = g.size;
      var f = Math.fround(r.nextFloat() * Math.fround(Math.PI)), d = Math.fround(size / 8), ri = Math.ceil((size / 16 * 2 + 1) / 2);
      var x0 = x + Math.sin(f) * d, x1 = x - Math.sin(f) * d, z0 = z + Math.cos(f) * d, z1 = z - Math.cos(f) * d;
      var y0 = y + r.nextInt(3) - 2, y1 = y + r.nextInt(3) - 2;
      var bx = x - Math.ceil(d) - ri, by = y - 2 - ri, bz = z - Math.ceil(d) - ri, w = 2 * (Math.ceil(d) + ri), hh = 2 * (2 + ri);
      if (by > topY) return;
      var sp = new Float64Array(size * 4), k;
      for (k = 0; k < size; k++) {
        var t = Math.fround(k / size), d3 = r.nextDouble() * size / 16;
        sp[k * 4] = x0 + (x1 - x0) * t; sp[k * 4 + 1] = y0 + (y1 - y0) * t; sp[k * 4 + 2] = z0 + (z1 - z0) * t;
        sp[k * 4 + 3] = ((Math.fround(mhSin(Math.fround(Math.fround(Math.PI) * t)) + 1)) * d3 + 1) / 2;
      }
      var p, q;
      for (p = 0; p < size - 1; p++) {
        if (sp[p * 4 + 3] <= 0) continue;
        for (q = p + 1; q < size; q++) {
          if (sp[q * 4 + 3] <= 0) continue;
          var ex = sp[p * 4] - sp[q * 4], ey = sp[p * 4 + 1] - sp[q * 4 + 1], ez = sp[p * 4 + 2] - sp[q * 4 + 2], er = sp[p * 4 + 3] - sp[q * 4 + 3];
          if (er * er > ex * ex + ey * ey + ez * ez) { if (er > 0) sp[q * 4 + 3] = -1; else sp[p * 4 + 3] = -1; }
        }
      }
      var seen = new Set();
      for (k = 0; k < size; k++) {
        var rad = sp[k * 4 + 3]; if (rad < 0) continue;
        var cx0 = sp[k * 4], cy0 = sp[k * 4 + 1], cz0 = sp[k * 4 + 2];
        var xa = Math.max(Math.floor(cx0 - rad), bx), ya = Math.max(Math.floor(cy0 - rad), by), za = Math.max(Math.floor(cz0 - rad), bz);
        var xb = Math.max(Math.floor(cx0 + rad), xa), yb = Math.max(Math.floor(cy0 + rad), ya), zb = Math.max(Math.floor(cz0 + rad), za);
        for (var wx = xa; wx <= xb; wx++) {
          var ddx = (wx + 0.5 - cx0) / rad; if (ddx * ddx >= 1) continue;
          for (var wy = ya; wy <= yb; wy++) {
            var ddy = (wy + 0.5 - cy0) / rad; if (ddx * ddx + ddy * ddy >= 1) continue;
            for (var wz = za; wz <= zb; wz++) {
              var ddz = (wz + 0.5 - cz0) / rad;
              if (ddx * ddx + ddy * ddy + ddz * ddz >= 1 || wy < MINY || wy >= MINY + H) continue;
              var bk = ((wx - bx) + (wy - by) * w + (wz - bz) * w * hh);
              if (seen.has(bk)) continue; seen.add(bk);
              place(g, wx, wy, wz);
            }
          }
        }
      }
    }
    function place(g, wx, wy, wz) {
      var cur = get(wx, wy, wz);
      if (cur < 0) return;
      if (tuffId < 0) tuffId = NS.States.stateOf('tuff');
      for (var ti = 0; ti < g.targets.length; ti++) {
        if (!g.targets[ti].match(cur, wx, wy, wz)) continue;
        if (ti === 0 && cur === tuffId && g.targets.length === 2) continue;   // stone_ore_replaceables is stone/granite/diorite/andesite: a stone/deepslate ore pair on TUFF takes its deepslate variant (measured: flatgolden)
        var dc = g.discard, keep = dc <= 0 ? true : dc >= 1 ? false : rng.nextFloat() >= dc;
        if (!keep && exposed(wx, wy, wz)) continue;
        set(wx, wy, wz, g.targets[ti].state);
        return;
      }
    }
    function exposed(x, y, z) {
      return get(x + 1, y, z) === 0 || get(x - 1, y, z) === 0 || get(x, y + 1, z) === 0 || get(x, y - 1, z) === 0 || get(x, y, z + 1) === 0 || get(x, y, z - 1) === 0;
    }
    function scattered(g, x, y, z) {
      var n = rng.nextInt(g.size + 1);
      for (var i = 0; i < n; i++) {
        var m = Math.min(i, 7);
        var dx = Math.round((rng.nextFloat() - rng.nextFloat()) * m), dy = Math.round((rng.nextFloat() - rng.nextFloat()) * m), dz = Math.round((rng.nextFloat() - rng.nextFloat()) * m);
        place(g, x + dx, y + dy, z + dz);
      }
    }
    return wr;
  }
  /** isAir: air, cave_air, void_air; anything above the stored column is air for a vertical scan */
  FD.isAir = function (c, x, y, z) {
    var s = c.get(x, y, z);
    if (s < 0) return y >= c.MINY + c.H;
    return s === 0 || s === FD.caveAir();
  };
  var caveAirId = -1;
  FD.caveAir = function () { if (caveAirId < 0) caveAirId = NS.States.stateOf('cave_air'); return caveAirId; };
  var flagCache = new Map();
  function flags(st) {       // 1 liquid, 2 cannot-replace (features_cannot_replace), 4 +leaves/logs (lava_pool_stone_cannot_replace)
    var f = flagCache.get(st);
    if (f === undefined) {
      var n = NS.States.name(st).replace('minecraft:', '').replace(/\[.*$/, '');
      f = (/^(water|lava)$/.test(n) ? 1 : 0) | (/^(bedrock|spawner|chest|trapped_chest|end_portal_frame|end_portal|end_gateway|command_block|barrel|structure_block|jigsaw)$/.test(n) ? 2 : 0) | (/_leaves$|_log$|_wood$|_stem$|_hyphae$/.test(n) ? 4 : 0);
      flagCache.set(st, f);
    }
    return f;
  }
  /** LakeFeature.generate (lava only: the fluid/barrier providers are simple states, so no draws beyond the shape) */
  function lakeFeature(g, x, y, z, c) {
    var r = c.rng, SS = NS.States;
    if (y <= c.MINY + 4) return;
    y -= 4;
    var lava = SS.stateOf('lava'), stone = SS.stateOf('stone'), cave = FD.caveAir();
    var B = new Uint8Array(2048), n = r.nextInt(4) + 4, i, a, b, k;
    for (i = 0; i < n; i++) {
      var d8 = r.nextDouble() * 6 + 3, d9 = r.nextDouble() * 4 + 2, d10 = r.nextDouble() * 6 + 3;
      var d11 = r.nextDouble() * (16 - d8 - 2) + 1 + d8 / 2, d12 = r.nextDouble() * (8 - d9 - 4) + 2 + d9 / 2, d13 = r.nextDouble() * (16 - d10 - 2) + 1 + d10 / 2;
      for (a = 1; a < 15; a++) for (b = 1; b < 15; b++) for (k = 1; k < 7; k++) {
        var q1 = (a - d11) / (d8 / 2), q2 = (k - d12) / (d9 / 2), q3 = (b - d13) / (d10 / 2);
        if (q1 * q1 + q2 * q2 + q3 * q3 < 1) B[(a * 16 + b) * 8 + k] = 1;
      }
    }
    function edge(a, b, k) {
      return !B[(a * 16 + b) * 8 + k] && ((a < 15 && B[((a + 1) * 16 + b) * 8 + k]) || (a > 0 && B[((a - 1) * 16 + b) * 8 + k]) || (b < 15 && B[(a * 16 + b + 1) * 8 + k]) || (b > 0 && B[(a * 16 + b - 1) * 8 + k]) || (k < 7 && B[(a * 16 + b) * 8 + k + 1]) || (k > 0 && B[(a * 16 + b) * 8 + k - 1]));
    }
    var cur;
    for (a = 0; a < 16; a++) for (b = 0; b < 16; b++) for (k = 0; k < 8; k++) if (edge(a, b, k)) {
      cur = c.get(x + a, y + k, z + b); if (cur < 0) cur = 0;
      if (k >= 4 && (flags(cur) & 1)) return;
      if (k < 4 && SS.solid[cur] !== 1 && cur !== lava) return;
    }
    for (a = 0; a < 16; a++) for (b = 0; b < 16; b++) for (k = 0; k < 8; k++) if (B[(a * 16 + b) * 8 + k]) {
      cur = c.get(x + a, y + k, z + b);
      if (cur >= 0 && !(flags(cur) & 2)) c.set(x + a, y + k, z + b, k >= 4 ? cave : lava);
    }
    for (a = 0; a < 16; a++) for (b = 0; b < 16; b++) for (k = 0; k < 8; k++) if (edge(a, b, k) && (k < 4 || r.nextInt(2) !== 0)) {
      cur = c.get(x + a, y + k, z + b);
      if (cur >= 0 && SS.solid[cur] === 1 && !(flags(cur) & 6)) c.set(x + a, y + k, z + b, stone);
    }
  }
  FD.SPECIAL = { lake_lava_underground: lakeFeature, lake_lava_surface: lakeFeature };
  // MathHelper.fastInverseSqrt(double): 0x5FE6EB50C7B537AA - (bits >> 1), then one Newton step; the 64-bit arithmetic done on two 32-bit halves
  var F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer), I32 = new Int32Array(F64.buffer);
  function fastInvSqrt(v) {
    var half = 0.5 * v; F64[0] = v;
    var lo = U32[0], hi = I32[1];
    var slo = ((lo >>> 1) | (hi << 31)) >>> 0, shi = hi >> 1;
    var rlo = (0xC7B537AA - slo) >>> 0, borrow = 0xC7B537AA < slo ? 1 : 0, rhi = (0x5FE6EB50 - shi - borrow) | 0;
    U32[0] = rlo; I32[1] = rhi;
    var y = F64[0];
    return y * (1.5 - half * y * y);
  }
  function javaHash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; }
  var geodeNoise = null, geodeNoiseSeed = null;
  function geodeNoiseFor(seed) {   // DoublePerlinNoiseSampler.create(new ChunkRandom(new AtomicSimpleRandom(worldSeed)), -4, 1.0)
    var key = String(seed);
    if (geodeNoiseSeed === key) return geodeNoise;
    var lr = new NS.Noise.LegacyRandom(BigInt.asIntN(64, BigInt(seed)));
    lr.forkPositional = function () { var s = this.nextLong(); return { fromHashOf: function (name) { return new NS.Noise.LegacyRandom(BigInt.asIntN(64, BigInt(javaHash(name)) ^ s)); } }; };
    geodeNoise = new NS.Noise.Normal(lr, -4, [1.0]); geodeNoiseSeed = key;
    return geodeNoise;
  }
  var invalidGeode = null;
  function geodeFeature(g, x, y, z, c) {
    var r = c.rng, SS = NS.States, G = NS.Gen, i;
    if (!invalidGeode) { invalidGeode = new Uint8Array(SS.count); ['bedrock', 'water', 'lava', 'ice', 'packed_ice', 'blue_ice'].forEach(function (n) { var b = SS.stateOf(n); for (var s = 0; s < SS.count; s++) if (SS.name(s) === n) invalidGeode[s] = 1; }); }
    var cave = FD.caveAir(), noise = geodeNoiseFor(G.seed64 !== undefined ? G.seed64 : G.seed);
    var nPts = r.nextInt(2) + 3, wallMax = 6, d12 = nPts / wallMax;
    var kFill = 1 / Math.sqrt(1.7), kInner = 1 / Math.sqrt(2.2 + d12), kMid = 1 / Math.sqrt(3.2 + d12), kOuter = 1 / Math.sqrt(4.2 + d12);
    var kCrack = 1 / Math.sqrt(2.0 + r.nextDouble() / 2 + (nPts > 3 ? d12 : 0));
    var crack = Math.fround(r.nextFloat()) < 0.95, bad = 0, pts = [], cr = [];
    for (i = 0; i < nPts; i++) {
      var ox = r.nextInt(3) + 4, oy = r.nextInt(3) + 4, oz = r.nextInt(3) + 4;
      var px = x + ox, py = y + oy, pz = z + oz, s0 = c.get(px, py, pz);
      if (s0 < 0) s0 = 0;
      if (s0 === 0 || s0 === cave || invalidGeode[s0]) { if (++bad > 1) return; }
      pts.push([px, py, pz, r.nextInt(2) + 1]);
    }
    if (crack) {
      var cd = r.nextInt(4), c2 = nPts * 2 + 1;
      if (cd === 0) cr = [[x + c2, y + 7, z], [x + c2, y + 5, z], [x + c2, y + 1, z]];
      else if (cd === 1) cr = [[x, y + 7, z + c2], [x, y + 5, z + c2], [x, y + 1, z + c2]];
      else if (cd === 2) cr = [[x + c2, y + 7, z + c2], [x + c2, y + 5, z + c2], [x + c2, y + 1, z + c2]];
      else cr = [[x, y + 7, z], [x, y + 5, z], [x, y + 1, z]];
    }
    var basalt = SS.stateOf('smooth_basalt'), calcite = SS.stateOf('calcite'), amethyst = SS.stateOf('amethyst_block'), budding = SS.stateOf('budding_amethyst');
    var pot = 0;
    function setIf(wx, wy, wz, st) { var cur = c.get(wx, wy, wz); if (cur >= 0 && !(flags(cur) & 2)) c.set(wx, wy, wz, st); }
    for (var zz = z - 16; zz <= z + 16; zz++) for (var yy = y - 16; yy <= y + 16; yy++) for (var xx = x - 16; xx <= x + 16; xx++) {
      var nv = noise.get(xx, yy, zz) * 0.05, sum = 0, sumC = 0, k;
      for (k = 0; k < pts.length; k++) { var dx = xx - pts[k][0], dy = yy - pts[k][1], dz = zz - pts[k][2]; sum += fastInvSqrt(dx * dx + dy * dy + dz * dz + pts[k][3]) + nv; }
      for (k = 0; k < cr.length; k++) { var ex = xx - cr[k][0], ey = yy - cr[k][1], ez = zz - cr[k][2]; sumC += fastInvSqrt(ex * ex + ey * ey + ez * ez + 2) + nv; }
      if (sum < kOuter) continue;
      if (crack && sumC >= kCrack && sum < kFill) setIf(xx, yy, zz, 0);
      else if (sum >= kFill) setIf(xx, yy, zz, 0);
      else if (sum >= kInner) {
        var alt = Math.fround(r.nextFloat()) < 0.083;
        setIf(xx, yy, zz, alt ? budding : amethyst);
        if (alt && Math.fround(r.nextFloat()) < 0.35) pot++;
      }
      else if (sum >= kMid) setIf(xx, yy, zz, calcite);
      else setIf(xx, yy, zz, basalt);
    }
    for (i = 0; i < pot; i++) r.nextInt(4);   // Util.getRandom(innerBlocks): the draw only (the bud blocks themselves are owed)
  }
  FD.SPECIAL.amethyst_geode = geodeFeature;
  // RandomPatchFeature (1.18.2): per try, pos = origin + (nextInt(xz+1)-nextInt(xz+1), nextInt(y+1)-nextInt(y+1), nextInt(xz+1)-nextInt(xz+1)), left to right; the inner placed feature
  // is a block_predicate_filter (no draws) then the feature. patch_dead_bush: 4 tries, spread 7/3, simple_block dead_bush (canPlaceAt: sand/terracotta/dirt/coarse_dirt/podzol below).
  // patch_cactus: 10 tries, block_column of 1..3 cactus, height biased_to_bottom = nextInt(nextInt(3)+1)+1; filter: air and Cactus.canPlaceAt (no solid horizontal neighbour, sand below).
  function nm(c, x, y, z) { var s = c.get(x, y, z); return s < 0 ? '' : s === 0 ? 'air' : NS.States.name(s).replace(/^minecraft:/, '').replace(/\[.*$/, ''); }
  var deadOn = /^(sand|red_sand|terracotta|[a-z_]+_terracotta|dirt|coarse_dirt|podzol)$/;
  function randomPatch(c, x, y, z, tries, one, xz, ys) {
    var r = c.rng, a = (xz === undefined ? 7 : xz) + 1, b = (ys === undefined ? 3 : ys) + 1;
    for (var t = 0; t < tries; t++) {
      var px = x + r.nextInt(a) - r.nextInt(a), py = y + r.nextInt(b) - r.nextInt(b), pz = z + r.nextInt(a) - r.nextInt(a);
      one(c, px, py, pz);
    }
  }
  function deadBushFeature(g, x, y, z, c) {
    randomPatch(c, x, y, z, 4, function (c2, px, py, pz) {
      if (nm(c2, px, py, pz) !== 'air' || !deadOn.test(nm(c2, px, py - 1, pz))) return;
      c2.set(px, py, pz, NS.States.stateOf('dead_bush'));
    });
  }
  function cactusFeature(g, x, y, z, c) {
    randomPatch(c, x, y, z, 10, function (c2, px, py, pz) {
      if (nm(c2, px, py, pz) !== 'air') return;
      var SR = NS.States, b = nm(c2, px, py - 1, pz);
      if (b !== 'sand' && b !== 'red_sand' && b !== 'cactus') return;
      var d = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var i = 0; i < 4; i++) { var s = c2.get(px + d[i][0], py, pz + d[i][1]); if (s > 0 && (SR.solid[s] === 1 || nm(c2, px + d[i][0], py, pz + d[i][1]) === 'lava')) return; }
      var up = nm(c2, px, py + 1, pz); if (up === 'water' || up === 'lava') return;
      var h = c2.rng.nextInt(c2.rng.nextInt(3) + 1) + 1, cid = SR.stateOf('cactus');
      for (var k = 0; k < h; k++) { if (nm(c2, px, py + k, pz) !== 'air') break; c2.set(px, py + k, pz, cid); }
    });
  }
  // patch_grass (32 tries, grass) and patch_tall_grass (96 tries, tall_grass): inner filter IS_AIR then SimpleBlockFeature (canPlaceAt: DIRT-tag block below; tall: air above too)
  var dirtTag = /^(grass_block|dirt|coarse_dirt|podzol|farmland|moss_block|rooted_dirt|mycelium|mud|muddy_mangrove_roots)$/;
  function grassPatch(tries, tall) {
    return function (g, x, y, z, c) {
      randomPatch(c, x, y, z, tries, function (c2, px, py, pz) {
        if (nm(c2, px, py, pz) !== 'air' || !dirtTag.test(nm(c2, px, py - 1, pz))) return;
        if (tall) {
          if (nm(c2, px, py + 1, pz) !== 'air') return;
          c2.set(px, py, pz, NS.States.stateOf('tall_grass')); c2.set(px, py + 1, pz, NS.States.withLocal('tall_grass', 0));
        } else c2.set(px, py, pz, NS.States.stateOf('grass'));
      });
    };
  }
  // flower_plain (flower_plains' feature): random patch 64 tries, spread 6/2; per try a block_predicate_filter(air) then SimpleBlockFeature, whose
  // NoiseThresholdBlockStateProvider draws FIRST (then canPlaceAt = DIRT tag below). The noise is DoublePerlinNoiseSampler.create(ChunkRandom(AtomicSimpleRandom(2345)), [firstOctave 0, amp 1]),
  // sampled at pos * 0.005; < -0.8 picks a tulip (Util.getRandom), else nextFloat() < 0.33333334 picks poppy/azure_bluet/oxeye_daisy/cornflower, else dandelion.
  var flowerNoise = null;
  function flowerNz() {
    if (flowerNoise) return flowerNoise;
    var N = NS.Noise, r = new N.LegacyRandom(2345n), T = NS.NetherTerrain;
    r.forkPositional = function () {
      var s = r.nextLong();
      return { fromHashOf: function (name) { return new N.LegacyRandom(BigInt(T.javaHash(name)) ^ s); } };
    };
    return (flowerNoise = new N.Normal(r, 0, [1]));
  }
  function flowerPlain(g, x, y, z, c) {
    var SR = NS.States, nz = flowerNz(), lows = ['orange_tulip', 'red_tulip', 'pink_tulip', 'white_tulip'].map(function (n) { return SR.stateOf(n); }),
      highs = ['poppy', 'azure_bluet', 'oxeye_daisy', 'cornflower'].map(function (n) { return SR.stateOf(n); }), dande = SR.stateOf('dandelion');
    randomPatch(c, x, y, z, 64, function (c2, px, py, pz) {
      if (nm(c2, px, py, pz) !== 'air') return;
      var n = nz.get(px * 0.005, py * 0.005, pz * 0.005), st;
      if (n < Math.fround(-0.8)) st = lows[c2.rng.nextInt(4)];
      else st = c2.rng.nextFloat() < Math.fround(0.33333334) ? highs[c2.rng.nextInt(4)] : dande;
      if (dirtTag.test(nm(c2, px, py - 1, pz))) c2.set(px, py, pz, st);
    }, 6, 2);
  }
  FD.SPECIAL.flower_plains = flowerPlain;
  // trees_plains: RandomSelectorFeature (fancy_oak_bees_005 when nextFloat() < 0.33333334, else oak_bees_005) -> the tree generator of 04k. The generator writes
  // into 16x16 chunk scratch windows (its purity rule), so the tree runs once per window of the 3x3 around its chunk: the window holding the trunk FIRST, drawing
  // from the vanilla stream, the others REPLAYING those draws (a tree is one shape however many windows it is cut into).
  function treesPlains(g, x, y, z, c) {
    treeSelect(c, x, y, z, c.rng.nextFloat() < Math.fround(0.33333334) ? 'fancy_oak_bees_005' : 'oak_bees_005');
  }
  // trees_windswept_hills: random_selector [spruce_checked 0.666, fancy_oak_checked 0.1] default oak_checked (each draw nextFloat in order, first hit wins)
  function treesWindswept(g, x, y, z, c) {
    var r = c.rng;
    treeSelect(c, x, y, z, r.nextFloat() < Math.fround(0.666) ? 'spruce' : r.nextFloat() < Math.fround(0.1) ? 'fancy_oak' : 'oak');
  }
  function treeSelect(c, x, y, z, name) {
    var F = NS.Features, r = c.rng, MINY = c.MINY, HH = NS.CFG.CHUNK_H, gen = F.compile(name);
    if (!c.survive(x, y, z)) return;               // the *_checked placement: would_survive(sapling), after the selector drew
    if (!gen || gen.kind !== 'tree') return;
    var log = [], pos = 0, base = r, mode = 0;
    var rec = {
      nextInt: function (b) { if (mode) return pos < log.length ? log[pos++] : 0; var v = base.nextInt(b); log.push(v); return v; },
      nextFloat: function () { if (mode) return pos < log.length ? log[pos++] : 0; var v = base.nextFloat(); log.push(v); return v; }
    };
    var tcx = x >> 4, tcz = z >> 4, order = [[0, 0]], dx, dz;
    for (dz = -1; dz <= 1; dz++) for (dx = -1; dx <= 1; dx++) if (dx || dz) order.push([dx, dz]);
    var y0 = Math.max(MINY + 1, y - 4), y1 = Math.min(MINY + HH - 1, y + 48);
    for (var w = 0; w < order.length; w++) {
      var cx = tcx + order[w][0], cz = tcz + order[w][1], SB = new Uint16Array(256 * HH), yy, lz, lx;
      for (yy = y0; yy <= y1; yy++) for (lz = 0; lz < 16; lz++) for (lx = 0; lx < 16; lx++) { var s0 = c.get((cx << 4) + lx, yy, (cz << 4) + lz); SB[((yy - MINY) << 8) | (lz << 4) | lx] = s0 > 0 ? s0 : 0; }
      var before = SB.slice();
      mode = w ? 1 : 0; pos = 0;
      var n = gen.run(SB, cx, cz, x, y, z, rec);
      if (!w && n <= 0) return;                    // the trunk window refused: no tree anywhere (the draws were made)
      for (yy = y0; yy <= y1; yy++) for (lz = 0; lz < 16; lz++) for (lx = 0; lx < 16; lx++) {
        var k = ((yy - MINY) << 8) | (lz << 4) | lx;
        if (SB[k] !== before[k]) c.set((cx << 4) + lx, yy, (cz << 4) + lz, SB[k]);
      }
    }
  }
  treesPlains.survive = function (c, x, y, z) { return dirtTag.test(nm(c, x, y - 1, z)); };
  treesWindswept.survive = treesPlains.survive;
  FD.SPECIAL.trees_plains = treesPlains;
  FD.SPECIAL.trees_windswept_hills = treesWindswept;
  FD.SPECIAL.patch_grass_plain = grassPatch(32, false);
  FD.SPECIAL.patch_grass_badlands = grassPatch(32, false);   // patch_grass: 32 tries spread 7/3, grass on air with a DIRT-tag block below
  // flower_default: random patch 64 tries, weighted provider (poppy 2, dandelion 1: nextInt(3) drawn per air cell BEFORE canPlaceAt)
  FD.SPECIAL.flower_default = function (g, x, y, z, c) {
    var SR = NS.States, poppy = SR.stateOf('poppy'), dande = SR.stateOf('dandelion');
    randomPatch(c, x, y, z, 64, function (c2, px, py, pz) {
      if (nm(c2, px, py, pz) !== 'air') return;
      var st = c2.rng.nextInt(3) < 2 ? poppy : dande;
      if (dirtTag.test(nm(c2, px, py - 1, pz))) c2.set(px, py, pz, st);
    });
  };
  // patch_pumpkin: 96 tries, pumpkin on air above a grass_block (no draws besides the patch offsets)
  FD.SPECIAL.patch_pumpkin = function (g, x, y, z, c) {
    var pk = NS.States.stateOf('pumpkin');
    randomPatch(c, x, y, z, 96, function (c2, px, py, pz) { if (nm(c2, px, py, pz) === 'air' && nm(c2, px, py - 1, pz) === 'grass_block') c2.set(px, py, pz, pk); });
  };
  FD.SPECIAL.patch_tall_grass_2 = grassPatch(96, true);
  FD.SPECIAL.patch_dead_bush_2 = function (g, x, y, z, c) { deadBushFeature(g, x, y, z, c); };
  FD.SPECIAL.patch_cactus_desert = cactusFeature;
  /** FD.order: the order the real server decorated the chunks in (a source's writes depend on what an earlier source left in the same cells) */
  FD.debugRun = function (cx, cz) { var ctx = { wr: new Map(), bx: (cx << 4) - 32, bz: (cz << 4) - 32 }; runSource(cx, cz, ctx); return ctx.wr; };
  FD.R = 2;   // sources run per chunk: the (2R+1)^2 chunks around it, in server order (#13607: a source reads what sources 2 chunks away left; R 2 = tunnelers 3463 -> 3395, R 3 and 4 measured identical)
  FD.order = function (a, b) { return (a.x * a.x + a.z * a.z) - (b.x * b.x + b.z * b.z) || (b.x - a.x) || (a.z - b.z); };   // forceload tickets are served nearest-the-origin first (measured: tunnelers 22.7k -> 5.4k); ties by -x then z
  /** write the 3x3 sources' placements that land inside chunk (cx,cz) into SB (the layer stack is already there) */
  FD.apply = function (SB, cx, cz) {
    var G = NS.Gen, seedKey = String(G.seed64 !== undefined ? G.seed64 : G.seed) + '|' + G.FLAT_BIOME + '|' + JSON.stringify(G.FLAT_OVERRIDES || {});
    if (FD.seedKey !== seedKey) { FD.cache.clear(); FD.seedKey = seedKey; }
    var x0 = cx << 4, z0 = cz << 4, n = 0, k = cx + ',' + cz, wr = FD.cache.get(k);
    if (!wr) {
      var R = FD.R, mg = (R + 1) * 16, ctx = { wr: new Map(), bx: x0 - mg, bz: z0 - mg, W: mg * 2 + 16 }, srcs = [];
      for (var dz = -R; dz <= R; dz++) for (var dx = -R; dx <= R; dx++) srcs.push({ dx: dx, dz: dz, x: cx + dx, z: cz + dz });
      srcs.sort(FD.order);
      for (var i = 0; i < srcs.length; i++) runSource(cx + srcs[i].dx, cz + srcs[i].dz, ctx);
      wr = ctx.wr; FD.cache.set(k, wr); if (FD.cache.size > 40) FD.cache.delete(FD.cache.keys().next().value);
    }
    var R2 = FD.R, mg = (R2 + 1) * 16, W = mg * 2 + 16;
    wr.forEach(function (st, key) {
      var lx = key % W, lz = ((key / W) | 0) % W, ly = (key / (W * W)) | 0;
      var x = lx + x0 - mg, z = lz + z0 - mg;
      if (x < x0 || x > x0 + 15 || z < z0 || z > z0 + 15) return;
      SB[(ly << 8) | ((z - z0) << 4) | (x - x0)] = st; n++;
    });
    return n;
  };
})(MCL);
