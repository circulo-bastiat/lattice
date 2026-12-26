// 04x2_stronghold_pieces.js — StrongholdFeature.addPieces + StrongholdGenerator's PIECE PLACEMENT, ported draw for draw (#13900).
// Runs on: main thread AND workers. No DOM.
//
// Source: .decomp/net/minecraft/structure/StrongholdGenerator.java (pickPiece, pieceGenerator, every piece's `create`
// box / constructor draws / `fillOpenings`) and .decomp/.../StrongholdFeature.java (the retry loop, the random-queue
// expansion, shiftInto). Only the LAYOUT is here (ids, boxes, order, chain length, facing); the blocks are the
// engine's own grammar in 04x_struct_stronghold.js (a later part maps these boxes onto it).
//
// The Random is `setCarverSeed(worldSeed + attempt, cx, cz)` on a LegacyRandom (the same recipe as ST.carverRandom,
// but with the attempt added to the 64-bit seed first). Dir: 0 N (-z), 1 E (+x), 2 S (+z), 3 W (-x).
(function (NS) {
  'use strict';
  var KINDS = {
    corridor: { id: 'shs', ox: -1, oy: -1, w: 5, h: 5, d: 7 },
    prison:   { id: 'shph', ox: -1, oy: -1, w: 9, h: 5, d: 11 },
    left:     { id: 'shlt', ox: -1, oy: -1, w: 5, h: 5, d: 5 },
    right:    { id: 'shrt', ox: -1, oy: -1, w: 5, h: 5, d: 5 },
    square:   { id: 'shrc', ox: -4, oy: -1, w: 11, h: 7, d: 11 },
    stairs:   { id: 'shssd', ox: -1, oy: -7, w: 5, h: 11, d: 8 },
    spiral:   { id: 'shsd', ox: -1, oy: -7, w: 5, h: 11, d: 5 },
    five:     { id: 'sh5c', ox: -4, oy: -3, w: 10, h: 9, d: 11 },
    chest:    { id: 'shcc', ox: -1, oy: -1, w: 5, h: 5, d: 7 },
    library:  { id: 'shli', ox: -4, oy: -1, w: 14, h: 11, d: 15 },
    portal:   { id: 'shpr', ox: -4, oy: -1, w: 11, h: 8, d: 16 }
  };
  // ALL_PIECES: [kind, weight, limit]
  var ALL = [['corridor', 40, 0], ['prison', 5, 5], ['left', 20, 0], ['right', 20, 0], ['square', 10, 6], ['stairs', 5, 5],
    ['spiral', 5, 5], ['five', 5, 4], ['chest', 5, 4], ['library', 10, 2], ['portal', 20, 1]];

  /** BlockBox.rotated */
  function rotated(x, y, z, ox, oy, oz, w, h, d, dir) {
    if (dir === 0) return { x0: x + ox, y0: y + oy, z0: z - d + 1 + oz, x1: x + w - 1 + ox, y1: y + h - 1 + oy, z1: z + oz };
    if (dir === 3) return { x0: x - d + 1 + oz, y0: y + oy, z0: z + ox, x1: x + oz, y1: y + h - 1 + oy, z1: z + w - 1 + ox };
    if (dir === 1) return { x0: x + oz, y0: y + oy, z0: z + ox, x1: x + d - 1 + oz, y1: y + h - 1 + oy, z1: z + w - 1 + ox };
    return { x0: x + ox, y0: y + oy, z0: z + oz, x1: x + w - 1 + ox, y1: y + h - 1 + oy, z1: z + d - 1 + oz };
  }
  function hit(a, b) { return a.x1 >= b.x0 && a.x0 <= b.x1 && a.z1 >= b.z0 && a.z0 <= b.z1 && a.y1 >= b.y0 && a.y0 <= b.y1; }

  /**
   * @param seed64 BigInt world seed; cx,cz the start chunk; seaLevel, minY the generator settings.
   * @return {pieces:[{id,kind,x0..z1,dir,chain}], tries} — pieces[0] is the start (`shstart`).
   */
  function generate(seed64, cx, cz, seaLevel, minY) {
    var LR = NS.Noise.LegacyRandom;
    for (var attempt = 0; ; attempt++) {
      var s = BigInt.asIntN(64, BigInt(seed64) + BigInt(attempt));
      var r0 = new LR(s), a = r0.nextLong(), b = r0.nextLong();
      var r = new LR(BigInt.asIntN(64, BigInt(cx) * a ^ BigInt(cz) * b ^ s));
      var res = one(r, cx, cz, seaLevel, minY);
      if (res) { res.tries = attempt + 1; return res; }
      if (attempt > 200) return null;
    }
  }

  function one(r, cx, cz, seaLevel, minY) {
    var pieces = [], queue = [], state = { last: null, active: null, portal: null };
    var possible = ALL.map(function (e) { return { kind: e[0], weight: e[1], limit: e[2], count: 0 }; });
    function can(p) { return p.limit === 0 || p.count < p.limit; }
    function canAt(p, depth) {
      if (!can(p)) return false;
      if (p.kind === 'library') return depth > 4;
      if (p.kind === 'portal') return depth > 5;
      return true;
    }
    function bool() { return r.next(1) !== 0; }
    function entry() { r.nextInt(5); }
    function intersecting(bx) { for (var i = 0; i < pieces.length; i++) if (hit(pieces[i], bx)) return pieces[i]; return null; }

    // Start: Start(random, x, z) draws the facing first; box = createBox(x, 64, z, dir, 5, 11, 5)
    var sdir = r.nextInt(4);
    var sx = (cx << 4) + 2, sz = (cz << 4) + 2;
    var start = { id: 'shstart', kind: 'start', x0: sx, y0: 64, z0: sz, x1: sx + 4, y1: 74, z1: sz + 4, dir: sdir, chain: 0, start: true };
    pieces.push(start);

    function create(kind, x, y, z, dir, depth) {
      var k = KINDS[kind], bx = rotated(x, y, z, k.ox, k.oy, 0, k.w, k.h, k.d, dir);
      if (kind === 'library') {
        if (!(bx.y0 > 10) || intersecting(bx)) {
          bx = rotated(x, y, z, k.ox, k.oy, 0, k.w, 6, k.d, dir);
          if (!(bx.y0 > 10) || intersecting(bx)) return null;
        }
      } else if (!(bx.y0 > 10) || intersecting(bx)) return null;
      var p = bx; p.id = k.id; p.kind = kind; p.dir = dir; p.chain = depth;
      if (kind === 'portal') return p;
      entry();
      if (kind === 'corridor') { p.left = r.nextInt(2) === 0; p.right = r.nextInt(2) === 0; }
      else if (kind === 'five') { p.ll = bool(); p.ul = bool(); p.lr = bool(); p.ur = r.nextInt(3) > 0; }
      else if (kind === 'square') p.room = r.nextInt(5);
      return p;
    }
    function smallCorridor(x, y, z, dir, depth) {
      var bx = rotated(x, y, z, -1, -1, 0, 5, 5, 4, dir), o = intersecting(bx);
      if (!o) return null;
      if (o.y0 === bx.y0) {
        for (var n = 2; n >= 1; n--) {
          var t = rotated(x, y, z, -1, -1, 0, 5, 5, n, dir);
          if (!hit(o, t)) { bx = rotated(x, y, z, -1, -1, 0, 5, 5, n + 1, dir); if (!(bx.y0 > 1)) return null; bx.id = 'shfc'; bx.kind = 'small'; bx.dir = dir; bx.chain = depth; return bx; }
        }
      }
      return null;
    }
    function pick(x, y, z, dir, depth) {
      var any = false, total = 0, i;
      for (i = 0; i < possible.length; i++) { if (possible[i].limit > 0 && possible[i].count < possible[i].limit) any = true; total += possible[i].weight; }
      if (!any) return null;
      if (state.active) {
        var ap = create(state.active, x, y, z, dir, depth);
        state.active = null;
        if (ap) return ap;
      }
      var tries = 0;
      while (tries < 5) {
        tries++;
        var n = r.nextInt(total);
        for (i = 0; i < possible.length; i++) {
          var pd = possible[i];
          n -= pd.weight;
          if (n < 0) {
            if (!canAt(pd, depth) || pd === state.last) break;
            var np = create(pd.kind, x, y, z, dir, depth);
            if (np) {
              pd.count++; state.last = pd;
              if (!can(pd)) possible.splice(i, 1);
              return np;
            }
          }
        }
      }
      var sc = smallCorridor(x, y, z, dir, depth);
      return sc;
    }
    function gen(x, y, z, dir, depth) {
      if (depth > 50) return null;
      if (Math.abs(x - start.x0) <= 112 && Math.abs(z - start.z0) <= 112) {
        var p = pick(x, y, z, dir, depth + 1);
        if (p) { pieces.push(p); queue.push(p); }
        return p;
      }
      return null;
    }
    function fwd(p, h, v) {
      var d = p.dir;
      if (d === 0) gen(p.x0 + h, p.y0 + v, p.z0 - 1, d, p.chain);
      else if (d === 2) gen(p.x0 + h, p.y0 + v, p.z1 + 1, d, p.chain);
      else if (d === 3) gen(p.x0 - 1, p.y0 + v, p.z0 + h, d, p.chain);
      else gen(p.x1 + 1, p.y0 + v, p.z0 + h, d, p.chain);
    }
    function nw(p, v, h) {
      var d = p.dir;
      if (d === 0 || d === 2) gen(p.x0 - 1, p.y0 + v, p.z0 + h, 3, p.chain);
      else gen(p.x0 + h, p.y0 + v, p.z0 - 1, 0, p.chain);
    }
    function se(p, v, h) {
      var d = p.dir;
      if (d === 0 || d === 2) gen(p.x1 + 1, p.y0 + v, p.z0 + h, 1, p.chain);
      else gen(p.x0 + h, p.y0 + v, p.z1 + 1, 2, p.chain);
    }
    function open(p) {
      switch (p.kind) {
        case 'start': state.active = 'five'; fwd(p, 1, 1); break;
        case 'spiral': case 'stairs': case 'chest': case 'prison': fwd(p, 1, 1); break;
        case 'corridor': fwd(p, 1, 1); if (p.left) nw(p, 1, 2); if (p.right) se(p, 1, 2); break;
        case 'five':
          var v3 = 3, v5 = 5;
          if (p.dir === 3 || p.dir === 0) { v3 = 8 - v3; v5 = 8 - v5; }
          fwd(p, 5, 1);
          if (p.ll) nw(p, v3, 1);
          if (p.ul) nw(p, v5, 7);
          if (p.lr) se(p, v3, 1);
          if (p.ur) se(p, v5, 7);
          break;
        case 'left': if (p.dir !== 0 && p.dir !== 1) se(p, 1, 1); else nw(p, 1, 1); break;
        case 'right': if (p.dir !== 0 && p.dir !== 1) nw(p, 1, 1); else se(p, 1, 1); break;
        case 'square': fwd(p, 4, 1); nw(p, 1, 4); se(p, 1, 4); break;
        case 'portal': state.portal = p; break;
        default: break;   // library, small corridor: no openings
      }
    }
    // library has `fillOpenings` too (forward 4,1 etc. is in its class); read below
    open(start);
    while (queue.length) {
      var q = queue.splice(r.nextInt(queue.length), 1)[0];
      open(q);
    }
    // shiftInto(seaLevel, minY, random, 10)
    var lo = 1e9, hi = -1e9, i;
    for (i = 0; i < pieces.length; i++) { if (pieces[i].y0 < lo) lo = pieces[i].y0; if (pieces[i].y1 > hi) hi = pieces[i].y1; }
    var ceiling = seaLevel - 10, j = (hi - lo + 1) + minY + 1;
    if (j < ceiling) j += r.nextInt(ceiling - j);
    var dy = j - hi;
    for (i = 0; i < pieces.length; i++) { pieces[i].y0 += dy; pieces[i].y1 += dy; }
    if (!state.portal) return null;
    return { pieces: pieces, portal: state.portal };
  }
  NS.StrongholdPieces = { generate: generate, KINDS: KINDS };
})(MCL);
