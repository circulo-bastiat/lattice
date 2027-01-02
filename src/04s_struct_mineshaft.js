// 04s_struct_mineshaft.js — the mineshaft piece grammar (PLAN W14, S2, D-185).
// Runs on: main thread AND workers. No DOM.
//
// PLAN §7's W14 is flagged ⚠ *"reimplementation, not a port"*, and this is the file that flag is
// about: *"mineshafts, `monster_room` dungeons and strongholds are procedural Java with no data
// file to port. Corridors, crossings, rooms, rails, cobwebs, chests and the stronghold's
// ~14-piece room grammar are all code."*
//
// So what IS ported here, and what is not, has to be said before the code rather than after it.
//
//   PORTED, from the data, checkable against a file:
//     `configured_structure_feature/mineshaft.json`      probability 0.004, type "normal"
//     `configured_structure_feature/mineshaft_mesa.json` probability 0.004, type "mesa"
//     `structure_set/mineshafts.json`                    spacing 1, separation 0, salt 0
//     the two biome tags those name (D-183)              47 biomes and 3 badlands
//     `structcheck` §1 and §2 hold all of it against the source files, field by field.
//
//   REIMPLEMENTED, from the documented SHAPE of `MineShaftPieces`:
//     the four piece kinds — room, corridor, crossing, stairs
//     the piece choice: `nextInt(100)`, >= 80 crossing, >= 70 stairs, otherwise corridor
//     the two caps that terminate it: generation depth 8, and 80 blocks from the start
//     a corridor is 3x3 and a whole number of 5-block sections, 2 to 4 of them
//     rails in one corridor in three; a cave-spider corridor in one of the rest in 23
//     the wooden support arch — two fence posts and a plank lintel — and its cobwebs
//     `moveBelowSeaLevel(seaLevel, minY, random, 10)`, which is what puts a mineshaft at a
//     believable depth rather than at the surface
//
//   ⚠ NOT CLAIMED, for D-124's reason and in D-124's words: the random SEQUENCE. Nothing in the
//   jar states the order `MineShaftPieces` draws its numbers in, so a port claiming sequence
//   parity would be a claim no test in this project could check. The CONSTANTS above are
//   vanilla's, the SHAPE is vanilla's, the sequence is MC-Lite's own PRNG seeded per start.
//
// ── ⚠ THE ONE RULE THAT DECIDES EVERY LINE OF THE WRITE PASS ────────────────────────────────
//
// A mineshaft spans up to eleven chunks across, and `write` is entered ONCE PER TARGET CHUNK for
// every piece that touches it — the same shape D-141 had to learn the hard way for the dungeon.
// So a decision that is made with a SEQUENTIAL rng inside `write` answers differently in each
// chunk and tears the structure along the chunk border: half a support arch, a rail that stops
// at x=15. Every per-block decision below is therefore a PURE HASH OF THE WORLD POSITION and the
// piece's own seed — the same answer in all four passes, by construction. The only thing `write`
// is allowed to READ is the cell it is about to write and the cell directly under it, both of
// which are inside the target chunk whenever the write is.
//
// ── ⚠ WHAT IS MISSING, SAID PLAINLY, THE SAME WAY D-141 SAID IT ─────────────────────────────
//
// Vanilla puts a cave-spider SPAWNER in a spider corridor and MINECART CHESTS along the rails.
// The spawner is placed as a `spawner` BLOCK and its mob rides `spawnerLog`; a chest minecart is
// an ENTITY and rides `entityLog` with its loot table (#14643, `placeChests`).

