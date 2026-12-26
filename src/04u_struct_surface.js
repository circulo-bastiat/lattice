// 04u_struct_surface.js — S3: small surface buildings, and the BEARD (PLAN W16, D-188).
// Runs on: main thread AND workers. No DOM.
//
// PLAN W16: *"Single-piece structures: huts, towers, wells, ruined portals, igloos. One bounding
// box, one flatness test, one beard. **This is where terrain negotiation gets built and debugged
// — on something small enough that failures are cheap and obvious.**"*
//
// So this file is really two things: the negotiation machinery that W17 and W18 then reuse, and
// five small structures that exercise it.
//
// ── ⚠ THE BEARD, AND WHY MC-LITE NEEDS A DIFFERENT ONE FROM VANILLA'S ──────────────────────
//
// `STRUCTURES.md` names the three adaptation tools: **fit** (place at the sampled height, no
// terrain change), **beard** (synthesise support under the piece and shave a little above it,
// blended at the edges), **excavate** (carve into the hillside and wall it). W13 and W14 were
// fit-only. This is the beard.
//
// Vanilla's beard is a DENSITY-FUNCTION term: `minecraft:beardifier` adds density under a
// structure's bounding box so the terrain noise itself grows a plinth. PLAN §7 says in as many
// words not to steal it — *"Do not steal density-function-driven terrain negotiation: it assumes
// terrain MC-Lite does not have"* — and deviation #1 removed the density stack it lives in.
// What MC-Lite has instead is better for this: `Column.height(x, z)` is a PURE FUNCTION, so the
// beard can be computed per column, after the terrain, with no noise and no neighbours:
//
//     for every column within `margin` of the footprint
//         h      = Column.height(x, z)                       the natural ground
//         base   = floorY - 1, lerped toward h as the column leaves the box
//         FILL   from h+1 up to base                         the plinth
//         SHAVE  from base+1 to the box top, inside the box   the hillside that would bury it
//
// ⚠ Every term is a pure function of (x, z) and the piece, so the beard is byte-identical
// whichever chunk asks for it — which is the same invariant W13 imposed on starts, one level
// down. It is also why the blend is a lerp on the COLUMN and not a smoothing pass over written
// blocks: a smoothing pass reads its neighbours, and half of them are in another chunk.

