// 04p_feat_cold.js — the COLD and CAVE feature generators (PLAN W8d).
//
// Eleven of the 36 feature types, split across two climates that have nothing in common except
// the shape of the problem: icebergs, spikes, patches and the freeze pass on the surface;
// dripstone, lichen, vines and huge mushrooms underground and under the canopy.
//
// ── ⚠ THE RULE THAT DECIDES EVERY DESIGN CHOICE IN THIS FILE ─────────────────────────────────
//
// `run` is called ONCE PER TARGET CHUNK the feature can reach, with the SAME (x, y, z) and an
// identically seeded rng, and only the writes that land in that target survive. So the SHAPE a
// feature computes must be a pure function of its arguments, or the same iceberg comes out as
// two different icebergs in two neighbouring chunks and the seam is permanent.
//
// That splits every read in this file into two kinds, and getting the split wrong is the one
// bug worth being paranoid about:
//
//   * a read that decides WHAT THE FEATURE IS — where the cave ceiling is, whether this column
//     is deep enough for an iceberg, which faces a lichen has — must be PURE. It goes through
//     `Column.height` and `Caves.carve`, both of which are functions of (seed, position) and
//     answer the same in every target. `A.getBlock` is NOT allowed here: it returns -1 outside
//     the target chunk, so a decision made from it changes with the target.
//   * a read that decides WHETHER ONE CELL MAY BE OVERWRITTEN is the target chunk's own
//     business, exactly as the header of 04j describes, and `A.getBlock` is right for it. A -1
//     simply means "not mine", and `A.setBlock` would have clipped it anyway.
//
// ⚠ The same rule forbids letting a `getBlock` result change how much rng is consumed. Every
// loop below draws its randoms in a fixed order and then decides what to do with them; an early
// `break` on a block read would desynchronise the two targets' rng and tear the feature in half.
//
// ── ⚠ WHY `Caves.carve` AND NOT THE REAL BLOCKS ──────────────────────────────────────────────
//
// `Caves.carve` is the un-interpolated point query, and 04b warns that the chunk path (a 4-block
// lattice, interpolated) is the authority on what the world actually looks like. The two
// disagree near a cave wall. That is survivable HERE and nowhere else, because the per-cell
// write gate is the real blocks: where the oracle says "cave" and the world says "stone", the
// gate rejects the write and the feature is simply thinner. It never puts dripstone inside rock.
//
// ── WHAT IS APPROXIMATED, NAMED RATHER THAN HIDDEN ───────────────────────────────────────────
//
// Vanilla's generators are compiled Java and cannot be checked from here, so these reproduce the
// SHAPE — a tapering packed-ice spike, a hollow-ringed red mushroom cap, lichen coating a cave
// wall — and not the exact random sequence. Each generator's comment says where it diverges.
(function (NS) {
  'use strict';

  var F = NS.Features;
  var A = F.api;

  // ── block states ───────────────────────────────────────────────────────────────────────────
  //
  // ⚠ Resolved at COMPILE time (inside the makers), never at load time: `States` is not built
  // until `Reg.init` runs, which is long after this file is evaluated.
  var S = null;
  function states() {
    if (S) return S;
    S = {
      water: A.stateOf('water'),
      lava: A.stateOf('lava'),
      ice: A.stateOf('ice'),
      packedIce: A.stateOf('packed_ice'),
      blueIce: A.stateOf('blue_ice'),
      snowBlock: A.stateOf('snow_block'),
      snow1: NS.States.withLocal('snow', 0),          // snow[layers=1]
      dripstone: A.stateOf('dripstone_block'),
      stone: A.stateOf('stone'),
      cobblestone: A.stateOf('cobblestone'),
    };
    if (!S.packedIce || !S.snow1 || !S.dripstone) throw new Error('04p: the registry has no ice/snow/dripstone blocks');
    return S;
  }

  // ⚠ THE PROPERTY PROBLEM, AND THE ONE PLACE THIS FILE IS ALLOWED TO DO ARITHMETIC ON STATES.
  //
  // A vine with no face set renders as nothing, and a glow lichen with no face set is invisible
  // — for these two the properties ARE the feature, and "place the default state" would be the
  // silent hole the plan forbids. But the runtime registry deliberately does not carry property
  // NAMES (02c: 900 blocks of them is 40 KB nobody needs), and `WG.stateOf` only knows the
  // handful of `{Name, Properties}` nodes that literally appear in Mojang's worldgen JSON —
  // which for `vines` and `glow_lichen` is none, because their configs are `{}`.
  //
  // So the local index is computed here, from the ordering 02c and pack-worldgen both state:
  // properties in DECLARATION order with the LAST varying fastest, and a boolean enumerating as
  // [true, false] — true is 0, false is 1. The strides below are the declared orders:
  //     vine        east north south up west                 (32 states, default 31 = all false)
  //     glow_lichen down east north south up waterlogged west (128,      default 127 = all false)
  // Both defaults fall out of the arithmetic as all-ones, which is the cheap proof that the
  // strides are right, and `withLocal` clamps anything that is not.
  function vineState(up, north, east, south, west) {
    return NS.States.withLocal('vine',
      (east ? 0 : 16) + (north ? 0 : 8) + (south ? 0 : 4) + (up ? 0 : 2) + (west ? 0 : 1));
  }
  function lichenState(down, up, north, east, south, west) {
    return NS.States.withLocal('glow_lichen',
      (down ? 0 : 64) + (east ? 0 : 32) + (north ? 0 : 16) + (south ? 0 : 8) +
      (up ? 0 : 4) + /* waterlogged=false */ 2 + (west ? 0 : 1));
  }
  // pointed_dripstone: thickness [tip_merge tip frustum middle base], vertical_direction [up
  // down], waterlogged [true false]. Default 5 = tip/up/dry, which the arithmetic reproduces.
  var TIP = 1, FRUSTUM = 2, MIDDLE = 3, BASE = 4;
  function dripState(thickness, down) {
    return NS.States.withLocal('pointed_dripstone', thickness * 4 + (down ? 2 : 0) + 1);
  }

  // ── providers the shared API does not have ─────────────────────────────────────────────────
  //
  // `A.intProvider` covers the integer shapes. The dripstone configs are the only place in the
  // roster that use FLOAT providers, so their two forms live here rather than in 04j.
  function floatProvider(v, what) {
    if (typeof v === 'number') { var k = +v; return function () { return k; }; }
    if (!v || !v.type) throw new Error(what + ': missing float provider');
    var t = v.type.replace('minecraft:', '');
    if (t === 'constant') { var c = +v.value; return function () { return c; }; }
    if (t === 'uniform') {
      var lo = +v.value.min_inclusive, hi = +v.value.max_exclusive;
      return function (r) { return lo + r.nextFloat() * (hi - lo); };
    }
    if (t === 'clamped_normal') {
      // ⚠ the Rng has no gaussian, so this is the sum of three uniforms — variance 1/4, hence
      // the x2 — which is close enough for a value that only biases a wetness roll.
      var mean = +v.value.mean, dev = +v.value.deviation, mn = +v.value.min, mx = +v.value.max;
      return function (r) {
        var g = (r.nextFloat() + r.nextFloat() + r.nextFloat() - 1.5) * 2;
        var x = mean + dev * g;
        return x < mn ? mn : (x > mx ? mx : x);
      };
    }
    throw new Error(what + ': unsupported float provider ' + v.type);
  }

  /**
   * The exact state behind a `simple_state_provider`, PROPERTIES INCLUDED.
   *
   * `A.stateProvider` matches blocks by name and drops the properties (04j says so), which is
   * harmless for a flower and wrong for a mushroom cap, whose `down=false, up=true` is the
   * difference between a cap and a solid cube of cap texture. `WG.stateOf` resolves the exact
   * node when the build packed it — which it did, because these nodes are IN the feature config.
   */
  function exactState(v, what) {
    if (v && typeof v.type === 'string' && v.type.indexOf('simple_state_provider') >= 0 &&
        v.state && v.state.Properties && NS.WG) {
      var st = NS.WG.stateOf(v.state);
      if (st) return function () { return st; };
    }
    return A.stateProvider(v, what);
  }

  // ── the pure terrain oracle ────────────────────────────────────────────────────────────────
  //
  // "Is (x, y, z) open?" answered without touching a chunk: above the column's surface it is air
  // or water, below it, it is open exactly where a carver took it. See the header for why this
  // and not `A.getBlock`.
  //
  // ⚠ AND IT IS MEMOISED, because it is the only expensive thing in this file. `Column.height`
  // is a full climate evaluation — six noises — and a lichen asks about six neighbouring columns
  // for every cell it paints, times ~1300 lichen placements per target chunk. The same
  // direct-mapped table W8's `biomeAtMemo` used in 04j, and safe for the same reason: the height is a
  // function of (seed, x, z) alone, so a hit is always correct and only a 65536-block key alias
  // can miss, which no chunk's neighbourhood spans.
  var HC = 4096, hKey = new Int32Array(HC), hHas = new Uint8Array(HC), hVal = new Int32Array(HC);
  function heightAt(x, z) {
    var k = (((x * 0x9E3779B1) ^ (z * 0x85EBCA77)) >>> 20) & (HC - 1);
    var key = ((x & 0xFFFF) * 65536 + (z & 0xFFFF)) | 0;
    if (hHas[k] === 1 && hKey[k] === key) return hVal[k];
    var v = NS.Column.height(x, z);
    hKey[k] = key; hHas[k] = 1; hVal[k] = v;
    return v;
  }
  function openAt(x, y, z) {
    if (y > heightAt(x, z)) return 1;
    return (NS.Caves && NS.Caves.G) ? NS.Caves.carve(x, y, z) : 0;
  }
  function rockAt(x, y, z) {
    return (y <= heightAt(x, z) && !openAt(x, y, z)) ? 1 : 0;
  }
  /** Is this column inside the chunk being written? Only ever used to skip WORK, never rng. */
  function mine(cx, cz, x, z) { return (x >> 4) === cx && (z >> 4) === cz; }

  /**
   * The surface biome at QUART resolution, memoised — vanilla's own granularity for a biome
   * lookup, and the only resolution `freeze_top_layer` needs to decide whether a column is cold.
   *
   * ⚠ It does NOT reuse `Features.biomeAtMemo` — which no longer exists, deleted with the rest
   * of W8's surface-only biome lookup when the chunk grew a real biome volume (D-180). The
   * reason it did not is still worth writing down, because this table repeats its shape: that
   * memo's key was `(x & 0xFFFF) * 65536 + (z & 0xFFFF)`, which for a negative coordinate is a
   * number above 2^31 stored into an Int32Array — it came back wrapped negative and never
   * compared equal to the freshly computed key, so west or north of the origin the memo missed
   * every single time. 256 columns cost 6.5 ms through it and 0.5 ms through this one. The `|0`
   * below is the whole fix; the same wrap is applied to both sides of the comparison.
   */
  var BC = 1024, bKey = new Int32Array(BC), bHas = new Uint8Array(BC), bVal = new Int32Array(BC);
  function biomeQuartAt(x, z) {
    var qx = x >> 2, qz = z >> 2;
    var k = (((qx * 0x9E3779B1) ^ (qz * 0x85EBCA77)) >>> 20) & (BC - 1);
    var key = ((qx & 0xFFFF) * 65536 + (qz & 0xFFFF)) | 0;
    if (bHas[k] === 1 && bKey[k] === key) return bVal[k];
    var v = NS.Climate.surfaceBiomeAt(qx << 2, qz << 2);
    bKey[k] = key; bHas[k] = 1; bVal[k] = v;
    return v;
  }
  /** The first rock at or above y, within `range`, or -2147483648. Pure. */
  function ceilingFrom(x, y, z, range) {
    for (var i = 0; i <= range; i++) if (rockAt(x, y + i, z)) return y + i;
    return -2147483648;
  }
  /** The first rock at or below y, within `range`, or -2147483648. Pure. */
  function floorFrom(x, y, z, range) {
    for (var i = 0; i <= range; i++) if (rockAt(x, y - i, z)) return y - i;
    return -2147483648;
  }

  /** Cells a feature may grow into: air, or water where the feature is amphibious. */
  function fillable(st, wet) { return st === 0 || (wet && st === states().water); }

  // ── ICEBERG ────────────────────────────────────────────────────────────────────────────────
  //
  // Two configured features, `iceberg_packed` and `iceberg_blue`, differing only in the state.
  //
  // ⚠ The placement is `rarity_filter -> in_square -> biome` with NO heightmap, so the y it is
  // handed is 0. Vanilla's `IcebergFeature` ignores it too and works from the sea level, and so
  // does this. The berg is a stack of jittered ellipses tapering both ways from the waterline,
  // capped with snow — vanilla's is built from a signum noise field with random cutouts, which
  // gives a craggier silhouette than this does. RULED deviation: docs/decisions/14484-blueice-iceberg-rulings.md
  F.register('iceberg', function (cfg, name) {
    var ice = exactState({ type: 'simple_state_provider', state: cfg.state }, name + '.state')();
    if (!ice) throw new Error(name + ': iceberg has no state');
    var SS = states();
    return {
      kind: 'iceberg', reach: 14,
      run: function (SB, cx, cz, x, y, z, r) {
        var sea = F.G.params.seaLevel;
        // pure gate: an iceberg belongs over open water, not on a beach
        if (NS.Column.height(x, z) > sea - 5) return 0;
        var rad = 4 + r.nextInt(9);                 // 4..12
        var up = 4 + r.nextInt(8);                  // 4..11 above the waterline
        var down = 3 + r.nextInt(6);                // 3..8 below it
        var lean = (r.nextFloat() - 0.5) * 0.6;     // the whole berg tips a little
        var n = 0;
        for (var dy = -down; dy <= up; dy++) {
          var t = dy >= 0 ? 1 - dy / (up + 1) : 1 - (-dy) / (down + 1.5);
          var rr = rad * t;
          if (rr < 0.7) continue;
          var ox = lean * dy, oz = -lean * dy;
          var top = (dy === up);
          for (var dx = -rad; dx <= rad; dx++) {
            for (var dz = -rad; dz <= rad; dz++) {
              var fx = dx - ox, fz = dz - oz;
              if (fx * fx + fz * fz > rr * rr) continue;
              var cur = A.getBlock(SB, cx, cz, x + dx, sea + dy, z + dz);
              if (cur !== 0 && cur !== SS.water) continue;
              n += A.setBlock(SB, cx, cz, x + dx, sea + dy, z + dz, top ? SS.snowBlock : ice);
            }
          }
        }
        return n;
      },
    };
  });

  // ── VOID START PLATFORM (#13607) ───────────────────────────────────────────────────────────
  // Vanilla's `VoidStartPlatformFeature` (the_void's TOP_LAYER_MODIFICATION feature): in the chunks within
  // Chebyshev distance 1 of chunk (0,0) it writes stone on y = minBuildHeight + 3 for every column within 16 of
  // (8,8), the (8,y,8) block cobblestone. Pure and exact: no rng, a fixed y (the feature origin is the chunk
  // start at the world floor, not a heightmap y, and MC-Lite's chain starts at y 0, so the y is the world floor
  // here). Writes through the clipped setBlock like every other feature.
  F.register('void_start_platform', function (cfg, name) {
    return {
      kind: 'void_start_platform', reach: 17, floorFixed: true,
      run: function (SB, cx, cz, x, y, z, r) {
        var SS = states(), pcx = x >> 4, pcz = z >> 4;
        if (Math.max(Math.abs(pcx), Math.abs(pcz)) > 1) return 0;
        var wy = NS.CFG.WORLD_MIN_Y + 3, n = 0;
        for (var zz = pcz << 4; zz <= (pcz << 4) + 15; zz++) for (var xx = pcx << 4; xx <= (pcx << 4) + 15; xx++) {
          if (Math.max(Math.abs(xx - 8), Math.abs(zz - 8)) > 16) continue;
          n += A.setBlock(SB, cx, cz, xx, wy, zz, (xx === 8 && zz === 8) ? SS.cobblestone : SS.stone);
        }
        return n;
      }
    };
  });

  // ── ICE SPIKE ──────────────────────────────────────────────────────────────────────────────
  //
  // Vanilla's `IceSpikeFeature`, which is what the ice spikes biome is named for: a tapering
  // packed-ice column of height 7..10 and radius 1..3, thinned by a 0.75 roll on its outermost
  // ring, plus a stub of column driven back down into the ground so the spike is rooted.
  //
  // ⚠ Vanilla first walks down to solid ground and refuses unless it lands on a snow block. That
  // read cannot be pure (it is a block read at a position that may be in another chunk), so the
  // ground comes from the heightmap instead — which is where the `heightmap: MOTION_BLOCKING`
  // modifier already put the y — and the snow-block test is dropped. It costs nothing in
  // practice: the only biome that lists this feature has a snow-block surface everywhere.
  F.register('ice_spike', function (cfg, name) {
    var SS = states();
    return {
      kind: 'ice_spike', reach: 5,
      run: function (SB, cx, cz, x, y, z, r) {
        var base = y - 1;                            // the top solid block under the placement
        // ⚠ AUDIT #14008: vanilla's draw order is lift `up(nextInt(4))`, THEN height, THEN radius
        var lift = r.nextInt(4);
        var h = r.nextInt(4) + 7;
        var rad = ((h / 4) | 0) + r.nextInt(2);
        // vanilla's rare floating spike, drawn here so the rng stays in step either way
        var high = (rad > 1 && r.nextInt(60) === 0) ? 10 + r.nextInt(30) : 0;
        base += lift + high;
        var n = 0;
        for (var k = 0; k < h; k++) {
          var f = (1 - k / h) * rad;
          var l = Math.ceil(f);
          for (var dx = -l; dx <= l; dx++) {
            var f1 = Math.abs(dx) - 0.25;
            for (var dz = -l; dz <= l; dz++) {
              var f2 = Math.abs(dz) - 0.25;
              var edge = (dx === -l || dx === l || dz === -l || dz === l);
              var keep = r.nextFloat() <= 0.75;      // drawn every cell: see the header
              if (dx === 0 && dz === 0) keep = true;
              else if (f1 * f1 + f2 * f2 > f * f) continue;
              else if (edge && !keep) continue;
              n += put(SB, cx, cz, x + dx, base + k, z + dz, SS);
              if (k !== 0 && l > 1) n += put(SB, cx, cz, x + dx, base - k, z + dz, SS);
            }
          }
        }
        // the root, vanilla's walk (IceSpikeFeature): from base-1 down to y>50, jump nextInt(5)+1 every
        // `cnt` cells; inner corners draw nextInt(5), the rest start at 50. Stops on anything not soft/packed ice.
        var k1 = rad - 1 < 0 ? 0 : (rad - 1 > 1 ? 1 : rad - 1);
        var dirt = F.tagSets()['minecraft:dirt'];
        for (var ax = -k1; ax <= k1; ax++) {
          for (var az = -k1; az <= k1; az++) {
            var yy = base - 1, cnt = (Math.abs(ax) === 1 && Math.abs(az) === 1) ? r.nextInt(5) : 50;
            while (yy > 50) {
              var c2 = A.getBlock(SB, cx, cz, x + ax, yy, z + az);
              if (c2 < 0) break;
              if (c2 !== 0 && dirt[c2] !== 1 && c2 !== SS.snowBlock && c2 !== SS.ice && c2 !== SS.packedIce) break;
              n += A.setBlock(SB, cx, cz, x + ax, yy, z + az, SS.packedIce);
              yy--;
              if (--cnt <= 0) { yy -= r.nextInt(5) + 1; cnt = r.nextInt(5); }
            }
          }
        }
        return n;
      },
    };
    /** One spike cell: packed ice over anything soft, nothing over stone. */
    function put(SB, cx, cz, wx, wy, wz, SS) {
      var cur = A.getBlock(SB, cx, cz, wx, wy, wz);
      if (cur < 0) return 0;
      if (cur !== 0 && F.tagSets()['minecraft:dirt'][cur] !== 1 && cur !== SS.snowBlock && cur !== SS.ice) return 0;
      return A.setBlock(SB, cx, cz, wx, wy, wz, SS.packedIce);
    }
  });

  // ── ICE PATCH ──────────────────────────────────────────────────────────────────────────────
  //
  // A disk in everything but name — `{state, radius, half_height, targets}` is the disk config —
  // and vanilla's `IcePatchFeature` is `DiskFeature` with a snow-block precondition. Same
  // treatment as the spike: the precondition is dropped, the shape is not.
  //
  // ⚠ The targets are STATES (`{Name, Properties}`), not predicates — `grass_block[snowy=false]`
  // — and are matched by block name, which is exactly what 04j's `disk` does with the same list.
  F.register('ice_patch', function (cfg, name) {
    var st = exactState({ type: 'simple_state_provider', state: cfg.state }, name + '.state')();
    if (!st) throw new Error(name + ': ice_patch has no state');
    var radius = A.intProvider(cfg.radius, name + '.radius');
    var half = cfg.half_height | 0;
    var names = (cfg.targets || []).map(function (t) { return (t.Name || t).replace('minecraft:', ''); });
    if (!names.length) throw new Error(name + ': ice_patch has no targets');
    var match = A.predicate({ predicate_type: 'matching_blocks', blocks: names });
    return {
      kind: 'ice_patch', reach: 10,
      run: function (SB, cx, cz, x, y, z, r) {
        var rad = radius(r), n = 0;
        var base = y - 1;
        for (var dx = -rad; dx <= rad; dx++) {
          for (var dz = -rad; dz <= rad; dz++) {
            if (dx * dx + dz * dz > rad * rad) continue;
            for (var dy = -half; dy <= half; dy++) {
              var cur = A.getBlock(SB, cx, cz, x + dx, base + dy, z + dz);
              if (cur <= 0 || !match(cur, x + dx, base + dy, z + dz)) continue;
              n += A.setBlock(SB, cx, cz, x + dx, base + dy, z + dz, st);
            }
          }
        }
        return n;
      },
    };
  });

  // ── BLUE ICE ───────────────────────────────────────────────────────────────────────────────
  //
  // Vanilla's `BlueIceFeature`: a scatter of blue ice under the waterline of a frozen ocean, 200
  // tries around one origin with a downward-biased y offset and a radius that shrinks with it.
  //
  // #14484: precondition + cluster growth now ported (reads outside the target count as no match,
  // decision 14484-blueice-iceberg-rulings).
  F.register('blue_ice', function (cfg, name) {
    var SS = states();
    return {
      kind: 'blue_ice', reach: 6,
      run: function (SB, cx, cz, x, y, z, r) {
        var sea = F.G.params.seaLevel;
        if (y > sea - 1) return 0;                   // pure: below the waterline only
        // vanilla preconditions: water at the origin or below it, and a packed-ice neighbour (not below)
        var o = A.getBlock(SB, cx, cz, x, y, z), bl = A.getBlock(SB, cx, cz, x, y - 1, z);
        if (o !== SS.water && bl !== SS.water) return 0;
        var D = [[0,1,0],[0,0,-1],[0,0,1],[-1,0,0],[1,0,0]], DA = D.concat([[0,-1,0]]);
        var ok = false;
        for (var i0 = 0; i0 < 5; i0++) if (A.getBlock(SB, cx, cz, x + D[i0][0], y + D[i0][1], z + D[i0][2]) === SS.packedIce) { ok = true; break; }
        if (!ok) return 0;
        var n = A.setBlock(SB, cx, cz, x, y, z, SS.blueIce);
        for (var i = 0; i < 200; i++) {
          var dy = r.nextInt(5) - r.nextInt(6);
          var k = 3 + (dy < 2 ? (dy / 2 | 0) : 0);
          if (k < 1) continue;
          var ax = r.nextInt(k) - r.nextInt(k);
          var az = r.nextInt(k) - r.nextInt(k);
          var px = x + ax, py = y + dy, pz = z + az;
          var cur = A.getBlock(SB, cx, cz, px, py, pz);
          if (cur !== 0 && cur !== SS.water && cur !== SS.ice && cur !== SS.packedIce) continue;
          for (var d = 0; d < 6; d++)
            if (A.getBlock(SB, cx, cz, px + DA[d][0], py + DA[d][1], pz + DA[d][2]) === SS.blueIce) { n += A.setBlock(SB, cx, cz, px, py, pz, SS.blueIce); break; }
        }
        return n;
      },
    };
  });

  // ── FREEZE TOP LAYER ───────────────────────────────────────────────────────────────────────
  //
  // ⚠ THE ODD ONE OUT, AND THE REASON IT IS WORTH CARE. Every other feature is a thing at a
  // position; this one is a PASS OVER THE WHOLE CHUNK. Its placement is a bare `biome` filter,
  // so it arrives exactly once per source chunk at that chunk's origin with y = 0, and it walks
  // all 256 columns: snow on cold ground, ice on cold water. It is what makes a snowy taiga
  // white and what freezes the surface of a lake in it.
  //
  // ⚠ Because it only ever writes inside its own 16x16, the first thing it does is check that
  // the target IS that chunk and return otherwise. That is a test on its arguments, not on the
  // blocks, so it stays pure — and it saves 255 wasted column walks per neighbour.
  //
  // ── WHAT VANILLA ACTUALLY DOES, READ OFF THE 1.18.2 JAR AND NOT OFF MEMORY (D-219) ─────────
  //
  // `SnowAndFreezeFeature.place` walks the chunk's 16x16, takes `getHeight(MOTION_BLOCKING, x, z)`
  // as `above`, sets `target = above - 1`, asks `getBiome(above)`, and then:
  //
  //     if (biome.shouldFreeze(level, target, false))  setBlock(target, ICE);
  //     if (biome.shouldSnow(level, above))            setBlock(above, SNOW);
  //
  // and `Biome.shouldFreeze(level, pos, mustBeAtEdge)` is:
  //
  //     if (warmEnoughToRain(pos)) return false;                      // temperature >= 0.15
  //     if (pos.y < minBuildHeight || pos.y >= maxBuildHeight) return false;
  //     if (level.getBrightness(BLOCK, pos) >= 10) return false;      // 0 everywhere at worldgen
  //     if (fluid != WATER || !(block instanceof LiquidBlock)) return false;
  //     if (!mustBeAtEdge) return true;
  //     return !(isWaterAt(west) && isWaterAt(east) && isWaterAt(north) && isWaterAt(south));
  //
  // ⚠ **THE FEATURE PASSES `mustBeAtEdge = false`** — verified as `iconst_0` at the call site in
  // the jar, not recalled. The four-neighbour test is the RANDOM-TICK path, the one that freezes a
  // pond inward from its rim over time; it is not this. That matters here more than anywhere,
  // because a neighbour test is one read deciding a cell in another chunk and D-213 and D-217 are
  // both this project paying for exactly that. **Do not add one.** Nothing in vanilla's worldgen
  // freeze looks sideways, so nothing in this one does either, and the golden-world referee says
  // the rule agrees per column on 97% of a real frozen ocean's water and ice.
  //
  // "Cold" is therefore `Biome.getHeightAdjustedTemperature` below 0.15 — vanilla's
  // `warmEnoughToRain` threshold, already spelled that way in 04g — evaluated at the TARGET
  // block, so the frozen-ocean noise patches and the ragged mountain snow line both come through.
  // ⚠ Those patches are only as good as `Biome.FROZEN_TEMPERATURE_NOISE`, and D-219 is the
  // session that found it built on the wrong octave list. See `03b_noise.js`.
  // ⚠ **THE TUFT BLOCKING THE SNOW IS CORRECT, AND THE ANSWER KEY IS WHY (D-245).** D-241 read
  // the 15-to-1 grass-tuft surplus in a snowy taiga as a bug in THIS function, on the argument
  // that `SnowAndFreezeFeature` takes the MOTION_BLOCKING position — which excludes a
  // collisionless plant — and writes snow INTO that cell, over the plant. It does not.
  // `Biome.shouldSnow` requires the block AT that position to be air (or snow) before it will
  // place a layer, so a tuft standing there stops the snow in vanilla exactly as it does here.
  // MEASURED rather than argued: censusing the topmost block of every column in 120 golden
  // 1.18.2 chunks that are >=90% a snowy biome gives snow 225.14, ice 25.09 and **grass 4.28 per
  // chunk** — a number that would be ZERO if vanilla overwrote the plant. The surplus is a COUNT
  // in the grass patch feature, not a rule here. **Do not add a "replace the plant" branch.**
  var SNOWY = { grass_block: 1, podzol: 1, mycelium: 1 };   // local 0 = snowy=true
  F.register('freeze_top_layer', function (cfg, name) {
    var SS = states();
    var B = NS.Biomes;
    return {
      kind: 'freeze_top_layer', reach: 16,
      run: function (SB, cx, cz, x, y, z) {
        if ((x >> 4) !== cx || (z >> 4) !== cz) return 0;
        var n = 0, sea = F.G.params.seaLevel;
        for (var dx = 0; dx < 16; dx++) {
          for (var dz = 0; dz < 16; dz++) {
            var wx = x + dx, wz = z + dz;
            // the topmost non-air block, found from the pure heightmap and then confirmed in the
            // chunk (the surface pass and the carvers can both have moved it a little)
            // ⚠ `heightAt` and `biomeQuartAt` and not `Column.height` and
            // `Climate.surfaceBiomeAt`: 256 columns x a full climate evaluation each is 10 ms of
            // the chunk's budget. Both memos answer the same numbers — the biome one at
            // vanilla's own quart resolution — for a sixteenth of the noise.
            var h = heightAt(wx, wz);
            var top = (h < sea ? sea : h) + 2;
            var st = -1, ty = 0;
            for (var s = 0; s < 10; s++) {
              var got = A.getBlock(SB, cx, cz, wx, top - s, wz);
              if (got > 0) { st = got; ty = top - s; break; }
            }
            if (st < 0) continue;
            var bi = biomeQuartAt(wx, wz);
            if (B.temperatureAt(bi, wx, ty, wz) >= 0.15) continue;
            if (st === SS.water) {
              n += A.setBlock(SB, cx, cz, wx, ty, wz, SS.ice);
            } else if (NS.States.solid[st] === 1 &&
                       A.getBlock(SB, cx, cz, wx, ty + 1, wz) === 0) {
              n += A.setBlock(SB, cx, cz, wx, ty + 1, wz, SS.snow1);
              // FreezeTopLayerFeature: a SnowyBlock under the new layer is set snowy=true
              if (SNOWY[NS.States.name(st)]) A.setBlock(SB, cx, cz, wx, ty, wz, NS.States.withLocal(NS.States.name(st), 0));
            }
          }
        }
        return n;
      },
    };
  });

  // ── SMALL (POINTED) DRIPSTONE ──────────────────────────────────────────────────────────────
  //
  // `SmallDripstoneFeature` + `DripstoneHelper` (.decomp 1.18.2), feature type `pointed_dripstone`:
  // dripstone_block bedded into the base (and spread up to three cells out), then a spike of 1 or 2.
  // ⚠ Pure like the rest of this file: the direction and the taller-spike test ask the oracle, so
  // every draw is the same in all nine targets; the writes are gated on the real blocks.
  F.register('pointed_dripstone', function (cfg, name) {
    var SS = states();
    var chance = function (k, d) { return cfg[k] === undefined ? d : +cfg[k]; };
    var taller = chance('chance_of_taller_dripstone', 0.2), spread = chance('chance_of_directional_spread', 0.7);
    var two = chance('chance_of_spread_radius2', 0.5), three = chance('chance_of_spread_radius3', 0.5);
    // #minecraft:dripstone_replaceable_blocks = #base_stone_overworld
    var REPL = {};
    ['stone', 'granite', 'diorite', 'andesite', 'tuff', 'deepslate'].forEach(function (n) { REPL[n] = 1; });
    var HORIZ = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];                    // Direction.Type.HORIZONTAL: N,E,S,W
    var ALL = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]]; // Direction.values()
    function replaceable(st) { return st > 0 && REPL[NS.States.name(st)] === 1; }
    return {
      kind: 'pointed_dripstone', reach: 4,
      run: function (SB, cx, cz, x, y, z, r) {
        var up = rockAt(x, y + 1, z) === 1, down = rockAt(x, y - 1, z) === 1;
        if (!up && !down) return 0;
        var dir = up && down ? (r.nextInt(2) ? -1 : 1) : (up ? -1 : 1);             // which way the spike grows
        var n = 0, by = y - dir;
        function block(bx, byy, bz) {
          if (replaceable(A.getBlock(SB, cx, cz, bx, byy, bz))) n += A.setBlock(SB, cx, cz, bx, byy, bz, SS.dripstone);
        }
        block(x, by, z);
        for (var i = 0; i < 4; i++) {
          if (r.nextFloat() > spread) continue;
          var ax = x + HORIZ[i][0], az = z + HORIZ[i][2];
          block(ax, by, az);
          if (r.nextFloat() > two) continue;
          var d = ALL[r.nextInt(6)], bx = ax + d[0], byy = by + d[1], bz = az + d[2];
          block(bx, byy, bz);
          if (r.nextFloat() > three) continue;
          d = ALL[r.nextInt(6)];
          block(bx + d[0], byy + d[1], bz + d[2]);
        }
        var len = (r.nextFloat() < taller && openAt(x, y + dir, z)) ? 2 : 1;
        var base = A.getBlock(SB, cx, cz, x, by, z);
        if (base !== SS.dripstone && !replaceable(base)) return n;
        for (var k = 0; k < len; k++) {
          var wy = y + dir * k, cur = A.getBlock(SB, cx, cz, x, wy, z);
          if (cur !== 0 && cur !== SS.water) break;
          var th = k === len - 1 ? TIP : FRUSTUM;
          n += A.setBlock(SB, cx, cz, x, wy, z, dripState(th, dir < 0) - (cur === SS.water ? 1 : 0));
        }
        return n;
      },
    };
  });

  // ── DRIPSTONE CLUSTER ──────────────────────────────────────────────────────────────────────
  //
  // `DripstoneClusterFeature` (1.18.2): a (2rx+1) x (2rz+1) patch of cave ceiling and floor. Each
  // surface gets a column with chance `dripstoneChance` (certain inside, thinning to the config's
  // edge chance), a dripstone_block layer, and a length from `getHeight`; a pair that would overlap
  // is split at a random height and may end in `tip_merge`. Deviations: decision 14490.
  //
  // ⚠ The ceiling and floor come from the pure oracle, per column, so the cluster is the same
  // cluster in all nine targets. The write gate is the real blocks.
  var NONE = -2147483648;
  function lerpProgress(v, inLo, inHi, outLo, outHi) {
    var t = (v - inLo) / (inHi - inLo);
    return t < 0 ? outLo : (t > 1 ? outHi : outLo + t * (outHi - outLo));
  }
  /** `dripstoneChance`: by the distance to the nearer EDGE of the rectangle. */
  function dripChance(rx, rz, dx, dz, span, chanceEdge) {
    return lerpProgress(Math.min(rx - Math.abs(dx), rz - Math.abs(dz)), 0, span, chanceEdge, 1);
  }
  F.register('dripstone_cluster', function (cfg, name) {
    var SS = states();
    var pHeight = A.intProvider(cfg.height, name + '.height');
    var pRadius = A.intProvider(cfg.radius, name + '.radius');
    var pLayer = A.intProvider(cfg.dripstone_block_layer_thickness, name + '.layer');
    var pDensity = floatProvider(cfg.density, name + '.density');
    var pWetness = floatProvider(cfg.wetness, name + '.wetness');
    var chanceEdge = +(cfg.chance_of_dripstone_column_at_max_distance_from_center || 0);
    var edgeSpan = Math.max(1, cfg.max_distance_from_edge_affecting_chance_of_dripstone_column | 0);
    var biasSpan = Math.max(1, cfg.max_distance_from_center_affecting_height_bias | 0);
    var maxDiff = cfg.max_stalagmite_stalactite_height_diff | 0;
    var dev = cfg.height_deviation | 0;
    var search = Math.max(1, cfg.floor_to_ceiling_search_range | 0);
    /** `getHeight`; u/g1/g2 are its three draws (density roll, Box-Muller pair). */
    function heightOf(u, g1, g2, density, dx, dz, maxH) {
      if (u > density) return 0;
      var mean = lerpProgress(Math.abs(dx) + Math.abs(dz), 0, biasSpan, maxH / 2, 0);
      var g = Math.sqrt(-2 * Math.log(1 - g1)) * Math.cos(2 * Math.PI * g2);
      return Math.max(0, Math.min(maxH, mean + dev * g)) | 0;
    }
    return {
      kind: 'dripstone_cluster', reach: 10,
      run: function (SB, cx, cz, x, y, z, r) {
        // ⚠ the cheap pure reject FIRST: throws away the placements that landed in solid rock.
        if (!openAt(x, y, z)) return 0;
        var height = pHeight(r), wetness = pWetness(r), density = pDensity(r);
        var rx = pRadius(r), rz = pRadius(r);
        var n = 0;
        for (var dx = -rx; dx <= rx; dx++) {
          for (var dz = -rz; dz <= rz; dz++) {
            // ⚠ a fixed set of draws per column, whatever the geometry says
            var cRoll = r.nextFloat(), cLayer = pLayer(r), cu = r.nextFloat(), c1 = r.nextFloat(), c2 = r.nextFloat();
            var fRoll = r.nextFloat(), fLayer = pLayer(r), fu = r.nextFloat(), f1 = r.nextFloat(), f2 = r.nextFloat();
            var diff = r.nextInt(maxDiff * 2 + 1) - maxDiff, mergeAt = r.nextFloat(), mergeBool = r.nextFloat() < 0.5;
            var wx = x + dx, wz = z + dz;
            if (!mine(cx, cz, wx, wz) || !openAt(wx, y, wz)) continue;
            var ceil = ceilingFrom(wx, y, wz, search);
            var flr = floorFrom(wx, y, wz, search);
            var hasC = ceil !== NONE, hasF = flr !== NONE;
            var chance = dripChance(rx, rz, dx, dz, edgeSpan, chanceEdge);
            var down = 0, up = 0;
            if (hasC && cRoll < chance) {
              n += bed(SB, cx, cz, wx, ceil, wz, 1, cLayer, SS);
              down = heightOf(cu, c1, c2, density, dx, dz, hasF ? Math.min(height, ceil - flr) : height);
            }
            if (hasF && fRoll < chance) {
              n += bed(SB, cx, cz, wx, flr, wz, -1, fLayer, SS);
              up = hasC ? Math.max(0, down + diff) : heightOf(fu, f1, f2, density, dx, dz, height);
            }
            var both = hasC && hasF;
            if (both && ceil - down <= flr + up) {
              var lo = Math.max(ceil - down, flr + 1), hi = Math.min(flr + up, ceil - 1);
              var mid = lo + Math.floor(mergeAt * (hi + 1 - lo + 1));
              down = ceil - mid;
              up = mid - 1 - flr;
            }
            var merge = mergeBool && down > 0 && up > 0 && both && down + up === ceil - flr - 1;
            if (hasC) n += spike(SB, cx, cz, wx, ceil - 1, wz, -1, down, merge, SS);
            if (hasF) n += spike(SB, cx, cz, wx, flr + 1, wz, 1, up, merge, SS);
          }
        }
        return n;
      },
    };
  });

  /** `thickness` blocks of dripstone_block bedded into the rock the spike hangs from. */
  function bed(SB, cx, cz, wx, wy, wz, dir, thickness, SS) {
    var n = 0;
    for (var i = 0; i < thickness; i++) {
      var cur = A.getBlock(SB, cx, cz, wx, wy + dir * i, wz);
      if (cur < 0) continue;
      if (cur === 0 || cur === SS.water) break;      // out of rock: stop bedding
      n += A.setBlock(SB, cx, cz, wx, wy + dir * i, wz, SS.dripstone);
    }
    return n;
  }

  /**
   * One pointed_dripstone spike of `len` blocks growing in `dir` (-1 hanging, +1 standing).
   * base -> middle -> frustum -> tip, which is the thickness ramp vanilla uses; a `merge` spike
   * that spans the whole gap ends in `tip_merge` instead.
   */
  function spike(SB, cx, cz, wx, wy, wz, dir, len, merge, SS) {
    var n = 0;
    for (var i = 0; i < len; i++) {
      var left = len - 1 - i;
      var th = left === 0 ? (merge ? 0 : TIP) : (left === 1 ? FRUSTUM : (i === 0 ? BASE : MIDDLE));
      var wyi = wy + dir * i;
      var cur = A.getBlock(SB, cx, cz, wx, wyi, wz);
      if (cur < 0) continue;                          // another target's cell, not a stop
      if (!fillable(cur, true)) break;
      n += A.setBlock(SB, cx, cz, wx, wyi, wz, dripState(th, dir < 0));
    }
    return n;
  }

  // ── LARGE DRIPSTONE ────────────────────────────────────────────────────────────────────────
  //
  // `LargeDripstoneFeature` (1.18.2): a cone of dripstone_block hanging from the ceiling and one
  // standing on the floor, profile `DripstoneHelper.scaleHeightFromRadius`. Each base first moves
  // back into the rock (`canGenerateBase`, halving its radius until it fits); a pair that is wide
  // and blunt enough is sheared by the wind. Deviations: decision 14490.
  function scaleHeight(d, scale, heightScale, blunt) {
    var t = Math.max(d, blunt) / scale * 0.384;
    var h = heightScale * (0.75 * Math.pow(t, 4 / 3) - Math.pow(t, 2 / 3) - Math.log(t) / 3);
    return Math.max(h, 0) / 0.384 * scale;
  }
  F.dripMath = { scaleHeight: scaleHeight, chance: dripChance };

  F.register('large_dripstone', function (cfg, name) {
    var SS = states();
    A.intProvider(cfg.column_radius, name + '.radius');                  // validates the shape
    var cr = cfg.column_radius, crv = typeof cr === 'number' ? { min_inclusive: cr, max_inclusive: cr } : (cr.value && typeof cr.value === 'object' ? cr.value : { min_inclusive: cr.value, max_inclusive: cr.value });
    var radMin = crv.min_inclusive | 0, radMax = crv.max_inclusive | 0;
    var pScale = floatProvider(cfg.height_scale, name + '.height_scale');
    var pStalactite = floatProvider(cfg.stalactite_bluntness, name + '.stalactite_bluntness');
    var pStalagmite = floatProvider(cfg.stalagmite_bluntness, name + '.stalagmite_bluntness');
    var pWind = floatProvider(cfg.wind_speed, name + '.wind_speed');
    var minRadWind = cfg.min_radius_for_wind | 0;
    var minBluntWind = +cfg.min_bluntness_for_wind;
    var ratio = +cfg.max_column_radius_to_cave_height_ratio;
    var search = Math.max(1, cfg.floor_to_ceiling_search_range | 0);
    return {
      kind: 'large_dripstone', reach: 14,
      run: function (SB, cx, cz, x, y, z, r) {
        if (!openAt(x, y, z)) return 0;
        var ceil = ceilingFrom(x, y, z, search);
        var flr = floorFrom(x, y, z, search);
        if (ceil === NONE || flr === NONE) return 0;
        var cave = ceil - flr - 1;
        if (cave < 4) return 0;
        // LargeDripstoneFeature: cap = clamp((int)(height * ratio), min, max); radius = nextBetween(min, cap)
        var cap = Math.max(radMin, Math.min(radMax, Math.floor(cave * ratio)));
        var radius = radMin + r.nextInt(cap - radMin + 1);
        var top = { y: ceil - 1, dir: -1, scale: radius, blunt: pStalactite(r), hs: pScale(r) };
        var bot = { y: flr + 1, dir: 1, scale: radius, blunt: pStalagmite(r), hs: pScale(r) };
        var windX = 0, windZ = 0;
        if (windy(top) && windy(bot)) {
          var wind = pWind(r);
          var ang = r.nextFloat() * Math.PI;      // WindModifier: nextBetween(0, PI)
          windX = Math.cos(ang) * wind; windZ = Math.sin(ang) * wind;
        }
        // WindModifier.modify: the offset grows with the depth below the origin
        function sx(wy) { return Math.floor(windX * (y - wy)); }
        function sz(wy) { return Math.floor(windZ * (y - wy)); }
        // both bases settle (pure) before either draws its columns
        var okTop = settle(top), okBot = settle(bot);
        var n = 0;
        if (okTop) n += cone(top);
        if (okBot) n += cone(bot);
        return n;

        function windy(c) { return c.scale >= minRadWind && c.blunt >= minBluntWind; }
        /** `canGenerateBase`: the disc rim and centre are all rock. */
        function based(px, py, pz, s) {
          if (openAt(px, py, pz)) return false;
          var step = 6 / s;
          for (var a = 0; a < Math.PI * 2; a += step) {
            if (openAt(px + (Math.cos(a) * s | 0), py, pz + (Math.sin(a) * s | 0))) return false;
          }
          return true;
        }
        function settle(c) {
          while (c.scale > 1) {
            var k = Math.min(10, scaleHeight(0, c.scale, c.hs, c.blunt) | 0);
            for (var i = 0; i < k; i++) {
              var py = c.y - c.dir * i;
              if (based(x + sx(py), py, z + sz(py), c.scale)) { c.y = py; return true; }
            }
            c.scale = c.scale >> 1;
          }
          return false;
        }
        function cone(c) {
          var m = 0, s = c.scale;
          for (var dx = -s; dx <= s; dx++) {
            for (var dz = -s; dz <= s; dz++) {
              var d = Math.sqrt(dx * dx + dz * dz);
              if (d > s) continue;
              var len = scaleHeight(d, s, c.hs, c.blunt) | 0;
              if (len <= 0) continue;
              if (r.nextFloat() < 0.2) len = (len * (0.8 + r.nextFloat() * 0.2)) | 0;
              var placed = false;
              for (var i = 0; i < len; i++) {
                var wy = c.y + c.dir * i;
                var wx = x + dx + sx(wy), wz = z + dz + sz(wy);
                var cur = A.getBlock(SB, cx, cz, wx, wy, wz);
                if (cur < 0) continue;
                if (cur === 0 || cur === SS.water || cur === SS.lava) {
                  placed = true;
                  m += A.setBlock(SB, cx, cz, wx, wy, wz, SS.dripstone);
                } else if (placed && F.tagSets()['minecraft:base_stone_overworld'][cur] === 1) break;
              }
            }
          }
          return m;
        }
      },
    };
  });

  // ── GLOW LICHEN ────────────────────────────────────────────────────────────────────────────
  //
  // Vanilla's `GlowLichenFeature` (a `MultifaceGrowthConfiguration`): the lichen is a FILM on
  // the faces of the rock around it, so what it places is one block whose `up/north/east/...`
  // properties say which faces are painted — see the note on `lichenState` for why those
  // properties have to be built by hand here.
  //
  // The config says ceiling and wall but never floor, and lists the rock it will sit on. That
  // list is stone and its cave-generation cousins, i.e. "a cave wall", so this uses the pure
  // oracle's notion of rock for the face test rather than eight block comparisons that could
  // not be pure anyway. `chance_of_spreading` then walks the film along the wall.
  F.register('glow_lichen', function (cfg, name) {
    if (!cfg.can_be_placed_on || !cfg.can_be_placed_on.length) {
      throw new Error(name + ': glow_lichen has no can_be_placed_on list');
    }
    var onFloor = !!cfg.can_place_on_floor, onCeiling = !!cfg.can_place_on_ceiling;
    var onWall = !!cfg.can_place_on_wall;
    var spread = +(cfg.chance_of_spreading || 0);
    if (!onFloor && !onCeiling && !onWall) throw new Error(name + ': glow_lichen may sit on nothing');
    var DIRS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
    return {
      kind: 'glow_lichen', reach: 6,
      run: function (SB, cx, cz, x, y, z, r) {
        var n = 0, wx = x, wy = y, wz = z;
        for (var step = 0; step < 6; step++) {
          var pick = r.nextInt(6), go = r.nextFloat();
          n += paint(SB, cx, cz, wx, wy, wz);
          if (step > 0 && go > spread) break;
          var d = DIRS[pick];
          wx += d[0]; wy += d[1]; wz += d[2];
        }
        return n;
      },
    };
    /**
     * One lichen block, with a face set for every rock it touches.
     * ⚠ The `getBlock` test comes FIRST and is pure work-skipping: eight of the nine source
     * chunks are not this target, and answering -1 in one comparison saves six oracle queries.
     * It cannot change the shape because `paint` draws no randoms and returns only writes.
     */
    function paint(SB, cx, cz, wx, wy, wz) {
      if (A.getBlock(SB, cx, cz, wx, wy, wz) !== 0) return 0;
      if (!openAt(wx, wy, wz)) return 0;
      var up = onCeiling && rockAt(wx, wy + 1, wz) === 1;
      var down = onFloor && rockAt(wx, wy - 1, wz) === 1;
      var north = onWall && rockAt(wx, wy, wz - 1) === 1;
      var south = onWall && rockAt(wx, wy, wz + 1) === 1;
      var east = onWall && rockAt(wx + 1, wy, wz) === 1;
      var west = onWall && rockAt(wx - 1, wy, wz) === 1;
      if (!(up || down || north || south || east || west)) return 0;
      return A.setBlock(SB, cx, cz, wx, wy, wz, lichenState(down, up, north, east, south, west));
    }
  });

  // ── VINES ──────────────────────────────────────────────────────────────────────────────────
  //
  // Vanilla's `VinesFeature`: an empty position with a solid block on one horizontal side gets a
  // vine hung on that side. One block, one face — everything else about a vine is growth ticks,
  // which MC-Lite does not have. Placed 127 times per chunk in a jungle and 256 times per chunk
  // for the classic cave variant, which is why this stays as cheap as it looks.
  F.register('vines', function (cfg, name) {
    return {
      kind: 'vines', reach: 1,
      run: function (SB, cx, cz, x, y, z) {
        // the block test first, for the same reason the lichen does it: no randoms are drawn
        // here, so skipping the oracle when this is not our target changes nothing but the cost
        if (A.getBlock(SB, cx, cz, x, y, z) !== 0) return 0;
        if (!openAt(x, y, z)) return 0;
        var north = rockAt(x, y, z - 1) === 1, south = rockAt(x, y, z + 1) === 1;
        var east = rockAt(x + 1, y, z) === 1, west = rockAt(x - 1, y, z) === 1;
        if (!(north || south || east || west)) return 0;
        // vanilla takes the FIRST acceptable side rather than all of them
        if (north) { south = east = west = false; }
        else if (south) { east = west = false; }
        else if (east) { west = false; }
        return A.setBlock(SB, cx, cz, x, y, z, vineState(false, north, east, south, west));
      },
    };
  });

  // ── HUGE MUSHROOMS ─────────────────────────────────────────────────────────────────────────
  //
  // `HugeMushroomFeature`: a one-block stem of height 4..6 (doubled one time in twelve) with a
  // cap on top, and the two subclasses differ only in the cap.
  //
  //   brown   one flat plate of radius `foliage_radius` (3) with the four corners cut — the
  //           parasol.
  //   red     a hollow ring wall of radius 2 for the three layers below the top, then a 3x3 lid
  //           with its corners and its centre cut, so the stem comes through — the toadstool.
  //
  // ⚠ Vanilla rewrites the cap's face properties per cell so the cap is textured only on its
  // outside. This places the ONE state the config names (`down=false, up=true`, sides on), which
  // is right for the rim and slightly over-textured underneath. `exactState` is what makes even
  // that much possible — see its comment.
  //
  // ⚠ Vanilla's `isValidPosition` checks for dirt below and clear air above. Both are block
  // reads that would not be pure, and the `heightmap` modifier in the placement has already put
  // the origin on the surface, so the per-cell write gate is the only check kept.
  /** HugeMushroomFeature.canGenerate (.decomp): soil (or a mushroom_grow_block) below, and air or leaves through the
   *  column and, for the brown cap, its full radius from y+4 up. `wide` is getCapSize(-1,-1,radius,y)'s non-zero value. */
  function canGenerate(SB, cx, cz, x, y, z, h, wide) {
    var C = NS.CFG, S = NS.States, dirt = F.tagSets()['minecraft:dirt'];
    if (!(y >= C.WORLD_MIN_Y + 1 && y + h + 1 < C.WORLD_MIN_Y + C.CHUNK_H)) return false;
    var below = A.getBlock(SB, cx, cz, x, y - 1, z), bn = S.name(below);
    // #minecraft:dirt (the file's own set) or #minecraft:mushroom_grow_block
    if (dirt[below] !== 1 && bn !== 'mycelium' && bn !== 'podzol' && bn !== 'crimson_nylium' && bn !== 'warped_nylium') return false;
    for (var j = 0; j <= h; j++) {
      var k = j <= 3 ? 0 : wide;
      for (var dx = -k; dx <= k; dx++) for (var dz = -k; dz <= k; dz++) {
        var st = A.getBlock(SB, cx, cz, x + dx, y + j, z + dz);
        if (st !== 0 && !/_leaves$/.test(S.name(st))) return false;
      }
    }
    return true;
  }
  function mushroom(kindName, capOf) {
    return function (cfg, name) {
      var cap = exactState(cfg.cap_provider, name + '.cap');
      var stem = exactState(cfg.stem_provider, name + '.stem');
      var radius = cfg.foliage_radius === undefined ? 2 : cfg.foliage_radius | 0;
      if (radius < 1) throw new Error(name + ': foliage_radius ' + cfg.foliage_radius + ' is too small for a cap');
      return {
        kind: kindName, reach: radius + 2,
        run: function (SB, cx, cz, x, y, z, r) {
          var h = r.nextInt(3) + 4;
          if (r.nextInt(12) === 0) h *= 2;
          if (!canGenerate(SB, cx, cz, x, y, z, h, kindName === 'huge_brown_mushroom' ? radius : 0)) return 0;
          var n = capOf(SB, cx, cz, x, y, z, h, radius, cap, stem, r);
          for (var i = 0; i < h; i++) n += soft(SB, cx, cz, x, y + i, z, stem(r, x, y + i, z));
          return n;
        },
      };
    };
  }
  /** A mushroom cell: only into air or leaves-like nothing, never through rock. */
  function soft(SB, cx, cz, wx, wy, wz, st) {
    var cur = A.getBlock(SB, cx, cz, wx, wy, wz);
    if (cur !== 0) return 0;
    return A.setBlock(SB, cx, cz, wx, wy, wz, st);
  }

  F.register('huge_brown_mushroom', mushroom('huge_brown_mushroom',
    function (SB, cx, cz, x, y, z, h, R, cap, stem, r) {
      var n = 0, cy = y + h;
      for (var dx = -R; dx <= R; dx++) {
        for (var dz = -R; dz <= R; dz++) {
          var ex = (dx === -R || dx === R), ez = (dz === -R || dz === R);
          if (ex && ez) continue;                    // the four corners are cut
          n += soft(SB, cx, cz, x + dx, cy, z + dz, cap(r, x + dx, cy, z + dz));
        }
      }
      return n;
    }));

  F.register('huge_red_mushroom', mushroom('huge_red_mushroom',
    function (SB, cx, cz, x, y, z, h, R, cap, stem, r) {
      var n = 0, inner = R - 2;
      for (var j = h - 3; j <= h; j++) {
        var k = j < h ? R : R - 1;                   // the lid is one narrower than the wall
        for (var dx = -k; dx <= k; dx++) {
          for (var dz = -k; dz <= k; dz++) {
            var ex = (dx === -k || dx === k), ez = (dz === -k || dz === k);
            if (j < h && ex === ez) continue;        // below the lid, only the ring wall
            if (ex && ez) continue;                  // never the corners
            if (j >= h && (dx === -inner || dx === inner) && (dz === -inner || dz === inner)) {
              continue;                              // and the lid leaves room for the stem
            }
            var cy = y + j;
            n += soft(SB, cx, cz, x + dx, cy, z + dz, cap(r, x + dx, cy, z + dz));
          }
        }
      }
      return n;
    }));
})(MCL);