(function (NS) {
  'use strict';

  var ST = NS.Structures;
  if (!ST) throw new Error('04s_struct_mineshaft.js loaded before 04r_structures.js');

  var A = ST.api;

  // ── the caps and constants, all of them vanilla's ─────────────────────────────────────────
  var MAX_DEPTH = 8;          // MineShaftPieces.generateAndAddPiece
  var MAX_SPAN = 80;          // blocks from the start, on each horizontal axis
  var SECTION = 5;            // a corridor is a whole number of 5-block sections
  var MAX_PIECES = 384;       // ⚠ NOT vanilla's — see the note at `expand`
  ST.MINESHAFT_MAX_PIECES = MAX_PIECES;

  // directions: 0 = north (-z), 1 = east (+x), 2 = south (+z), 3 = west (-x)
  var DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];

  /**
   * A 32-bit avalanche of (salt, x, y, z). The per-block decisions call this instead of drawing
   * from an rng, because a draw has an ORDER and an order is what a per-chunk write pass cannot
   * agree on. Same family as `mix32` in 04i_carvers.js, folded over four inputs.
   */
  function hash4(s, x, y, z) {
    var a = (s ^ (x * 0x9E3779B1) ^ (y * 0x85EBCA77) ^ (z * 0xC2B2AE3D)) | 0;
    a = (a ^ (a >>> 16)) | 0; a = Math.imul(a, 0x7FEB352D) | 0;
    a = (a ^ (a >>> 15)) | 0; a = Math.imul(a, 0x846CA68B) | 0;
    return (a ^ (a >>> 16)) >>> 0;
  }

  function boxesIntersect(a, b) {
    return a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0 && a.z0 <= b.z1 && a.z1 >= b.z0;
  }

  // ── ⚠ THE INTERSECTION TEST IS BUCKETED, AND THAT WAS 2.3 ms A MINESHAFT ───────────────────
  //
  // `createPiece` is called for every job the walk pulls off the queue and the piece is thrown
  // away if it overlaps anything already placed — which is how a mineshaft stops folding back
  // through itself. The obvious version tests the candidate against every placed piece, and with
  // a couple of hundred pieces and rather more rejected jobs that is a few hundred thousand box
  // comparisons per structure: **2.3 ms to expand one mineshaft**, all of it inside the one
  // budget PLAN §7 puts a rule on.
  //
  // A mineshaft sprawls over 180 blocks and every piece of it is at most 20 long, so almost
  // every one of those comparisons is between two pieces a hundred blocks apart. Bucketing the
  // placed pieces by 16-block cell turns the test into "the pieces in the two or three cells this
  // candidate touches". Same answer, and the whole point of the test — that it is EXACT — is
  // untouched: a piece is in every cell its box spans, so a real overlap can never be missed.
  function gridAdd(grid, p, idx) {
    for (var gz = p.z0 >> 4; gz <= (p.z1 >> 4); gz++) {
      for (var gx = p.x0 >> 4; gx <= (p.x1 >> 4); gx++) {
        var k = gx * 100003 + gz;
        var b = grid.get(k);
        if (b === undefined) { b = []; grid.set(k, b); }
        b.push(idx);
      }
    }
  }
  function hits(grid, list, box) {
    for (var gz = box.z0 >> 4; gz <= (box.z1 >> 4); gz++) {
      for (var gx = box.x0 >> 4; gx <= (box.x1 >> 4); gx++) {
        var b = grid.get(gx * 100003 + gz);
        if (b === undefined) continue;
        for (var i = 0; i < b.length; i++) if (boxesIntersect(list[b[i]], box)) return true;
      }
    }
    return false;
  }

  ST.register('mineshaft', function (cfg) {
    // ── the ported half ──────────────────────────────────────────────────────────────────────
    var probability = cfg.probability === undefined ? 0.004 : +cfg.probability;
    var mesa = String(cfg.type || 'normal') === 'mesa';
    if (!(probability > 0 && probability <= 1)) throw new Error('mineshaft: bad probability ' + cfg.probability);

    // Blocks are resolved once, here, not per write. `dark_oak` for the mesa variant is the one
    // thing `type` changes about the structure other than which biomes it is allowed in.
    var PLANK = 0, FENCE = 0, RAIL_X = 0, RAIL_Z = 0, WEB = 0, SPAWNER = 0;
    var resolved = false;
    function resolve() {
      if (resolved) return;
      PLANK = A.stateOf(mesa ? 'dark_oak_planks' : 'oak_planks');
      FENCE = A.stateOf(mesa ? 'dark_oak_fence' : 'oak_fence');
      WEB = A.stateOf('cobweb');
      SPAWNER = A.stateOf('spawner');
      var rail = A.stateOf('rail');
      RAIL_X = A.withProp(rail, 'shape', 'east_west');
      RAIL_Z = A.withProp(rail, 'shape', 'north_south');
      if (!PLANK || !FENCE || !WEB || !rail) {
        throw new Error('mineshaft: the registry is missing planks, fence, cobweb or rail');
      }
      resolved = true;
    }

    // ── the piece pass: MineshaftGenerator, ported draw for draw (#13900) ─────────────────────────
    //
    // `addPieces` (MineshaftFeature) -> MineshaftRoom at (chunk block x + 2, y 50, chunk block z + 2) ->
    // `fillOpenings` recursing DEPTH-FIRST, each piece added to the collector BEFORE its own openings
    // are filled. The Random is `setCarverSeed(worldSeed, cx, cz)` (a fresh one: the gate's draw is a
    // separate Random). Pieces are built in absolute x/z and y = 50 and shifted afterwards, exactly
    // like the collector's `shift`. Every box is the vanilla box; the engine's `write` shapes are
    // derived from it (corridor/stairs start at the end nearest the parent, a crossing's centre).
    // Dir: 0 N (-z), 1 E (+x), 2 S (+z), 3 W (-x).
    var CHILD_N = 0, CHILD_E = 1, CHILD_S = 2, CHILD_W = 3;
    function expand(start, r0) {
      resolve();
      var r = NS.NetherFortress.carverRandom(NS.Structures.G.seed64, start.cx, start.cz);
      var pieces = [], grid = new Map();
      function bool() { return r.next(1) !== 0; }
      function add(p) { gridAdd(grid, p, pieces.length); pieces.push(p); }
      function boxAt(dx0, dy0, dz0, dx1, dy1, dz1, x, y, z) {
        return { x0: dx0 + x, y0: dy0 + y, z0: dz0 + z, x1: dx1 + x, y1: dy1 + y, z1: dz1 + z };
      }
      function seedOf(b) { return hash4(0x4D53, b.x0, b.y0, b.z0) ^ hash4(0x5348, b.x1, b.y1, b.z1); }

      var root = { kind: 'room', dir: 0, chain: 0 };
      root.x0 = (start.cx << 4) + 2; root.y0 = 50; root.z0 = (start.cz << 4) + 2;
      root.x1 = root.x0 + 7 + r.nextInt(6); root.y1 = 54 + r.nextInt(6); root.z1 = root.z0 + 7 + r.nextInt(6);
      root.seed = seedOf(root);
      add(root);
      fillRoom(root);

      // pickPiece + pieceGenerator
      function gen(x, y, z, dir, depth) {
        if (depth > MAX_DEPTH) return null;
        if (Math.abs(x - root.x0) > MAX_SPAN || Math.abs(z - root.z0) > MAX_SPAN) return null;
        var n = r.nextInt(100), p = null, b, d = depth + 1;
        if (n >= 80) {
          var h = r.nextInt(4) === 0 ? 6 : 2;
          b = dir === 0 ? boxAt(-1, 0, -4, 3, h, 0, x, y, z) : dir === 2 ? boxAt(-1, 0, 0, 3, h, 4, x, y, z)
            : dir === 3 ? boxAt(-4, 0, -1, 0, h, 3, x, y, z) : boxAt(0, 0, -1, 4, h, 3, x, y, z);
          if (!hits(grid, pieces, b)) {
            b.kind = 'crossing'; b.dir = dir; b.chain = d; b.twoFloored = (h > 2);
            b.cx = (b.x0 + b.x1) >> 1; b.cz = (b.z0 + b.z1) >> 1; b.cy = b.y0; p = b;
          }
        } else if (n >= 70) {
          b = dir === 0 ? boxAt(0, -5, -8, 2, 2, 0, x, y, z) : dir === 2 ? boxAt(0, -5, 0, 2, 2, 8, x, y, z)
            : dir === 3 ? boxAt(-8, -5, 0, 0, 2, 2, x, y, z) : boxAt(0, -5, 0, 8, 2, 2, x, y, z);
          if (!hits(grid, pieces, b)) {
            b.kind = 'stairs'; b.dir = dir; b.chain = d; b.len = 8; b.drop = 5; b.ay = b.y0 + 5;
            p = b; setAxis(p);
          }
        } else {
          for (var s = r.nextInt(3) + 2; s > 0; s--) {
            var l = s * 5;
            b = dir === 0 ? boxAt(0, 0, -(l - 1), 2, 2, 0, x, y, z) : dir === 2 ? boxAt(0, 0, 0, 2, 2, l - 1, x, y, z)
              : dir === 3 ? boxAt(-(l - 1), 0, 0, 0, 2, 2, x, y, z) : boxAt(0, 0, 0, l - 1, 2, 2, x, y, z);
            if (!hits(grid, pieces, b)) {
              b.kind = 'corridor'; b.dir = dir; b.chain = d; b.len = l; b.sections = s; b.ay = b.y0;
              b.hasRails = r.nextInt(3) === 0;
              b.spider = !b.hasRails && r.nextInt(23) === 0;
              p = b; setAxis(p); break;
            }
          }
        }
        if (!p) return null;
        p.seed = seedOf(p);
        add(p);
        fill(p);
        return p;
      }
      /** the engine's writers run along a centre line from the end nearest the parent */
      function setAxis(p) {
        if (p.dir === 0) { p.ax = p.x0 + 1; p.az = p.z1; }
        else if (p.dir === 2) { p.ax = p.x0 + 1; p.az = p.z0; }
        else if (p.dir === 1) { p.ax = p.x0; p.az = p.z0 + 1; }
        else { p.ax = p.x1; p.az = p.z0 + 1; }
      }
      function fill(p) {
        if (p.kind === 'corridor') fillCorridor(p);
        else if (p.kind === 'crossing') fillCrossing(p);
        else if (p.kind === 'stairs') fillStairs(p);
      }
      function fillCorridor(p) {
        var c = p.chain, k = r.nextInt(4), dir = p.dir, y;
        if (dir === 0) {
          y = p.y0 - 1 + r.nextInt(3);
          if (k <= 1) gen(p.x0, y, p.z0 - 1, 0, c);
          else if (k === 2) gen(p.x0 - 1, y, p.z0, 3, c); else gen(p.x1 + 1, y, p.z0, 1, c);
        } else if (dir === 2) {
          y = p.y0 - 1 + r.nextInt(3);
          if (k <= 1) gen(p.x0, y, p.z1 + 1, 2, c);
          else if (k === 2) gen(p.x0 - 1, y, p.z1 - 3, 3, c); else gen(p.x1 + 1, y, p.z1 - 3, 1, c);
        } else if (dir === 3) {
          y = p.y0 - 1 + r.nextInt(3);
          if (k <= 1) gen(p.x0 - 1, y, p.z0, 3, c);
          else if (k === 2) gen(p.x0, y, p.z0 - 1, 0, c); else gen(p.x0, y, p.z1 + 1, 2, c);
        } else {
          y = p.y0 - 1 + r.nextInt(3);
          if (k <= 1) gen(p.x1 + 1, y, p.z0, 1, c);
          else if (k === 2) gen(p.x1 - 3, y, p.z0 - 1, 0, c); else gen(p.x1 - 3, y, p.z1 + 1, 2, c);
        }
        if (c < 8) {
          var v, q;
          if (dir !== 0 && dir !== 2) {
            for (q = p.x0 + 3; q + 3 <= p.x1; q += 5) {
              v = r.nextInt(5);
              if (v === 0) gen(q, p.y0, p.z0 - 1, 0, c + 1); else if (v === 1) gen(q, p.y0, p.z1 + 1, 2, c + 1);
            }
          } else {
            for (q = p.z0 + 3; q + 3 <= p.z1; q += 5) {
              v = r.nextInt(5);
              if (v === 0) gen(p.x0 - 1, p.y0, q, 3, c + 1); else if (v === 1) gen(p.x1 + 1, p.y0, q, 1, c + 1);
            }
          }
        }
      }
      function fillCrossing(p) {
        var c = p.chain, dir = p.dir, y = p.y0;
        if (dir === 0) { gen(p.x0 + 1, y, p.z0 - 1, 0, c); gen(p.x0 - 1, y, p.z0 + 1, 3, c); gen(p.x1 + 1, y, p.z0 + 1, 1, c); }
        else if (dir === 2) { gen(p.x0 + 1, y, p.z1 + 1, 2, c); gen(p.x0 - 1, y, p.z0 + 1, 3, c); gen(p.x1 + 1, y, p.z0 + 1, 1, c); }
        else if (dir === 3) { gen(p.x0 + 1, y, p.z0 - 1, 0, c); gen(p.x0 + 1, y, p.z1 + 1, 2, c); gen(p.x0 - 1, y, p.z0 + 1, 3, c); }
        else { gen(p.x0 + 1, y, p.z0 - 1, 0, c); gen(p.x0 + 1, y, p.z1 + 1, 2, c); gen(p.x1 + 1, y, p.z0 + 1, 1, c); }
        if (p.twoFloored) {
          if (bool()) gen(p.x0 + 1, y + 4, p.z0 - 1, 0, c);
          if (bool()) gen(p.x0 - 1, y + 4, p.z0 + 1, 3, c);
          if (bool()) gen(p.x1 + 1, y + 4, p.z0 + 1, 1, c);
          if (bool()) gen(p.x0 + 1, y + 4, p.z1 + 1, 2, c);
        }
      }
      function fillStairs(p) {
        var c = p.chain, dir = p.dir;
        if (dir === 0) gen(p.x0, p.y0, p.z0 - 1, 0, c);
        else if (dir === 2) gen(p.x0, p.y0, p.z1 + 1, 2, c);
        else if (dir === 3) gen(p.x0 - 1, p.y0, p.z0, 3, c);
        else gen(p.x1 + 1, p.y0, p.z0, 1, c);
      }
      function fillRoom(p) {
        var c = p.chain, cy = p.y1 - p.y0 + 1, cx = p.x1 - p.x0 + 1, cz = p.z1 - p.z0 + 1;
        var h = cy - 3 - 1; if (h <= 0) h = 1;
        var q = 0;
        while (q < cx) { q += r.nextInt(cx); if (q + 3 > cx) break; gen(p.x0 + q, p.y0 + r.nextInt(h) + 1, p.z0 - 1, 0, c); q += 4; }
        q = 0;
        while (q < cx) { q += r.nextInt(cx); if (q + 3 > cx) break; gen(p.x0 + q, p.y0 + r.nextInt(h) + 1, p.z1 + 1, 2, c); q += 4; }
        q = 0;
        while (q < cz) { q += r.nextInt(cz); if (q + 3 > cz) break; gen(p.x0 - 1, p.y0 + r.nextInt(h) + 1, p.z0 + q, 3, c); q += 4; }
        q = 0;
        while (q < cz) { q += r.nextInt(cz); if (q + 3 > cz) break; gen(p.x1 + 1, p.y0 + r.nextInt(h) + 1, p.z0 + q, 1, c); q += 4; }
      }
      layout(pieces, r);
      // ⚠ AFTER the layout, because the gate is about world y and `moveBelowSeaLevel` is what
      // decides it, and after the whole walk, because that is where vanilla's `postProcess` sits
      // (D-221). The list comes back the same length with the wet pieces flagged.
      return gateLiquid(pieces);
    }

    /**
     * MineshaftFeature.addPieces' tail. Normal: `shiftInto(seaLevel, minY, random, 10)` — the union box is
     * dropped so its TOP lands between "just clear of the floor" and `seaLevel - 10`. Mesa: moved to
     * `nextBetween(seaLevel, surface)` at the union box's centre (surface = the engine's column height).
     */
    function layout(pieces, r) {
      var minY = A.MINY, sea = ST.G.params.seaLevel | 0, i, p;
      var lo = 2147483647, hi = -2147483648, x0 = 2147483647, x1 = -2147483648, z0 = 2147483647, z1 = -2147483648;
      for (i = 0; i < pieces.length; i++) {
        p = pieces[i];
        if (p.y0 < lo) lo = p.y0; if (p.y1 > hi) hi = p.y1;
        if (p.x0 < x0) x0 = p.x0; if (p.x1 > x1) x1 = p.x1; if (p.z0 < z0) z0 = p.z0; if (p.z1 > z1) z1 = p.z1;
      }
      var dy;
      if (mesa) {
        var mx = x0 + ((x1 - x0 + 1) >> 1), mz = z0 + ((z1 - z0 + 1) >> 1), cyc = lo + ((hi - lo + 1) >> 1);
        var h = NS.Column.height(mx, mz) | 0;
        var j2 = h <= sea ? sea : sea + r.nextInt(h - sea + 1);       // nextBetween(sea, h): inclusive
        dy = j2 - cyc;
      } else {
        var ceiling = sea - 10;
        var j = (hi - lo + 1) + minY + 1;
        if (j < ceiling) j += r.nextInt(ceiling - j);
        dy = j - hi;
      }
      for (i = 0; i < pieces.length; i++) {
        p = pieces[i];
        p.y0 += dy; p.y1 += dy;
        if (p.ay !== undefined) p.ay += dy;
        if (p.cy !== undefined) p.cy += dy;
      }
    }


    // ── 2b. THE LIQUID GATE — VANILLA'S `edgesLiquid`, AS A PURE FUNCTION OF POSITION (D-221) ─
    //
    // Every one of `MineShaftPieces`' four `postProcess` bodies opens with
    // `if (this.edgesLiquid(level, box)) return;` and `StructurePiece.edgesLiquid` walks the SIX
    // FACES of the piece's box grown by one, returning true the moment it finds a liquid. A piece
    // that fails it is not flooded and not shrunk — it is NEVER BUILT, which is why a vanilla
    // mineshaft under an ocean is a set of stumps with holes where its corridors would have been.
    //
    // ⚠ THE DIRECT PORT IS FORBIDDEN AND THAT IS THE WHOLE DIFFICULTY. `edgesLiquid` READS BLOCKS,
    // over a box that spans up to eleven chunks. A read outside the target chunk returns -1 here,
    // so a ported test would answer differently in each of the nine chunks that write the piece and
    // the mineshaft would TEAR at the seam — D-185's invariant, and the exact mistake D-213 (every
    // tree in the world built by one chunk and thrown away by the other eight) and D-217 (a disk
    // that would have been sliced the same way) have already paid for once each.
    //
    // So the test is rebuilt out of the two things that ARE pure: `Column.height(x, z)`, the
    // natural ground, and `seaLevel`. In this world a cell (x, y, z) holds sea water exactly when
    // `Column.height(x, z) < y <= seaLevel`, so for a box the whole shell collapses to ONE SCALAR
    // COMPARISON: the shell reaches y = y1 + 1 at the top and y = y0 - 1 at the bottom, and it
    // meets water iff `y0 - 1 <= seaLevel` and the LOWEST ground under the grown footprint is
    // below `min(seaLevel, y1 + 1)`. Every column of the six faces is covered by that one min,
    // because water touching a side face at some y < y1 + 1 needs ground lower still. Same answer
    // from all nine targets, by construction, at any time, in any order.
    //
    // ⚠ WHAT THE APPROXIMATION IS, SAID PLAINLY. `Column.height` is the terrain BEFORE the
    // carvers, the aquifer and the features, so this gate sees THE SEA and nothing else. The
    // aquifer (D-67) is a fake — one 2D noise decides whether a region has a water table and where
    // it sits — and its water only exists in cells a CARVER hollowed, which is a 3D question no
    // pure column function answers. Gating on `Caves.aquiferLevel` alone would abandon every deep
    // corridor in an aquifer region whether or not a cave ever flooded it; that is a much bigger
    // deviation than the one it fixes, so it is NOT done, and the residue it leaves is whatever
    // `structaudit` §6 still charges to the mineshaft. Measured at the time of writing: the sea
    // term alone takes mineshaft + mineshaft_mesa from 105 air-against-water cells to 0 in the
    // default sample, so the aquifer term has nothing left to remove there.
    //
    // ⚠ AND THE GATE RUNS AFTER `layout`, NOT DURING `expand`, WHICH IS ALSO VANILLA'S ORDER.
    // `postProcess` is called on a piece list that has already been generated in full, so a
    // corridor that is dropped has ALREADY spawned its children — and those children live or die
    // on their own boxes. That is why a vanilla mineshaft near water comes out in disconnected
    // pieces, and this one does too. Gating during the walk would prune the subtree instead, which
    // is a different structure wearing vanilla's name (D-174's rule).
    var GATE_SCREEN_CAP = 24;    // stage 1 looks at no more than 24x24 columns of the WHOLE start
    var GATE_SCREEN_DROP = 8;    // and only believes "dry" when the ground it saw is this far clear

    /**
     * The lowest `Column.height` over a rectangle, sampled every `step` and ALWAYS including the
     * far edges whatever the step divides into. Returns as soon as the running minimum is at or
     * below `stop`, because every caller is asking whether the minimum crosses a line and not
     * what it is.
     */
    function minGround(x0, z0, x1, z1, step, stop, seen) {
      var CO = NS.Column, k, lo = 2147483647, x, z, h;
      for (z = z0; ; z += step) {
        if (z > z1) z = z1;
        for (x = x0; ; x += step) {
          if (x > x1) x = x1;
          if (seen === undefined) h = CO.height(x, z);
          else { k = x + ',' + z; h = seen[k]; if (h === undefined) h = seen[k] = CO.height(x, z); }
          if (h < lo) { lo = h; if (lo <= stop) return lo; }
          if (x === x1) break;
        }
        if (z === z1) break;
      }
      return lo;
    }

    /** `edgesLiquid(box)` for the sea, exactly, from position alone. */
    function boxEdgesLiquid(p, sea, seen) {
      if (p.y0 - 1 > sea) return false;                     // the whole shell is above the water
      var top = Math.min(sea, p.y1 + 1);                    // highest shell cell that could be wet
      return minGround(p.x0 - 1, p.z0 - 1, p.x1 + 1, p.z1 + 1, 1, top - 1, seen) < top;
    }

    /**
     * Mark every piece whose shell meets the sea, so the write pass builds nothing for it.
     *
     * ⚠ MARKED, NOT REMOVED, AND THAT IS VANILLA'S OWN MODEL RATHER THAN A CONCESSION. A piece
     * that fails `edgesLiquid` is still in the `StructureStart`'s piece list — vanilla's
     * `postProcess` simply returns before it writes anything — so its box still counts toward the
     * start's bounding box and the grammar's shape is untouched. Filtering the list instead is
     * what a first draft did, and it is observably wrong in this codebase: `structcheck` §5 holds
     * "every mineshaft has exactly one room", the ROOM is a piece like any other, and three of 178
     * mineshafts at seed 1337 have a room whose shell meets the sea. Removing the piece deletes a
     * room the grammar did generate; skipping the WRITE is what vanilla does.
     *
     * ⚠ TWO STAGES, AND THE FIRST ONE EXISTS BECAUSE THE SECOND COSTS 120 ms. `Column.height` is
     * the whole spline stack at about 10 us a column here, and the union of one mineshaft's grown
     * piece footprints is ~12,000 columns — measured, at seed 1337, over twelve starts: 8.6k to
     * 15.2k columns and 98 to 183 ms each. Paying that on every mineshaft in the world to catch
     * the one in twelve that is near water would have put roughly 10 ms a chunk on `gencheck`'s
     * cold window, against a whole-chunk budget of 16.9 ms.
     *
     * So stage 1 asks the cheap question over the WHOLE start at a capped lattice — the same
     * "cap the sample COUNT, not the spacing" `SU.survey` uses and for the same reason — and only
     * concludes "dry" when the lowest ground it saw is `GATE_SCREEN_DROP` clear of the highest
     * cell any shell could reach. Stage 2, the exact per-piece test at one-block resolution, then
     * runs on the starts that survive the screen, which is the handful near a coast.
     *
     * ⚠ THE SCREEN IS AN APPROXIMATION AND IT IS FENCED RATHER THAN TRUSTED: `structaudit` §6b
     * re-derives `edgesLiquid` in the tool, at one-block resolution, over every piece that
     * SHIPPED, and fails if any of them has sea water on its shell. A screen that ever let a wet
     * piece through is a failing check, not a silent deviation.
     */
    function gateLiquid(pieces) {
      if (!pieces.length) return pieces;
      var sea = ST.G.params.seaLevel | 0;
      var x0 = 2147483647, z0 = 2147483647, x1 = -2147483648, z1 = -2147483648;
      var loY = 2147483647, hiY = -2147483648, i, p;
      for (i = 0; i < pieces.length; i++) {
        p = pieces[i];
        if (p.x0 < x0) x0 = p.x0;
        if (p.x1 > x1) x1 = p.x1;
        if (p.z0 < z0) z0 = p.z0;
        if (p.z1 > z1) z1 = p.z1;
        if (p.y0 < loY) loY = p.y0;
        if (p.y1 > hiY) hiY = p.y1;
      }
      if (loY - 1 > sea) return pieces;                     // wholly above the sea: nothing to mark
      var top = Math.min(sea, hiY + 1);
      var span = Math.max(x1 - x0, z1 - z0) + 2;
      var step = Math.ceil(span / GATE_SCREEN_CAP);
      if (step < 1) step = 1;
      if (minGround(x0 - 1, z0 - 1, x1 + 1, z1 + 1, step, top + GATE_SCREEN_DROP - 1)
          >= top + GATE_SCREEN_DROP) return pieces;
      var seen = Object.create(null);                       // #14461: neighbouring shells share columns
      for (i = 0; i < pieces.length; i++) {
        if (boxEdgesLiquid(pieces[i], sea, seen)) pieces[i].edgesLiquid = true;
      }
      return pieces;
    }

    // ── 3. THE WRITE PASS ────────────────────────────────────────────────────────────────────

    /** Hollow a box out, and bridge its floor where it hangs over a cave. */
    function carve(SB, cx, cz, x0, y0, z0, x1, y1, z1, floorY) {
      var n = 0, x, y, z;
      for (y = y0; y <= y1; y++) {
        for (z = z0; z <= z1; z++) {
          for (x = x0; x <= x1; x++) {
            var cur = A.get(SB, cx, cz, x, y, z);
            if (cur < 0) continue;
            // ⚠ NEVER DRAIN AN OCEAN (D-212), the third copy of the rule the beard's fill branch
            // states. Hollowing water out leaves a corridor of air whose every wall is air against
            // sea; `structaudit` §6 charged 125 such cells to the mineshaft.
            // ⚠ AND IT IS THE SECOND LINE OF DEFENCE, NOT THE RULE. Vanilla's rule is
            // `if (this.edgesLiquid(box)) return;` — the whole corridor is ABANDONED, not flooded
            // — and `gateLiquid` above is now the pure-position form of it (D-221), so a piece
            // whose shell meets the sea never reaches this loop at all. What is left here catches
            // the water this gate cannot see from a column function: the aquifer's (D-67), which
            // only exists in cells a carver hollowed. Hollowing that out would leave a corridor of
            // air whose every wall is air against water; `structaudit` §6 charged 125 such cells
            // to the mineshaft before D-212 put this line in.
            if (cur !== 0 && NS.States.waterIn[cur]) continue;
            n += A.set(SB, cx, cz, x, y, z, 0);
          }
        }
      }
      if (floorY !== undefined) {
        for (z = z0; z <= z1; z++) {
          for (x = x0; x <= x1; x++) {
            var below = A.get(SB, cx, cz, x, floorY - 1, z);
            // ⚠ the ONLY read that decides anything, and it is legal because (x, floorY-1, z) is
            // in the target chunk whenever (x, floorY, z) is — same column. A plank floor over a
            // hole is vanilla's, and it is also what keeps `floatcheck` honest: a rail with
            // nothing under it is exactly the thing that check exists to find.
            if (below === 0) n += A.set(SB, cx, cz, x, floorY - 1, z, PLANK);
          }
        }
      }
      return n;
    }

    /**
     * #14643: MineshaftCorridor's chests. Each 5-block section offers one at local (2, 0, z-1) and one at
     * (0, 0, z+1), z = 2 + 5k, `nextInt(100) == 0` each (a position hash here, see the header). `addChest`
     * wants air in the cell and a block under it, then lays a rail and spawns a chest minecart on it.
     * Candidates are collected BEFORE the carve, because vanilla bridges the floor after the chests.
     */
    function chestSpots(SB, cx, cz, p) {
      var out = [], dx = DX[p.dir], dz = DZ[p.dir];
      for (var z = 2; z < p.len; z += SECTION) {
        for (var side = 0; side < 2; side++) {
          var lx = side === 0 ? 2 : 0, i = side === 0 ? z - 1 : z + 1;
          var wx = dx !== 0 ? p.ax + dx * i : p.x0 + lx, wz = dx !== 0 ? p.z0 + lx : p.az + dz * i;
          var h = hash4(p.seed ^ 0x3C4E, wx, p.y0, wz);
          if (h % 100 !== 0) continue;
          if ((wx >> 4) !== cx || (wz >> 4) !== cz || !(A.get(SB, cx, cz, wx, p.y0 - 1, wz) > 0)) continue;
          out.push([wx, wz]);
        }
      }
      return out;
    }

    function placeChests(SB, cx, cz, p, spots) {
      var n = 0, log = NS.Gen && NS.Gen.entityLog;
      for (var i = 0; i < spots.length; i++) {
        var wx = spots[i][0], wz = spots[i][1];
        if (A.get(SB, cx, cz, wx, p.y0, wz) !== 0) continue;
        var h = hash4(p.seed ^ 0x6A09, wx, p.y0, wz);
        n += A.set(SB, cx, cz, wx, p.y0, wz, (h & 1) ? RAIL_Z : RAIL_X);
        if (log) log.push(['chest_minecart', wx + 0.5, p.y0 + 0.5, wz + 0.5, 0, null,
          { LootTable: 'minecraft:chests/abandoned_mineshaft', LootTableSeed: h | 1 }]);
      }
      return n;
    }

    function writeCorridor(SB, cx, cz, p) {
      var spots = chestSpots(SB, cx, cz, p);
      var n = carve(SB, cx, cz, p.x0, p.y0, p.z0, p.x1, p.y1, p.z1, p.y0);
      var dir = p.dir, dx = DX[dir], dz = DZ[dir];
      var px = Math.abs(dz), pz = Math.abs(dx);              // the perpendicular unit
      var railState = dx !== 0 ? RAIL_X : RAIL_Z;
      var i, s;
      for (i = 0; i < p.len; i++) {
        var mx = p.ax + dx * i, mz = p.az + dz * i;
        // the support arch, every fifth block, three in four of them
        if (i % SECTION === 2 && (hash4(p.seed ^ 0x41C6, mx, p.y0, mz) & 3) !== 0) {
          for (var k = 0; k <= 1; k++) {
            n += A.set(SB, cx, cz, mx - px, p.y0 + k, mz - pz, FENCE);
            n += A.set(SB, cx, cz, mx + px, p.y0 + k, mz + pz, FENCE);
          }
          for (var q = -1; q <= 1; q++) {
            n += A.set(SB, cx, cz, mx + px * q, p.y0 + 2, mz + pz * q, PLANK);
          }
          // cobwebs in the corners of the arch, one in eight
          for (s = -1; s <= 1; s += 2) {
            if ((hash4(p.seed ^ 0x7B15, mx + px * s, p.y0 + 1, mz + pz * s) & 7) === 0) {
              n += A.set(SB, cx, cz, mx + px * s, p.y0 + 1, mz + pz * s, WEB);
            }
          }
        }
        // the rails, down the middle
        // #1911: `!isAir() && isOpaqueFullCube` — water/slabs/glass under a rail is NOT support, and the rail
        // would pop into an item the first time a fluid tick touched it.
        if (p.hasRails && NS.States.opaque[A.get(SB, cx, cz, mx, p.y0 - 1, mz)]) {
          n += A.set(SB, cx, cz, mx, p.y0, mz, railState);
        }
        // a cave-spider corridor is webbed along its whole length
        if (p.spider && (hash4(p.seed ^ 0x2E9D, mx, p.y0 + 1, mz) % 5) === 0) {
          n += A.set(SB, cx, cz, mx, p.y0 + 1, mz, WEB);
        }
      }
      n += placeChests(SB, cx, cz, p, spots);
      // and its cage, once, in the middle — a bare `spawner` block, per D-141
      if (p.spider && SPAWNER) {
        var hx = p.ax + dx * ((p.len / 2) | 0), hz = p.az + dz * ((p.len / 2) | 0);
        if (A.get(SB, cx, cz, hx, p.y0, hz) >= 0) {
          n += A.set(SB, cx, cz, hx, p.y0, hz, SPAWNER);
          // loop/spawner-s114 -- the corridor's own cage gets the mob its webbing and
          // name already promise: `cave_spider` (`MineshaftGenerator`'s own spider-
          // corridor spawner, vanilla; `07zs_spawner.js`'s own `Spawner.assign`).
          // No-ops (NS.Spawner absent) in the real WORKER bundle -- same named gap.
          if (NS.Spawner && NS.Spawner.assign) NS.Spawner.assign(hx, p.y0, hz, 'cave_spider');
          else if (NS.Gen && NS.Gen.spawnerLog) NS.Gen.spawnerLog.push([hx, p.y0, hz, 'cave_spider']);
        }
      }
      return n;
    }

    function writeStairs(SB, cx, cz, p) {
      var dir = p.dir, dx = DX[dir], dz = DZ[dir];
      var px = Math.abs(dz), pz = Math.abs(dx);
      var n = 0;
      for (var i = 0; i < p.len; i++) {
        var fy = p.ay - Math.ceil(i * p.drop / (p.len - 1));
        var mx = p.ax + dx * i, mz = p.az + dz * i;
        for (var q = -1; q <= 1; q++) {
          var wx = mx + px * q, wz = mz + pz * q;
          for (var y = fy; y <= fy + 2; y++) {
            if (A.get(SB, cx, cz, wx, y, wz) < 0) continue;
            var cw = A.get(SB, cx, cz, wx, y, wz);
            if (cw !== 0 && cw > 0 && NS.States.waterIn[cw]) continue;   // D-212, as above
            n += A.set(SB, cx, cz, wx, y, wz, 0);
          }
          if (A.get(SB, cx, cz, wx, fy - 1, wz) === 0) n += A.set(SB, cx, cz, wx, fy - 1, wz, PLANK);
        }
      }
      return n;
    }

    function writeRoom(SB, cx, cz, p) {
      // the floor stays where the terrain put it; the room is the hollow above it, carved to the
      // full width of the box so that the corridors leaving its walls actually open into it
      return carve(SB, cx, cz, p.x0, p.y0 + 1, p.z0, p.x1, p.y1, p.z1, p.y0 + 1);
    }

    function writeCrossing(SB, cx, cz, p) {
      var n = carve(SB, cx, cz, p.x0, p.y0, p.z0, p.x1, p.y1, p.z1, p.y0);
      // the two-floored junction gets its plank ceiling back between the storeys, so it reads as
      // two rooms with a hole rather than as one seven-block shaft
      if (p.twoFloored) {
        for (var z = p.z0; z <= p.z1; z++) {
          for (var x = p.x0; x <= p.x1; x++) {
            if (x === p.cx && z === p.cz) continue;          // the hole between them
            n += A.set(SB, cx, cz, x, p.y0 + 3, z, PLANK);
          }
        }
      }
      return n;
    }

    return {
      // ⚠ REACH IS DERIVED FROM THE CAPS, NOT GUESSED, and an under-estimate is the one bug in
      // this file that would break PLAN §7's invariant rather than merely look wrong: a piece
      // outside `reach` is written by the chunks that scan far enough and not by the ones that
      // do not, so the mineshaft would change depending on which way the player walked in.
      // A job is refused past MAX_SPAN (80) from the start, the longest piece a surviving job
      // can make is a 4-section corridor (20) and the widest is a crossing (2 either side), so
      // the furthest block is 80 + 20 + 2 = 102 from the start — seven chunks. Eight is the
      // margin, and `structcheck` §5 asserts no piece in 100,000 chunks ever needs more.
      reach: 8,
      name: mesa ? 'mineshaft_mesa' : 'mineshaft',
      probability: probability,
      mesa: mesa,
      /** The structure's own gate: `probability` out of `configured_structure_feature`. */
      gate: function (r, cx, cz) {   // #13603: MineshaftFeature.canGenerate - setCarverSeed(worldSeed, cx, cz), nextDouble() < probability
        return NS.NetherFortress.carverRandom(NS.Structures.G.seed64, cx, cz).nextDouble() < probability;
      },
      // ⚠ THE BIOME IS ASKED AT y=50, AND THE ANSWER KEY IS WHAT SAYS SO (D-242).
      //
      // 04r's `buildStart` asks the biome at the structure's OWN y when a grammar declares no
      // probe, and for a mineshaft that y is the middle of a shaft `moveBelowSeaLevel` has
      // already dropped — around y=0 to 30, which in 1.18 is exactly where the CAVE biomes
      // live. A mineshaft under a badlands then asks a `lush_caves` cell whether
      // `mineshaft_mesa` may start there, and the answer is no. MEASURED against the real game:
      // MC-Lite refused 3 of the 106 mineshaft starts vanilla actually placed in the two golden
      // worlds, 2 of the 11 `mineshaft_mesa` among them.
      //
      // ⚠ THE PROBE Y WAS NOT GUESSED AND NOT READ OFF MC-LITE (D-152/D-178/D-194/D-215). It was
      // determined FROM THE ANSWER KEY: for each of vanilla's own 106 mineshaft starts, ask
      // VANILLA'S OWN saved biome array which candidate y accepts the member vanilla chose.
      // Every y from -40 to 70, the sea floor and the world surface each reject at least one;
      // the quart cell holding y=48..51 accepts all 106. That cell is `QuartPos.fromBlock(50)`,
      // which is what `MineshaftFeature.checkLocation` asks for. `structcheck` §12 re-derives it
      // from the same answer key, so this constant cannot drift into a number nobody can check.
      preProbeY: function () { return 50; },
      expand: expand,
      write: function (SB, cx, cz, p) {
        // ⚠ `edgesLiquid` (D-221): the piece exists, and vanilla's `postProcess` would have
        // returned here without writing a block. Same answer in all nine target chunks, because
        // the flag was decided once, from position alone, at layout time.
        if (p.edgesLiquid) return 0;
        switch (p.kind) {
          case 'room': return writeRoom(SB, cx, cz, p);
          case 'corridor': return writeCorridor(SB, cx, cz, p);
          case 'crossing': return writeCrossing(SB, cx, cz, p);
          case 'stairs': return writeStairs(SB, cx, cz, p);
          default: throw new Error('mineshaft: unknown piece ' + p.kind);
        }
      }
    };
  });
})(MCL);