(function (NS) {
  'use strict';

  var CFG = NS.CFG;
  var MINY = CFG.WORLD_MIN_Y, H = CFG.CHUNK_H;

  var ST = NS.Structures, JG = NS.Jigsaw;
  if (!ST) throw new Error('04u_struct_surface.js loaded before 04r_structures.js');

  var A = ST.api;
  var SU = NS.StructSurface = {};

  // ── the flatness / suitability test ───────────────────────────────────────────────────────
  //
  // ⚠ PLAN §9's risk 5 is this test: *"Terraced terrain rejects too many village sites —
  // deviation #1 makes harder edges than vanilla."* So it returns the numbers rather than a
  // verdict, and each structure chooses its own tolerance; `structcheck` reports the rejection
  // rate per structure so the tuning is measured rather than guessed.
  var _s = { y: 0, lo: 0, hi: 0, spread: 0, water: 0, n: 0 };
  /** #11324: FlatChunkGenerator.getSeaLevel() is -63; the noise worlds use the param. */
  SU.sea = function () { var P = ST.G.params; return P.worldType === 'flat' ? -63 : (P.seaLevel | 0); };
  SU.survey = function (x0, z0, x1, z1, step) {
    var CO = NS.Column, sea = SU.sea();
    var lo = 2147483647, hi = -2147483648, sum = 0, n = 0, water = 0;
    // ⚠ THE SAMPLE COUNT IS CAPPED, NOT THE SPACING. `Column.height` is the whole spline stack,
    // and a village's 49-block window at a fixed step of 4 is 169 of them for one candidate
    // site — most of which are rejected. Capping the grid at 9x9 keeps the spread estimate
    // (which is a max-minus-min over a window, not a fine measurement) and cuts the cost by more
    // than half. The tolerances in this file were re-measured against the capped survey.
    step = Math.max(step || 4, Math.ceil((x1 - x0) / 8));
    for (var z = z0; z <= z1; z += step) {
      for (var x = x0; x <= x1; x += step) {
        var h = CO.height(x, z);
        if (h < lo) lo = h;
        if (h > hi) hi = h;
        sum += h; n++;
        if (h < sea) water++;
      }
    }
    _s.lo = lo; _s.hi = hi; _s.spread = hi - lo; _s.n = n; _s.water = water;
    // ⚠ THE MEAN, NOT THE MAXIMUM. Taking the highest column floats the building over the low
    // side; taking the lowest buries it. The mean puts the beard's work on both sides, which is
    // what makes the plinth small enough to blend.
    _s.y = Math.round(sum / n);
    return _s;
  };

  // ── the beard ─────────────────────────────────────────────────────────────────────────────
  var DIRT = 0, STONE = 0, GRASS = 0, resolved = false;
  function resolve() {
    if (resolved) return;
    DIRT = A.stateOf('dirt'); STONE = A.stateOf('stone'); GRASS = A.stateOf('grass_block');
    if (!DIRT || !STONE) throw new Error('beard: the registry is missing dirt or stone');
    resolved = true;
  }

  /**
   * beardPiece(box, floorY, margin) — a synthetic piece the write pass runs BEFORE the real
   * ones, so the structure overwrites its own plinth where the two meet.
   */
  //
  // ⚠ ITS BOX IS THE STRUCTURE'S, NOT THE WORLD'S. The first version gave the beard `y0 = MINY`
  // on the grounds that the plinth reaches down to whatever the ground happens to be — and since
  // a start's bounding box is the union of its pieces', every surface structure in the world
  // then claimed a box from bedrock to its roof. Nothing placed wrongly, because the write pass
  // clips on x and z; what broke was the BIOME PROBE, which asks the biome at the box's own y
  // (D-184) and was therefore asking at y = -64 for a building standing on grass.
  //
  // ⚠ FILL AND SHAVE ARE SEPARABLE, and W17 needs them separated. A piece that stands on ANOTHER
  // PIECE — a watchtower on its base plate, a mansion's second floor — must not be given a
  // plinth, or the beard builds a twenty-block dirt pillar up to a floor that already has one.
  // It must still be SHAVED, or the hillside it was built into grows through its interior:
  // measured at **8.4% of the outpost's interior cells solid** before the two were split.
  //
  // ⚠ AND FILL AND SHAVE ARE SEPARATE PIECES, IN THAT ORDER, ACROSS THE WHOLE STRUCTURE. Two
  // neighbouring houses' skirts overlap, so a village that ran [fill A, shave A, fill B, shave B]
  // had house B's shave cut away house A's plinth wherever the two met: **62 of a desert
  // village's 467 floor columns were over air** and every one of them was on that seam. Every
  // fill in the structure runs before every shave, which is why `phase` exists.
  SU.beardPiece = function (x0, z0, x1, z1, floorY, topY, margin, fill) {
    return { kind: 'beard', phase: 0, x0: x0 - margin, y0: floorY - 1, z0: z0 - margin,
             x1: x1 + margin, y1: topY, z1: z1 + margin, fill: fill !== false,
             bx0: x0, bz0: z0, bx1: x1, bz1: z1, floorY: floorY, topY: topY, margin: margin };
  };
  /** The same box, shave phase only. Pushed after every fill in the structure. */
  SU.shavePiece = function (b) {
    var p = {};
    for (var k in b) p[k] = b[k];
    p.phase = 1;
    return p;
  };
  SU.writeBeard = function (SB, cx, cz, p) {
    resolve();
    var CO = NS.Column;
    var ox = cx << 4, oz = cz << 4;
    var xlo = Math.max(p.x0, ox), xhi = Math.min(p.x1, ox + 15);
    var zlo = Math.max(p.z0, oz), zhi = Math.min(p.z1, oz + 15);
    var n = 0;
    for (var z = zlo; z <= zhi; z++) {
      for (var x = xlo; x <= xhi; x++) {
        // Chebyshev distance outside the footprint: 0 inside, 1..margin in the blend skirt
        var dx = x < p.bx0 ? p.bx0 - x : (x > p.bx1 ? x - p.bx1 : 0);
        var dz = z < p.bz0 ? p.bz0 - z : (z > p.bz1 ? z - p.bz1 : 0);
        var d = dx > dz ? dx : dz;
        if (d > p.margin) continue;
        var h = CO.height(x, z);
        var base = p.floorY - 1;
        if (d > 0) {
          var t = d / (p.margin + 1);
          base = Math.round(base + (h - base) * t);
        }
        // the top block of the natural column, so the plinth's skin matches the ground it grew
        // out of rather than being a disc of dirt in a desert
        var skin = A.get(SB, cx, cz, x, h, z);
        if (skin <= 0) skin = GRASS || DIRT;
        var y;
        // FILL — the plinth
        if (p.fill && p.phase === 0) for (y = h + 1; y <= base; y++) {
          if (y < MINY || y >= MINY + H) continue;
          n += A.set(SB, cx, cz, x, y, z, (base - y) < 1 ? skin : ((base - y) < 4 ? DIRT : STONE));
        }
        // ⚠ and where the plinth had to be built, the column's own former top becomes the INSIDE
        // of the plinth rather than a grass layer buried three blocks down.
        if (p.fill && p.phase === 0 && base > h && h >= MINY && skin === GRASS && GRASS) n += A.set(SB, cx, cz, x, h, z, DIRT);
        // ⚠ AND THEN DOWNWARD, UNTIL IT HITS SOMETHING, WHICH `Column.height` CANNOT TELL IT.
        // The plinth above fills up to the pure column height — and the world under that height
        // is not solid: the carvers and the noise caves cut through it, and a cave that opens
        // three blocks under a village house leaves the house's floor over a hole. Measured on
        // one desert village: **62 of 467 floor columns had air directly beneath them**, every
        // one of them over a cave the column function does not know about. So the fill walks
        // down from the floor while the cell is air, up to twelve blocks, which is the one place
        // the beard is allowed to READ — and it is legal for D-185's reason: (x, y, z) and
        // (x, y-1, z) are the same column, so they are in the same chunk whenever either is.
        if (p.fill && p.phase === 0 && d === 0) {
          var down = base < h ? base : h;
          for (var k2 = 0; k2 < 12; k2++, down--) {
            if (down < MINY + 1) break;
            var cur = A.get(SB, cx, cz, x, down, z);
            if (cur < 0) break;
            if (cur !== 0 && NS.States.opaque[cur] === 1) break;
            if (cur !== 0 && NS.States.waterIn[cur]) break;      // never drain an ocean
            n += A.set(SB, cx, cz, x, down, z, k2 < 3 ? DIRT : STONE);
          }
        }
        // SHAVE — only inside the footprint, or the skirt becomes a trench
        if (d === 0 && p.phase === 1) {
          var from = base + 1;
          // #13925: NOT only `from <= h` - a neighbour's plinth/skirt can stand above this column's natural ground inside this box, and that is buried air too
          if (from <= h || p.fill) {
            // ⚠ AND IT RUNS DOWNWARD AND STOPS AT THE WATERLINE (D-221). D-212 stopped the shave
            // REMOVING the water; it went on removing the ROCK THE WATER WAS STANDING ON, four
            // lines below, because the loop ran upward and treated a water cell as something to
            // skip past rather than something to stop at. A submerged piece's box is then dug out
            // of the sea floor and the sea is left sitting on the hole: 167 of the 279 cells
            // `structaudit` §6 still charged to the structure pass were exactly that — control
            // world SOLID, written world AIR, natural sea water directly above or beside, at
            // ruined_portal_ocean 83, ruined_portal_mountain 63 and village_plains 21.
            // ⚠ THE READ IS THE SAME COLUMN, WHICH IS WHY IT IS LEGAL (D-185). (x, y, z) and
            // (x, y-1, z) are in the target chunk together, so the answer is the same in all nine
            // — the identical argument `04s`'s plank floor and the FILL branch above both make.
            // Going down instead of up is what makes one read enough: the first liquid the scan
            // meets is the bottom of the water column, and everything under it is holding it up.
            for (y = p.topY; y >= from; y--) {
              if (y >= MINY + H) continue;
              if (y < MINY) break;
              var sh = A.get(SB, cx, cz, x, y, z);
              if (sh < 0) break;
              if (sh !== 0 && NS.States.waterIn[sh]) break;   // the sea stands on what is below
              // ⚠ AND THE SAME RULE IN ITS PURE FORM, BECAUSE THE BLOCK READ CAN BE LIED TO
              // (D-226). The read above sees the world as it is NOW, and every FILL in the
              // structure has already run (that is what `phase` is for): a plinth that reclaimed
              // a shoreline replaced the sea with dirt, and the shave then walked straight down
              // through the waterline finding no water to stop at. `structaudit` §6c caught the
              // result — a 2-cell DRY POCKET at -1576,56..57,-452 under five blocks of standing
              // sea, in the one plains village of the sample that meets a beach.
              // `Column.height(x, z) < y <= seaLevel` is D-221's own test for "this cell holds
              // sea water", it is a pure function of (x, z), and it says where the sea WAS
              // whatever has since been written over it.
              if (y > h && y <= (ST.G.params.seaLevel | 0)) break;
              // ⚠ NEVER DRAIN AN OCEAN — the same rule the FILL branch thirty lines above already
              // states, and the shave did not have it at all (D-212). Clearing water here carves
              // an air bubble round a submerged structure whose every wall is air against water,
              // and leaves the sea above it hanging on nothing. `structaudit` §6 measured
              // structure-written air against water at 1.62% against a natural baseline of 0.02%
              // in the same windows — 80x — worst at ruined_portal_ocean (46.8% of its own air
              // cells) and ocean_ruin_cold (28.9%). Vanilla places these with `keepLiquids`, so
              // an underwater ruin is FULL of water and that is what it is supposed to look like.
              // The rule is now the `break` above rather than a skip, which is the stronger form:
              // it does not drain the sea AND it does not undermine it.
              if (sh > 0) n += A.set(SB, cx, cz, x, y, z, 0);
            }
          }
        }
      }
    }
    return n;
  };

  // ── a template piece, placed on the surface ───────────────────────────────────────────────
  SU.templatePiece = function (tplId, rot, ox, oy, oz, opts) {
    var T = NS.Templates;
    var ti = T.index(tplId);
    if (ti < 0) throw new Error('surface: no template ' + tplId);
    var e = T.get(ti), s = [0, 0, 0];
    JG.rotSize(e, rot, s);
    var o = opts || {};
    // ⚠ AIR IS WRITTEN HERE BY DEFAULT, AND THAT IS NOT THE JIGSAW RULE D-216 INVERTED. These
    // are the hand-placed templates — igloo, ocean ruin, shipwreck, ruined portal — which
    // vanilla places through `TemplateStructurePiece` with `BlockIgnoreProcessor.STRUCTURE_BLOCK`
    // alone, so their air IS written. Only a pool element carries the legacy/plain distinction,
    // and only `JG.compileElement` decides it. Do not "fix" this line to match that one.
    return { kind: 'template', tpl: ti, palIdx: 0, rot: rot & 3, ox: ox, oy: oy, oz: oz,
             writeAir: o.writeAir !== false, procs: o.procs || null, proj: JG.PROJ_RIGID,
             seed: JG.hash4(0x7E11, ox, oy, oz), finalOf: o.finalOf || null,
             x0: ox, y0: oy, z0: oz, x1: ox + s[0] - 1, y1: oy + s[1] - 1, z1: oz + s[2] - 1 };
  };

  /** The one write entry every surface grammar shares. */
  SU.write = function (SB, cx, cz, p) {
    if (p.kind === 'beard') return SU.writeBeard(SB, cx, cz, p);
    if (p.kind === 'template') return JG.writePiece(SB, cx, cz, p) + (p.after ? SU.write(SB, cx, cz, p.after) : 0);
    if (p.kind === 'blocks') return SU.writeBlocks(SB, cx, cz, p);
    if (p.kind === 'portalbase') return SU.writePortalBase(SB, cx, cz, p);
    if (p.kind === 'igloosnow') return SU.writeIglooSnow(SB, cx, cz, p);
    throw new Error('surface: unknown piece kind ' + p.kind);
  };

  /** IglooGenerator.Piece.generate's last step: the dome's (3,0,5) becomes a snow block unless air or a ladder is under it. */
  SU.writeIglooSnow = function (SB, cx, cz, p) {
    if ((p.x0 >> 4) !== cx || (p.z0 >> 4) !== cz) return 0;
    var cur = A.get(SB, cx, cz, p.x0, p.y0 - 1, p.z0);
    if (cur <= 0 || NS.States.name(cur).indexOf('ladder') === 0) return 0;
    return A.set(SB, cx, cz, p.x0, p.y0, p.z0, A.stateOf('snow_block'));
  };

  // ── #14495: RuinedPortalStructurePiece after the template: placeNetherrackBase, updateNetherracksInBound, vines, overgrown leaves.
  // Vanilla runs them once with one Random; here each column draws from a position hash so every chunk writes its own part.
  var NR_CHANCE = [1, 1, 1, 1, 1, 1, 1, 0.9, 0.9, 0.8, 0.7, 0.6, 0.4, 0.2];
  SU.portalBasePiece = function (box, o) {
    var p = { kind: 'portalbase', box: box, cold: !!o.cold, overgrown: !!o.overgrown, vines: !!o.vines, onSurface: !!o.onSurface,
              oceanFloor: !!o.oceanFloor, nether: !!o.nether, seed: JG.hash4(0x9B45, box[0], box[1], box[2]) };
    var mx = box[0] + ((box[3] - box[0] + 1) >> 1), mz = box[2] + ((box[5] - box[2] + 1) >> 1);
    p.mx = mx; p.mz = mz;
    p.x0 = Math.min(box[0], mx - 14); p.x1 = Math.max(box[3], mx + 14);
    p.z0 = Math.min(box[2], mz - 14); p.z1 = Math.max(box[5], mz + 14);
    p.y0 = box[1] - 12; p.y1 = box[4] + 1;
    return p;
  };

  SU.writePortalBase = function (SB, cx, cz, p) {
    var n = 0, ox = cx << 4, oz = cz << 4, box = p.box, minY = box[1], S = NS.States, R = NS.Reg;
    var NR = A.stateOf('netherrack'), MAGMA = A.stateOf('magma_block'), OBS = A.stateOf('obsidian'), LEAF = A.stateOf('jungle_leaves');
    if (R.PROP.persistent !== undefined) LEAF = S.withProp(LEAF, R.PROP.persistent, R.PVAL['true']);
    function rnd(salt, x, y, z) { return JG.hash4(p.seed ^ salt, x, y, z) * JG.HASH1; }
    function place(x, y, z) {
      if (y < MINY) return;
      n += A.set(SB, cx, cz, x, y, z, (!p.cold && rnd(1, x, y, z) < 0.07) ? MAGMA : NR);
    }
    function column(x, y, z) {   // updateNetherracks: this cell, then down while nextFloat < 0.5, at most 8 more
      place(x, y, z);
      for (var i = 8; i > 0 && rnd(2, x, y, z) < 0.5; i--) { y--; place(x, y, z); }
    }
    function leaves(x, y, z) {
      if (rnd(3, x, y, z) < 0.5 && A.get(SB, cx, cz, x, y, z) === NR && A.get(SB, cx, cz, x, y + 1, z) === 0) n += A.set(SB, cx, cz, x, y + 1, z, LEAF);
    }
    var half = (((box[3] - box[0] + 1) + (box[5] - box[2] + 1)) / 2) | 0;
    var off = (rnd(4, p.mx, minY, p.mz) * Math.max(1, 8 - ((half / 2) | 0))) | 0;
    var x, y, z;
    for (x = Math.max(ox, p.mx - 14); x <= Math.min(ox + 15, p.mx + 14); x++) {
      for (z = Math.max(oz, p.mz - 14); z <= Math.min(oz + 15, p.mz + 14); z++) {
        var d = Math.abs(x - p.mx) + Math.abs(z - p.mz) + off;
        if (d >= NR_CHANCE.length || !(rnd(5, x, 0, z) < NR_CHANCE[d])) continue;
        var h = minY;   // Nether: the WG heightmap is the roof, so min(minY, h) is minY
        if (!p.nether) {
          h = NS.Column.height(x, z);
          if (!p.oceanFloor) h = Math.max(h, ST.G.params.seaLevel | 0);
          if (!p.onSurface) h = Math.min(minY, h);
        }
        if (Math.abs(h - minY) > 3) continue;
        var cur = A.get(SB, cx, cz, x, h, z);
        if (cur <= 0 || cur === OBS || JG.cannotReplace(cur) || (!p.nether && S.name(cur).indexOf('lava') === 0)) continue;
        place(x, h, z);
        if (p.overgrown) leaves(x, h, z);
        column(x, h - 1, z);
      }
    }
    for (x = Math.max(ox, box[0] + 1); x <= Math.min(ox + 15, box[3] - 1); x++) {
      for (z = Math.max(oz, box[2] + 1); z <= Math.min(oz + 15, box[5] - 1); z++) {
        if (A.get(SB, cx, cz, x, minY, z) === NR) column(x, minY - 1, z);
      }
    }
    if (!p.vines && !p.overgrown) return n;
    var VINE = A.stateOf('vine'), SIDES = [['north', 0, -1, 'south'], ['east', 1, 0, 'west'], ['south', 0, 1, 'north'], ['west', -1, 0, 'east']];
    for (x = Math.max(ox, box[0]); x <= Math.min(ox + 15, box[3]); x++) {
      for (z = Math.max(oz, box[2]); z <= Math.min(oz + 15, box[5]); z++) {
        for (y = minY; y <= box[4]; y++) {
          var st = A.get(SB, cx, cz, x, y, z);
          if (p.vines && st > 0 && st !== VINE) {
            var side = SIDES[(rnd(6, x, y, z) * 4) | 0], vx = x + side[1], vz = z + side[2];
            // a neighbour in the next chunk cannot be read from here: that one vine is skipped
            if (S.opaque[st] && A.get(SB, cx, cz, vx, y, vz) === 0) n += A.set(SB, cx, cz, vx, y, vz, S.withProp(VINE, R.PROP[side[3]], R.PVAL['true']));
          }
          if (p.overgrown) leaves(x, y, z);
        }
      }
    }
    return n;
  };

  /**
   * A hand-built piece: a flat list of [dx, dy, dz, state] in the piece's own frame, rotated
   * with the piece. The procedural structures — the huts and the two temples — are built into
   * one of these at EXPAND time, so the write pass is the same loop for every kind and the
   * randomness is spent once, in the piece pass, where it is a pure function of the start.
   */
  SU.blocksPiece = function (ox, oy, oz, rot, cells, w, h2, d) {
    var s = (rot & 1) ? [d, h2, w] : [w, h2, d];
    return { kind: 'blocks', ox: ox, oy: oy, oz: oz, rot: rot & 3, cells: cells, w: w, d: d,
             x0: ox, y0: oy, z0: oz, x1: ox + s[0] - 1, y1: oy + s[1] - 1, z1: oz + s[2] - 1 };
  };

  SU.writeBlocks = function (SB, cx, cz, p) {
    var n = 0, ox = cx << 4, oz = cz << 4;
    var c = p.cells;
    if (p.downs && p.downsFirst) n += SU.writeDowns(SB, cx, cz, p);
    for (var i = 0; i < c.length; i += 4) {
      var lx = c[i], ly = c[i + 1], lz = c[i + 2], st = c[i + 3];
      var wx, wz;
      switch (p.rot) {
        case 0: wx = p.ox + lx; wz = p.oz + lz; break;
        case 1: wx = p.ox + (p.d - 1 - lz); wz = p.oz + lx; break;
        case 2: wx = p.ox + (p.w - 1 - lx); wz = p.oz + (p.d - 1 - lz); break;
        default: wx = p.ox + lz; wz = p.oz + (p.w - 1 - lx); break;
      }
      if (wx < ox || wx > ox + 15 || wz < oz || wz > oz + 15) continue;
      var wy = p.oy + ly;
      if (wy < MINY || wy >= MINY + H) continue;
      var out;
      if (st === -1) out = 0;                                  // CLEAR: this cell becomes air
      else if (st === SU.SEA) out = wy <= (ST.G.params.seaLevel | 0) ? waterState() : 0;
      else out = p.rot ? JG.rotateStateReal(st, p.rot) : st;
      n += A.set(SB, cx, cz, wx, wy, wz, out);
      // a piece that names a spawner mob (`p.mob`) gets it on its spawner cell, same channel the
      // mineshaft's cave_spider cage uses (NS.Spawner in-context, else Gen.spawnerLog for the worker)
      if (p.mob && st === p.mobState) {
        if (NS.Spawner && NS.Spawner.assign) NS.Spawner.assign(wx, wy, wz, p.mob);
        else if (NS.Gen && NS.Gen.spawnerLog) NS.Gen.spawnerLog.push([wx, wy, wz, p.mob]);
      }
    }
    if (p.loot && NS.Gen && NS.Gen.chestLog) for (var j = 0; j < p.loot.length; j++) {   // rot-0 pieces only: [dx, dy, dz, table]
      var l = p.loot[j], gx = p.ox + l[0], gz = p.oz + l[2];
      if ((gx >> 4) === cx && (gz >> 4) === cz) NS.Gen.chestLog.push([gx, p.oy + l[1], gz, l[3]]);
    }
    if (p.downs && !p.downsFirst) n += SU.writeDowns(SB, cx, cz, p);
    if (p.chests && NS.Gen && NS.Gen.chestLog) SU.logChests(cx, cz, p);
    if (p.ents && NS.Gen && NS.Gen.entityLog) SU.writeBlockEnts(cx, cz, p);
    return n;
  };

  /**
   * StructurePiece.orientateChest: `op` = is the neighbour north, east, south, west an opaque full cube. Exactly one: face away
   * from it. Else start from the default north and turn: opposite, clockwise, opposite, each only while the facing is blocked.
   */
  SU.FACINGS = ['north', 'east', 'south', 'west'];
  SU.chestFacing = function (op) {
    var one = -1, count = 0, f = 0, i;
    for (i = 0; i < 4; i++) if (op[i]) { one = i; count++; }
    if (count === 1) return (one + 2) & 3;
    if (op[f]) f = 2;
    if (op[f]) f = (f + 1) & 3;
    if (op[f]) f = (f + 2) & 3;
    return f;
  };

  /** `p.chests` = [[lx, ly, lz]...]: each is logged with `p.chestLoot` by the one chunk holding it (World.stockChests). */
  SU.logChests = function (cx, cz, p) {
    for (var i = 0; i < p.chests.length; i++) {
      var lx = p.chests[i][0], lz = p.chests[i][2], wx, wz;
      switch (p.rot) {
        case 0: wx = p.ox + lx; wz = p.oz + lz; break;
        case 1: wx = p.ox + (p.d - 1 - lz); wz = p.oz + lx; break;
        case 2: wx = p.ox + (p.w - 1 - lx); wz = p.oz + (p.d - 1 - lz); break;
        default: wx = p.ox + lz; wz = p.oz + (p.w - 1 - lx); break;
      }
      if ((wx >> 4) === cx && (wz >> 4) === cz) NS.Gen.chestLog.push([wx, p.oy + p.chests[i][1], wz, p.chestLoot]);
    }
  };

  /** `StructurePiece.fillDownwards`: from local y -1 (or a down's own 4th entry) while the cell is air or water; `p.downs` = [[lx, lz, state, ly?]...]. */
  SU.writeDowns = function (SB, cx, cz, p) {
    var n = 0, ox = cx << 4, oz = cz << 4;
    for (var i = 0; i < p.downs.length; i++) {
      var lx = p.downs[i][0], lz = p.downs[i][1], wx, wz;
      switch (p.rot) {
        case 0: wx = p.ox + lx; wz = p.oz + lz; break;
        case 1: wx = p.ox + (p.d - 1 - lz); wz = p.oz + lx; break;
        case 2: wx = p.ox + (p.w - 1 - lx); wz = p.oz + (p.d - 1 - lz); break;
        default: wx = p.ox + lz; wz = p.oz + (p.w - 1 - lx); break;
      }
      if (wx < ox || wx > ox + 15 || wz < oz || wz > oz + 15) continue;
      for (var y = p.oy + (p.downs[i].length > 3 ? p.downs[i][3] : -1); y > MINY + 1; y--) {
        var cur = A.get(SB, cx, cz, wx, y, wz);
        if (cur < 0) break;
        if (cur !== 0 && !NS.States.waterIn[cur]) break;
        n += A.set(SB, cx, cz, wx, y, wz, p.downs[i][2]);
      }
    }
    return n;
  };

  /** `p.ents` = [[id, lx, ly, lz]...] in the piece frame (cell centres); each is logged by the one chunk holding it. */
  SU.writeBlockEnts = function (cx, cz, p) {
    for (var i = 0; i < p.ents.length; i++) {
      var en = p.ents[i], lx = en[1], lz = en[3], wx, wz;
      switch (p.rot) {
        case 0: wx = p.ox + lx; wz = p.oz + lz; break;
        case 1: wx = p.ox + (p.d - lz); wz = p.oz + lx; break;
        case 2: wx = p.ox + (p.w - lx); wz = p.oz + (p.d - lz); break;
        default: wx = p.ox + lz; wz = p.oz + (p.w - lx); break;
      }
      if ((Math.floor(wx) >> 4) === cx && (Math.floor(wz) >> 4) === cz) NS.Gen.entityLog.push([en[0], wx, p.oy + en[2], wz, 0]);
    }
  };

  /**
   * ⚠ THE SECOND CLEAR MARKER, AND D-226 IS WHY IT HAD TO EXIST — D-212's FOURTH WRITER.
   *
   * `-1` means "this cell becomes AIR", and for a building on land that is what a hollow is.
   * A building under the SEA is a different thing: vanilla's `OceanMonumentPiece` never writes
   * air at all — every empty cell of a monument goes through `generateWaterBox`, so the finished
   * building is FULL of water and a player swims through it. MC-Lite hollowed the monument with
   * `-1` and turned **41,362 cells of ocean into air per monument** — 78.6% of every natural
   * water cell in its window, measured over two monuments on two seeds. That is the defect D-212
   * named for the shave and for the template writer, in the one writer neither of them reached.
   *
   * `SU.SEA` is the hollow that does not drain: water at or below the sea level, air above it.
   * The clamp is vanilla's own — `OceanMonumentBuilding.postProcess` floods its box up to
   * `max(getSeaLevel(), 64)` and no further — and it is what stops a turret that pokes out of the
   * water from carrying a column of sea inside its roof.
   *
   * ⚠ IT IS A PURE FUNCTION OF `wy`, so it obeys D-185: all nine chunks that write this piece
   * decide the same thing about the same cell, and there is no seam. It reads no block, so it
   * costs nothing over `-1`.
   */
  SU.SEA = -2;
  var _water = -1;
  function waterState() {
    if (_water < 0) _water = A.stateOf('water') || 0;
    return _water;
  }

  // A cell list builder, so the procedural shapes below read as shapes.
  function Cells() { this.a = []; }
  Cells.prototype.set = function (x, y, z, st) { this.a.push(x, y, z, st); return this; };
  Cells.prototype.box = function (x0, y0, z0, x1, y1, z1, st) {
    for (var y = y0; y <= y1; y++) for (var z = z0; z <= z1; z++) for (var x = x0; x <= x1; x++) this.a.push(x, y, z, st);
    return this;
  };
  Cells.prototype.shell = function (x0, y0, z0, x1, y1, z1, st) {
    for (var y = y0; y <= y1; y++) for (var z = z0; z <= z1; z++) for (var x = x0; x <= x1; x++) {
      if (x === x0 || x === x1 || y === y0 || y === y1 || z === z0 || z === z1) this.a.push(x, y, z, st);
    }
    return this;
  };
  SU.Cells = Cells;
})(MCL);

// ═══════════════════════════════════════════════════════════════════════════════════════════
// THE FIVE STRUCTURES (PLAN W16)
// ═══════════════════════════════════════════════════════════════════════════════════════════
//
// ⚠ TWO OF THEM ARE DATA AND THREE ARE CODE, and the split is Mojang's, not a choice made here.
// `igloo` and `ruined_portal` are NBT templates (3 and 13 of them), so they are placed by W15's
// writer. `swamp_hut`, `desert_pyramid` and `jungle_pyramid` have no `.nbt` in the jar at all —
// they are `SwamplandHutPiece`, `DesertPyramidPiece` and `JunglePyramidPiece`, compiled Java —
// so they are built here, in the same terms D-124 and D-185 use: the SILHOUETTE and the
// materials are vanilla's and checkable against a screenshot; the interiors are simplified where
// what they contain is a loot chest or a trapped-TNT redstone circuit this build has no block
// entities for (PLAN G2/G17), and that is said here rather than implied.

(function (NS) {
  'use strict';

  var ST = NS.Structures, JG = NS.Jigsaw, SU = NS.StructSurface;
  var A = ST.api;
  var CFG = NS.CFG, MINY = CFG.WORLD_MIN_Y, H = CFG.CHUNK_H;

  /** The shared shape of a surface structure: survey, reject, beard, place. */
  function surfaceGrammar(cfg, o) {
    // a template-driven structure with no template blob has nothing to place; say so rather
    // than reading a null header three calls deep (D-188)
    if (o.needsTemplates && !(NS.Jigsaw && NS.Jigsaw.ready)) return null;
    return {
      reach: o.reach,
      name: o.name,
      oceanRng: !!o.carverRng,   // #14023: igloo and swamp_hut draw from setCarverSeed's ChunkRandom (vanilla's StructureStart context random)
      /** The biome probe, before anything is built — see the note in `buildStart` (D-192). */
      preProbeY: function (ccx, ccz) { return NS.Column.height((ccx << 4) + 8, (ccz << 4) + 8); },
      /**
       * The biome probe is the SURFACE, which is where these stand — the survey's own mean
       * ground level, recorded by `expand` rather than re-derived, so the probe and the
       * placement cannot disagree.
       */
      sampleY: function (start) { return start.__surfaceY === undefined ? start.y0 : start.__surfaceY; },
      gate: o.gate || null,
      oceanRng: !!o.carverRng,   // #14022: vanilla's ChunkRandom.setCarverSeed(worldSeed, x, z) draws the piece orientation
      expand: function (start, r) {
        var ccx = start.cx, ccz = start.cz;
        // #14022: vanilla's scattered pieces (DesertTempleGenerator, JungleTempleGenerator) start AT THE CHUNK CORNER
        // (getStartX/getStartZ), their box running +w-1 / +d-1 from it, so a grammar can name where its middle stands
        // relative to that corner (`o.mid`); the default is the chunk centre the other surface grammars use.
        var mid = { x: (ccx << 4) + (o.mid ? o.mid[0] : 8), z: (ccz << 4) + (o.mid ? o.mid[1] : 8) };
        var rot = r.nextInt(4);
        var half = o.half;
        var s = SU.survey(mid.x - half, mid.z - half, mid.x + half, mid.z + half, 4);
        // ⚠ "ON LAND" IS A TEST ON THE CENTRE, NOT ON EVERY COLUMN. The first version rejected a
        // site if ANY column in the window was below sea level, which on a coastline threw away
        // every site within eleven blocks of water and cut igloos to a seventh of vanilla's
        // density. A structure stands where its middle stands; the beard deals with the edges.
        if (o.needsWater && s.water < s.n) return null;
        // ⚠ PLAN §9 risk 5: MC-Lite's terracing makes harder edges than vanilla, so a flatness
        // test tuned for vanilla rejects too much. The tolerance is per structure and the
        // rejection rate is REPORTED by `structcheck` rather than assumed acceptable.
        ST.surveyed[o.name] = (ST.surveyed[o.name] || 0) + 1;
        start.__surfaceY = s.y;
        // ⚠ AND VANILLA HAS NEITHER TEST AT ALL — see `SU.tooRough` and `SU.tooLow` (D-243).
        // #14022: vanilla's scattered-piece gate is `getMinCornerHeight(w, d) >= seaLevel`, the lowest of the four corners of the
        // box that starts at the chunk corner, read from the NOISE heightmap (solid ground, no sea): so a coast or a pond fails it.
        var gy = 1e9;
        if (o.needsLand && o.corner) {
          var sx = ccx << 4, sz = ccz << 4, CH = NS.Column.height;
          gy = Math.min(CH(sx, sz), CH(sx, sz + o.corner[1]), CH(sx + o.corner[0], sz), CH(sx + o.corner[0], sz + o.corner[1]));
        } else if (o.needsLand) gy = NS.Column.height(mid.x, mid.z);
        if (SU.tooLow(o.name, gy, o.landVeto)) return null;
        if (SU.tooRough(o.name, s.spread, o.maxSpread, o.spreadVeto)) return null;
        return o.build(start, r, rot, mid.x, s.y, mid.z, s);
      },
      write: SU.write
    };
  }
  SU.surfaceGrammar = surfaceGrammar;
  // ⚠ MEASURED, NOT ASSUMED — PLAN §9's risk 5 in one pair of counters. *"Terraced terrain
  // rejects too many village sites; W17's suitability score is tunable. **Measure the rejection
  // rate before tuning.**"* These are that measurement, and `structcheck` §6 prints and bounds
  // them. The tolerances below were then set FROM the measured spread distribution (D-188):
  // over 600 sample sites the ground spread across a 22-block window is 3 at the median and 16
  // at the ninth decile, so a tolerance of 4 — which is what the first draft used — rejects the
  // majority of ordinary desert.
  ST.rejected = ST.rejected || Object.create(null);
  ST.surveyed = ST.surveyed || Object.create(null);
  // ⚠ WHAT WOULD HAVE BEEN REJECTED, kept apart from what WAS — see the two helpers below.
  ST.overSpread = ST.overSpread || Object.create(null);
  ST.overWater = ST.overWater || Object.create(null);

  // ── ⚠⚠ THE SITE VETOES ARE NOT VANILLA'S, AND THE REAL GAME IS WHAT SAID SO (D-243) ────────
  //
  // Not one 1.18.2 overworld structure tests its site for flatness or for dry land. Every
  // `checkLocation` in the jar is a probability gate and a biome test and nothing else, and the
  // answer key proves it from the other side: over the 184 starts the real game placed in the
  // two golden worlds, MC-Lite's own placement machinery REFUSED 13 of vanilla's own chunks —
  // 10 on flatness (ruined_portal 5, shipwreck 2, village 2, pillager_outpost 1) and 1 on dry
  // land (a desert_pyramid whose middle column stands at y=62 against a sea level of 63). A
  // veto that throws away sites the real game builds on is not a cheapness deviation; it is a
  // count deviation, and the count is licensed by nothing.
  //
  // ⚠ SO WHY IS THE VETO STILL HERE AT ALL? Because for three families it is load-bearing, and
  // `structcheck` §9 is the evidence rather than an opinion: with every veto removed, §9's
  // "every placed floor is supported" fails on `jungle_pyramid` with 10 floor cells over air.
  // The compiled-Java pieces — `desert_pyramid`, `jungle_pyramid`, `swamp_hut` — are the three
  // structures this build writes without a beard under them, so they are the three that keep
  // the veto, and D-243 names that as the deviation with its measured size. Everything else
  // takes vanilla's answer and lets the beard do the work.
  //
  // The measurement does NOT go away with the veto: both helpers count the site whether or not
  // they reject it, so `structcheck` §9 still prints the spread distribution PLAN §9's risk 5
  // asked for, and can still see a family whose sites are all rough.

  /** Record a site rougher than this family's tolerance; reject it only where `veto` is set. */
  SU.tooRough = function (name, spread, max, veto) {
    if (!(spread > max)) return false;
    ST.overSpread[name] = (ST.overSpread[name] || 0) + 1;
    if (!veto) return false;
    ST.rejected[name] = (ST.rejected[name] || 0) + 1;
    return true;
  };
  /** The same, for a site whose middle column stands below sea level. */
  SU.tooLow = function (name, groundY, veto) {
    if (groundY >= SU.sea()) return false;
    ST.overWater[name] = (ST.overWater[name] || 0) + 1;
    if (!veto) return false;
    ST.rejected[name] = (ST.rejected[name] || 0) + 1;
    return true;
  };

  // ── IGLOO ─────────────────────────────────────────────────────────────────────────────────
  //
  // `IglooPieces`: the dome (`igloo/top`, 7x5x8) always; then one time in two a LADDER SHAFT of
  // `igloo/middle` (3x3x3, four to seven of them) down to `igloo/bottom` (7x6x9), the basement
  // with the two villagers in it. The shaft's horizontal offset inside the dome is vanilla's
  // fixed (3, ?, 5) trapdoor position.
  ST.register('igloo', function (cfg) {
    return surfaceGrammar(cfg, {
      name: 'igloo', carverRng: true, needsTemplates: true, reach: 2, half: 5, maxSpread: 8, needsLand: true,
      // no veto: the igloo is a template with a beard under it, and D-243's answer key says
      // vanilla tests neither the flatness nor the waterline.
      spreadVeto: false, landVeto: false,
      build: function (start, r, rot, mx, my, mz, s) {
        // #14023: IglooGenerator verbatim. Origin = chunk start at y 90; per template pos = origin + OFFSETS_FROM_TOP - (0, depth, 0);
        // the box is Structure.createBox(pos, rot, pivot = OFFSETS, size) (rotation about the pivot). Piece order: bottom, middles, top.
        // The piece Y is the engine's own terrain (vanilla shifts every piece by heightmap - 91 at generate time; ruling: terrain differs).
        var T = NS.Templates;
        var OFF = { 'igloo/top': [3, 5, 5], 'igloo/middle': [1, 3, 1], 'igloo/bottom': [3, 6, 7] };
        var FROM = { 'igloo/top': [0, 0, 0], 'igloo/middle': [2, -3, 4], 'igloo/bottom': [0, -3, -2] };
        var X0 = start.cx << 4, Z0 = start.cz << 4, shift = my + 1 - 91;
        function put(id, depth) {
          var e = T.get(T.index(id)), pv = OFF[id], f = FROM[id];
          var px = X0 + f[0], py = 90 + f[1] - depth + shift, pz = Z0 + f[2];
          function tr(x, z) {   // Structure.transformAround(BlockPos, NONE, rot, pivot) about (pv.x, pv.z)
            switch (rot & 3) {
              case 1: return [pv[0] + pv[2] - z, pv[2] - pv[0] + x];
              case 2: return [pv[0] + pv[0] - x, pv[2] + pv[2] - z];
              case 3: return [pv[0] - pv[2] + z, pv[0] + pv[2] - x];
              default: return [x, z];
            }
          }
          var a = tr(0, 0), b = tr(e.sx - 1, e.sz - 1);
          return SU.templatePiece(id, rot, px + Math.min(a[0], b[0]), py, pz + Math.min(a[1], b[1]), {});
        }
        var pieces = [];
        var basement = r.nextDouble() < 0.5;
        var depth = basement ? (r.nextInt(8) + 4) : 0;
        // the beard keeps the dome standing on this engine's terrain (terrain adaptation is the engine's, not a vanilla piece)
        var top = T.get(T.index('igloo/top')), sz = [0, 0, 0]; JG.rotSize(top, rot, sz);
        var ox = mx - (sz[0] >> 1), oz = mz - (sz[2] >> 1), floorY = my + 1;
        var bd = SU.beardPiece(ox, oz, ox + sz[0] - 1, oz + sz[2] - 1, floorY, floorY + top.sy, 3);
        pieces.push(bd, SU.shavePiece(bd));
        if (basement) {
          pieces.push(put('igloo/bottom', depth * 3));
          for (var i = 0; i < depth - 1; i++) pieces.push(put('igloo/middle', i * 3));
        }
        var dome = put('igloo/top', 0);
        var hx = X0 + 3, hy = 90 + shift, hz = Z0 + 5;   // the pivot column (3,0,5), the same in all four rotations
        pieces.push(dome, { kind: 'igloosnow', x0: hx, y0: hy, z0: hz, x1: hx, y1: hy, z1: hz });
        return pieces;
      }
    });
  });

  // ── RUINED PORTAL ─────────────────────────────────────────────────────────────────────────
  //
  // `RuinedPortalPiece`. Thirteen templates — ten `portal_N` and three `giant_portal_N` — and
  // the `portal_type` in the config picks which BIOME variant of the structure set placed it,
  // not which template. Vanilla then chooses a vertical placement (on the surface, partly
  // buried, on the ocean floor, in a mountain, underground) and applies a `block_rot` integrity
  // so the frame is broken rather than whole, plus a blob of netherrack under it.
  //
  // ⚠ The lava, the chest and the netherrack blob: the blob is here, the LAVA is here, and the
  // chest is a bare `chest` block with nothing in it — D-141's rule, for D-141's reason.
  // The NETHER variant (`Type.NETHER`, VerticalPlacement.IN_NETHER): airPocket 50%, y 32..100 (or the
  // 27..29 / 29..100 lava-sea draw), then down until three of the four corner columns are solid,
  // and every stone-ish block turned to blackstone (`replaceWithBlackstone`).
  /** The template piece (processors, mirror, air pocket) and the netherrack/vine pass that follows it (#14495). */
  function portalPieces(id, rot, mirror, ox, oy, oz, sz, o) {
    var t = SU.templatePiece(id, rot, ox, oy, oz, {
      writeAir: !!o.airPocket,
      procs: [{ kind: 'rportal', cold: !!o.cold, mossiness: o.mossiness, oceanFloor: !!o.oceanFloor, blackstone: !!o.blackstone }]
    });
    t.mirror = mirror;
    t.ruleAir = true;
    // one piece, vanilla's box (the start's box and containsAt read it); `wbox` is where its netherrack reaches
    t.after = t.wbox = SU.portalBasePiece([ox, oy, oz, ox + sz[0] - 1, oy + sz[1] - 1, oz + sz[2] - 1], o);
    return [t];
  }
  function netherPortal(cfg) {
    if (!(NS.Jigsaw && NS.Jigsaw.ready) || !NS.NetherTerrain) return null;
    var cornerCache = new Map();
    function solid(x, y, z) {
      if (!NS.NetherTerrain.state()) NS.NetherTerrain.init(ST.G.seed64 !== undefined ? ST.G.seed64 : ST.G.seed);
      var cx = x >> 4, cz = z >> 4, k = cx + ',' + cz, g = cornerCache.get(k);
      if (!g) { if (cornerCache.size > 64) cornerCache.clear(); g = NS.NetherTerrain.corners(cx, cz); cornerCache.set(k, g); }
      return NS.NetherTerrain.densityAt(g, x & 15, y, z & 15) > 0;
    }
    return {
      reach: 3, name: 'ruined_portal',
      oceanRng: true,   // #13604: RuinedPortalFeature.addPieces draws from setCarverSeed's ChunkRandom, not the engine's per-step stream
      preProbeY: function () { return 64; },
      sampleY: function (start) { return start.__surfaceY === undefined ? start.y0 : start.__surfaceY; },
      expand: function (start, r) {
        var T = NS.Templates;
        var air = r.nextFloat() < 0.5;
        var rare = r.nextFloat() < 0.05;
        var n = rare ? (1 + r.nextInt(3)) : (1 + r.nextInt(10));
        var id = rare ? ('ruined_portal/giant_portal_' + n) : ('ruined_portal/portal_' + n);
        var rot = r.nextInt(4);
        var mirror = r.nextFloat() < 0.5 ? 0 : 1;   // NONE / FRONT_BACK (x -> -x)
        var e = T.get(T.index(id)), sz = [0, 0, 0]; JG.rotSize(e, rot, sz);
        // Structure.createBox: the corners (0,0,0) and size-1 are mirrored, then rotated about the pivot (size/2, size/2) and moved
        // to the chunk's START pos (chunk x*16, z*16 - not its middle). The blocks are mirrored by `piece.mirror` (#14495).
        var px = e.sx >> 1, pz = e.sz >> 1, mnx = 1e9, mnz = 1e9;
        for (var q = 0; q < 2; q++) {
          var tx = q ? e.sx - 1 : 0, tz = q ? e.sz - 1 : 0;
          if (mirror) tx = -tx;
          var rx = tx, rz = tz;
          if (rot === 1) { rx = px + pz - tz; rz = pz - px + tx; } else if (rot === 2) { rx = 2 * px - tx; rz = 2 * pz - tz; } else if (rot === 3) { rx = px - pz + tz; rz = px + pz - tx; }   // CW_90 / CW_180 / CCW_90
          if (rx < mnx) mnx = rx; if (rz < mnz) mnz = rz;
        }
        var ox = (start.cx << 4) + mnx, oz = (start.cz << 4) + mnz;
        var y0;
        if (air) y0 = 32 + r.nextInt(69);
        else if (r.nextFloat() < 0.5) y0 = 27 + r.nextInt(3);
        else y0 = 29 + r.nextInt(72);
        var xs = [ox, ox + sz[0] - 1], zs = [oz, oz + sz[2] - 1], y = y0, floor = 15;
        // the column sample includes the lava sea (y <= 31): not air, so it counts for the WORLD_SURFACE_WG test
        for (; y > floor; y--) {
          var c = 0;
          for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) if (y <= 31 || solid(xs[a], y, zs[b])) c++;
          if (c >= 3) break;
        }
        start.__surfaceY = y;
        return portalPieces(id, rot, mirror, ox, y, oz, sz, { airPocket: air, mossiness: 0, nether: true, blackstone: true });
      },
      write: SU.write
    };
  }

  // #13900: the overworld variants are ONE template piece placed by RuinedPortalFeature.addPieces' own rule: setup draws by
  // portal_type, the template, rotation, mirror, the box centre's heightmap, then getFloorHeight's placement draw and the
  // "three of four corner columns" walk down. WORLD_SURFACE_WG counts water, OCEAN_FLOOR_WG (on_ocean_floor) does not.
  // The column sample is the engine's cave-free column: stone to Column.height, sea water to sea level, air above.
  function overworldPortal(cfg) {
    if (!(NS.Jigsaw && NS.Jigsaw.ready)) return null;
    var type = String(cfg.portal_type || 'standard');
    function colSolid(oceanFloor, x, y, z) {
      var h = NS.Column.height(x, z), sea = ST.G.params.seaLevel | 0;
      if (y <= h) return true;
      return !oceanFloor && y <= sea;
    }
    return {
      reach: 3, name: 'ruined_portal',
      oceanRng: true,
      // #13900: RuinedPortalFeature asks the biome at the START POS (the chunk's corner block) at the piece's floor Y, after the draws, not at the chunk middle
      probeCorner: true,
      sampleY: function (start) { return start.__surfaceY === undefined ? start.y0 : start.__surfaceY; },
      expand: function (start, r) {
        var T = NS.Templates, VP;   // 0 on_land, 1 partly_buried, 2 on_ocean_floor, 3 in_mountain, 4 underground
        var air;
        if (type === 'desert') { VP = 1; air = false; }
        else if (type === 'jungle') { VP = 0; air = r.nextFloat() < 0.5; }
        else if (type === 'swamp') { VP = 2; air = false; }
        else if (type === 'mountain') { var m = r.nextFloat() < 0.5; VP = m ? 3 : 0; air = m || r.nextFloat() < 0.5; }
        else if (type === 'ocean') { VP = 2; air = false; }
        else { var u = r.nextFloat() < 0.5; VP = u ? 4 : 0; air = u || r.nextFloat() < 0.5; }
        var rare = r.nextFloat() < 0.05;
        var n = rare ? (1 + r.nextInt(3)) : (1 + r.nextInt(10));
        var id = rare ? ('ruined_portal/giant_portal_' + n) : ('ruined_portal/portal_' + n);
        var rot = r.nextInt(4);
        var mirror = r.nextFloat() < 0.5 ? 0 : 1;
        var e = T.get(T.index(id)), sz = [0, 0, 0]; JG.rotSize(e, rot, sz);
        var px = e.sx >> 1, pz = e.sz >> 1, mnx = 1e9, mnz = 1e9;
        for (var q = 0; q < 2; q++) {
          var tx = q ? e.sx - 1 : 0, tz = q ? e.sz - 1 : 0;
          if (mirror) tx = -tx;
          var rx = tx, rz = tz;
          if (rot === 1) { rx = px + pz - tz; rz = pz - px + tx; } else if (rot === 2) { rx = 2 * px - tx; rz = 2 * pz - tz; } else if (rot === 3) { rx = px - pz + tz; rz = px + pz - tx; }
          if (rx < mnx) mnx = rx; if (rz < mnz) mnz = rz;
        }
        var ox = (start.cx << 4) + mnx, oz = (start.cz << 4) + mnz;
        var oceanFloor = VP === 2;
        // BlockBox.getCenter = min + (max-min+1)/2 (integer)
        var cxm = ox + ((sz[0]) >> 1), czm = oz + ((sz[2]) >> 1);
        var hc = NS.Column.height(cxm, czm);
        if (!oceanFloor) hc = Math.max(hc, ST.G.params.seaLevel | 0);
        var base = hc;                       // getHeight(...) - 1: the top block
        var by = sz[1], y0;
        var chooseH = function (lo, hi) { return lo < hi ? lo + r.nextInt(hi - lo + 1) : hi; };
        if (VP === 3) y0 = chooseH(70, base - by);
        else if (VP === 4) y0 = chooseH(-64 + 15, base - by);
        else if (VP === 1) y0 = base - by + 2 + r.nextInt(7);
        else y0 = base;
        var xs = [ox, ox + sz[0] - 1], zs = [oz, oz + sz[2] - 1], y = y0, floor = -64 + 15;
        for (; y > floor; y--) {
          var c = 0;
          for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) if (colSolid(oceanFloor, xs[a], y, zs[b])) c++;
          if (c >= 3) break;
        }
        start.__surfaceY = y;
        // Properties per portal_type (RuinedPortalFeature.addPieces); cold = the biome at the start pos is below 0.15
        var cold = false;
        if (type === 'mountain' || type === 'ocean' || type === 'standard') {
          var bx = start.cx << 4, bz = start.cz << 4;
          cold = NS.Biomes.temperatureAt(ST.G.biomeAt3Sparse(bx, y, bz), bx, y, bz) < 0.15;
        }
        var moss = type === 'desert' ? 0 : type === 'jungle' || type === 'ocean' ? 0.8 : type === 'swamp' ? 0.5 : 0.2;
        return portalPieces(id, rot, mirror, ox, y, oz, sz, { airPocket: air, mossiness: moss, cold: cold, overgrown: type === 'jungle',
          vines: type === 'jungle' || type === 'swamp', onSurface: VP === 0 || VP === 2, oceanFloor: VP === 2 });
      },
      write: SU.write
    };
  }

  ST.register('ruined_portal', function (cfg) {
    if (String(cfg.portal_type) === 'nether') return netherPortal(cfg);
    return overworldPortal(cfg);
  });

  // ── SWAMP HUT ─────────────────────────────────────────────────────────────────────────────
  //
  // `SwampHutGenerator.generate` (.decomp), block for block, in the order vanilla writes them (#14013): the 7x7x9 piece, local
  // y 0 at hPos (the mean surface), spruce planks, four oak-log stilts that run DOWN through air/water (`fillDownwards`),
  // oak fences, a crafting table, a cauldron, a potted red mushroom, and a spruce-stair roof. There is NO beard: the hut's
  // terrain_adaptation is none, and the stilts are what stand it on whatever is there. The witch and the cat are spawned by
  // the structure-spawn channel (07i/07x2, containsAt), not here.
  ST.register('swamp_hut', function (cfg) {
    return surfaceGrammar(cfg, {
      name: 'swamp_hut', carverRng: true, reach: 2, half: 5, maxSpread: 8,
      // ⚠ NO `needsLand` — a swamp hut stands ON stilts IN the water, and it never had one.
      spreadVeto: true,
      build: function (start, r, rot, mx, my, mz, s) {
        var PL = A.stateOf('spruce_planks'), LOG = A.stateOf('oak_log'), FE = A.stateOf('oak_fence');
        var CAULD = A.stateOf('cauldron'), CT = A.stateOf('crafting_table'), POT = A.stateOf('potted_red_mushroom');
        var SS = A.stateOf('spruce_stairs');
        var c = new SU.Cells();
        c.box(1, 1, 1, 5, 1, 7, PL); c.box(1, 4, 2, 5, 4, 7, PL); c.box(2, 1, 0, 4, 1, 0, PL); c.box(2, 2, 2, 3, 3, 2, PL);
        c.box(1, 2, 3, 1, 3, 6, PL); c.box(5, 2, 3, 5, 3, 6, PL); c.box(2, 2, 7, 4, 3, 7, PL);
        c.box(1, 0, 2, 1, 3, 2, LOG); c.box(5, 0, 2, 5, 3, 2, LOG); c.box(1, 0, 7, 1, 3, 7, LOG); c.box(5, 0, 7, 5, 3, 7, LOG);
        c.set(2, 3, 2, FE); c.set(3, 3, 7, FE); c.set(1, 3, 4, -1); c.set(5, 3, 4, -1); c.set(5, 3, 5, -1);
        c.set(1, 3, 5, POT); c.set(3, 2, 6, CT); c.set(4, 2, 6, CAULD); c.set(1, 2, 1, FE); c.set(5, 2, 1, FE);
        var sN = A.withProp(SS, 'facing', 'north'), sE = A.withProp(SS, 'facing', 'east');
        var sW = A.withProp(SS, 'facing', 'west'), sS = A.withProp(SS, 'facing', 'south');
        c.box(0, 4, 1, 6, 4, 1, sN); c.box(0, 4, 2, 0, 4, 7, sE); c.box(6, 4, 2, 6, 4, 7, sW); c.box(0, 4, 8, 6, 4, 8, sS);
        c.set(0, 4, 1, A.withProp(sN, 'shape', 'outer_right')); c.set(6, 4, 1, A.withProp(sN, 'shape', 'outer_left'));
        c.set(0, 4, 8, A.withProp(sS, 'shape', 'outer_left')); c.set(6, 4, 8, A.withProp(sS, 'shape', 'outer_right'));
        var piece = SU.blocksPiece(mx - 8, my + 1, mz - 8, rot, c.a, 7, 7, 9);   // #14023: SwampHutGenerator's box starts at the chunk's own corner (getStartX/Z)
        // fillDownwards(oak_log, x, -1, z) for z in {2,7}, x in {1,5}: down through air and water until something else
        piece.downs = [[1, 2, LOG], [5, 2, LOG], [1, 7, LOG], [5, 7, LOG]];
        return [piece];
      }
    });
  });

  // ── DESERT PYRAMID ────────────────────────────────────────────────────────────────────────
  //
  // `DesertTempleGenerator.generate` (#14493): the blocks are K.DesertTempleGenerator.ops() (04w2), in vanilla's order. No beard
  // (terrain_adaptation is none): local y 0 stands at the lowest surface of the 21x21 box less nextInt(3) (`adjustToMinHeight`),
  // and `fillDownwards` under local y -5 carries it to the ground. The four chests carry chests/desert_pyramid.
  ST.register('desert_pyramid', function (cfg) {
    return surfaceGrammar(cfg, {
      name: 'desert_pyramid', reach: 3, half: 11, maxSpread: 12, needsLand: true, mid: [10, 10], corner: [21, 21], carverRng: true,
      spreadVeto: false, landVeto: true,   // #14022: vanilla's own gate (the biome, and the lowest of 4 corner heights >= sea level)

      build: function (start, r, rot, mx, my, mz, s) {
        var G = NS.StructureClasses.DesertTempleGenerator, ox = mx - 10, oz = mz - 10;
        var cells = new Map(), downs = [];
        function st(name) {
          if (name === 'air') return -1;
          var m = /^(\w+)\[(\w+)\]$/.exec(name);
          return m ? A.withProp(A.stateOf(m[1]), 'facing', m[2]) : A.stateOf(name);
        }
        G.apply({
          set: function (x, y, z, n) { cells.set(x + ',' + y + ',' + z, [x, y, z, st(n)]); },
          down: function (x, y, z, n) { downs.push([x, z, st(n), y]); }
        });
        // `addChest` -> `orientateChest`: three of a chamber chest's neighbours are solid, so it faces the open one, the middle
        var chests = [];
        G.ops().forEach(function (op) {
          if (op[0] !== 'chest') return;
          var x = op[2], y = op[3], z = op[4];
          var facing = z < 10 ? 'south' : z > 10 ? 'north' : x < 10 ? 'east' : 'west';
          cells.set(x + ',' + y + ',' + z, [x, y, z, A.withProp(A.stateOf('chest'), 'facing', facing)]);
          chests.push([x, y, z]);
        });
        var c = [];
        cells.forEach(function (v) { c.push(v[0], v[1], v[2], v[3]); });
        var low = 1e9, sea = SU.sea();
        for (var i = 0; i < G.WIDTH; i++) for (var j = 0; j < G.DEPTH; j++) low = Math.min(low, Math.max(NS.Column.height(ox + i, oz + j), sea));
        var piece = SU.blocksPiece(ox, low + 1 - r.nextInt(3), oz, rot, c, G.WIDTH, G.HEIGHT, G.DEPTH);
        piece.downs = downs;
        piece.downsFirst = true;   // vanilla fills downwards BEFORE it digs the chamber shaft
        piece.chests = chests;
        piece.chestLoot = 'minecraft:' + G.LOOT;
        return [piece];
      }
    });
  });

  // ── JUNGLE TEMPLE ─────────────────────────────────────────────────────────────────────────
  //
  // `JungleTempleGenerator.generate` (#14494): the op list is K.JungleTempleGenerator (04w2), baked here into box-relative cells with
  // vanilla's own facing (NORTH, EAST, SOUTH, WEST = the carver-seed draw), mirror and rotation (StructurePiece.setOrientation /
  // applyX/ZTransform). No beard and no shave: the piece has no terrain adaptation, its own cobblestone slab goes 4 below hPos.
  // The mossy draw is the start's own stream (not vanilla's per-chunk decoration stream), so all chunks agree (D-185).
  var CW = { north: 'east', east: 'south', south: 'west', west: 'north' };
  var FLIP = { north: 'south', south: 'north' };
  var OPAQUE = { cobblestone: 1, mossy_cobblestone: 1, chiseled_stone_bricks: 1, dispenser: 1, sticky_piston: 1 };
  var HDIRS = [['north', 0, -1], ['east', 1, 0], ['south', 0, 1], ['west', -1, 0]];
  /** "name[k=v,..]" mirrored (LEFT_RIGHT, facing S/W) then rotated (CLOCKWISE_90, facing E/W) -> [name, {k: v}]. */
  function turn(spec, facing) {
    var m = /^([a-z_]+)(?:\[(.*)\])?$/.exec(spec), props = {};
    (m[2] ? m[2].split(',') : []).forEach(function (kv) {
      var p = kv.split('='), k = p[1] ? p[0] : 'facing', v = p[1] || p[0];   // 04w2 writes stairs as [south]
      if (facing >= 2) { k = FLIP[k] || k; v = FLIP[v] || v; }
      if (facing & 1) { k = CW[k] || k; v = CW[v] || v; }
      props[k] = v;
    });
    return [m[1], props];
  }
  /** `StructurePiece.orientateChest` (north is the default facing); `at(dx, dz)` = block name beside the chest. */
  function chestFacing(at) {
    var found = null, i;
    for (i = 0; i < 4; i++) {
      var n = at(HDIRS[i][1], HDIRS[i][2]);
      if (n === 'chest') return 'north';
      if (OPAQUE[n]) { if (found !== null) { found = null; break; } found = i; }
    }
    if (found !== null) return HDIRS[(found + 2) % 4][0];
    var f = 0, op = function () { return OPAQUE[at(HDIRS[f][1], HDIRS[f][2])]; };
    if (op()) f = 2;
    if (op()) f = (f + 1) % 4;
    if (op()) f = (f + 2) % 4;
    return HDIRS[f][0];
  }
  function jungleTemplePiece(X0, Z0, hPos, facing, rnd) {
    var K = NS.StructureClasses.JungleTempleGenerator, W = K.WIDTH, D = K.DEPTH;
    var cells = new Map(), loot = [];
    var bx = function (x, z) { return facing === 1 ? z : facing === 3 ? D - 1 - z : x; };
    var bz = function (x, z) { return facing === 0 ? D - 1 - z : facing === 2 ? z : x; };
    var key = function (x, y, z) { return x + ',' + y + ',' + z; };
    function put(x, y, z, name, props) { cells.set(key(x, y, z), [x, y, z, name, props]); }
    K.apply({
      set: function (x, y, z, spec) { var t = turn(spec, facing); put(bx(x, z), y, bz(x, z), t[0], t[1]); },
      dispenser: function (x, y, z, dir, table) {
        var t = turn('dispenser[facing=' + dir + ']', facing);
        put(bx(x, z), y, bz(x, z), t[0], t[1]); loot.push([bx(x, z), y, bz(x, z), 'minecraft:' + table]);
      },
      chest: function (x, y, z, table) {
        var cx = bx(x, z), cz = bz(x, z);
        var f = chestFacing(function (dx, dz) { var c = cells.get(key(cx + dx, y, cz + dz)); return c ? c[3] : 'air'; });
        put(cx, y, cz, 'chest', { facing: f }); loot.push([cx, y, cz, 'minecraft:' + table]);
      }
    }, rnd);
    var out = [], memo = new Map();
    cells.forEach(function (c) {
      var k = c[3] + JSON.stringify(c[4]), st = memo.get(k);
      if (st === undefined) {
        st = c[3] === 'air' ? -1 : A.stateOf(c[3]);
        for (var p in c[4]) st = A.withProp(st, p, c[4][p]);
        memo.set(k, st);
      }
      out.push(c[0], c[1], c[2], st);
    });
    var side = facing & 1;
    var piece = SU.blocksPiece(X0, hPos, Z0, 0, out, side ? D : W, K.HEIGHT, side ? W : D);
    piece.loot = loot;
    return piece;
  }
  SU.jungleTemplePiece = jungleTemplePiece;

  ST.register('jungle_pyramid', function (cfg) {
    return surfaceGrammar(cfg, {
      name: 'jungle_pyramid', reach: 3, half: 8, maxSpread: 12, needsLand: true, mid: [6, 7], corner: [12, 15], carverRng: true,
      spreadVeto: false, landVeto: true,   // #14022: as the desert pyramid

      build: function (start, r, rot, mx, my, mz, s) {
        // ShiftableStructurePiece.adjustToAverageHeight: the mean first-free Y over the footprint (sea counts) is local y 0
        var X0 = start.cx << 4, Z0 = start.cz << 4, W = rot & 1 ? 15 : 12, D = rot & 1 ? 12 : 15, sum = 0;
        var sea = ST.G.params.seaLevel | 0;
        for (var z = 0; z < D; z++) for (var x = 0; x < W; x++) sum += Math.max(NS.Column.height(X0 + x, Z0 + z), sea) + 1;
        return [jungleTemplePiece(X0, Z0, Math.floor(sum / (W * D)), rot, r)];
      }
    });
  });
})(MCL);
