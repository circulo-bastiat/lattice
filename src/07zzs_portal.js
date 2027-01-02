// 07zzs_portal.js -- #6702 (G17-L112a): NETHER PORTAL TRAVEL. Entity.tickNetherPortal / tickNetherPortalCooldown /
// setInNetherPortal (Entity.java 1865-1905, 483-490), NetherPortalBlock.onEntityCollision (line 74),
// PortalForcer.getPortalRect / createPortal / isValidPortalPos and BlockLocating.getLargestRectangle /
// findLargestRectangle (.decomp/net/minecraft/world/). Runs on: MAIN THREAD ONLY. No DOM.
//
// World access goes through an adapter `W` so the logic runs without chunk storage (portalcheck):
//   W.isAir(x,y,z)  W.solid(x,y,z)  W.set(x,y,z,kind,axis)  kind = 'obsidian'|'air'|'portal'
//   W.topY(x,z) (WORLDSURFACE_WG top)  W.bottomY  W.topLimit (min(topY, bottomY+logicalHeight))
//   W.inBorder(x,z)  W.portals() -> [{x,y,z}] of POI nether_portal blocks  W.axisAt(x,y,z) -> 'x'|'z'|null
//   W.samePortal(a,b) -> both cells hold the same portal state
// OWED: moveToWorld itself (teleport target scaling, placing the entity), the POI storage and chunk tickets.
(function (NS) {
  'use strict';
  var P = NS.Portal = {};

  // ---- entity side ----
  /** NetherPortalBlock.onEntityCollision (canUsePortals is the caller's gate). */
  P.onEntityCollision = function (e, x, y, z) {
    if (!e.vehicle && !(e.passengers && e.passengers.length)) P.setInNetherPortal(e, x, y, z);
  };
  /** Entity.setInNetherPortal: while on cooldown the cooldown is just reset; else flag and remember the cell. */
  P.setInNetherPortal = function (e, x, y, z) {
    if (e.netherPortalCooldown > 0) { e.netherPortalCooldown = P.defaultCooldown(e); return; }
    var l = e.lastNetherPortalPosition;
    if (!l || l.x !== x || l.y !== y || l.z !== z) e.lastNetherPortalPosition = { x: x, y: y, z: z };
    e.inNetherPortal = true;
  };
  /** getDefaultNetherPortalCooldown 300; getMaxNetherPortalTime 0 (player: creative 1, else 80 by gamerule). */
  P.defaultCooldown = function () { return 300; };
  P.maxTime = function (e) {
    if (e.type !== 'player') return 0;
    return (NS.Gamemode && NS.Gamemode.isCreative && NS.Gamemode.isCreative(e)) ? 1 : (e.portalDelay != null ? e.portalDelay : 80);
  };
  /** `PositionedSoundInstance.ambient(sound, r*0.4+0.8, 0.25F)`: non-positional, AMBIENT. */
  var portalSound = P.sound = function (ev) { if (NS.Sound && NS.Sound.play) NS.Sound.play(ev, { source: 'ambient', volume: 0.25, pitch: Math.random() * 0.4 + 0.8 }); };
  /** Entity.tickNetherPortal. ctx = { netherAllowed, hasTarget, moveToWorld(e) }. */
  P.tick = function (e, ctx) {
    var max = P.maxTime(e);
    if (e.netherPortalTime == null) e.netherPortalTime = 0;
    if (e.inNetherPortal) {
      if (ctx.hasTarget && ctx.netherAllowed && !e.vehicle && e.netherPortalTime++ >= max) {
        e.netherPortalTime = max;
        e.netherPortalCooldown = P.defaultCooldown(e);
        ctx.moveToWorld(e);
      }
      e.inNetherPortal = false;
      e.inPortal = true;   // the client's nausea wobble reads this (the flag above is consumed each tick)
    } else {
      e.inPortal = false;
      if (e.netherPortalTime > 0) e.netherPortalTime -= 4;
      if (e.netherPortalTime < 0) e.netherPortalTime = 0;
    }
    if (e.netherPortalCooldown > 0) e.netherPortalCooldown--;
  };

  /** ServerPlayerEntity.moveToWorld: swap the live dimension, scale x/z by the coordinate-scale ratio, record
   *  enteredNetherPos on overworld->nether, fire (nether->overworld) nether_travel.
   *  place(p, to) may reposition via the PortalForcer; default keeps the scaled position. */
  P.moveToWorld = function (p, to, place) {
    var Wd = NS.World, from = Wd.dimension;
    to = NS.Dim.norm(to);
    if (to === from) return false;
    if (from === 'overworld' && to === 'the_nether') p.enteredNetherPos = [p.x, p.y, p.z];
    var f = NS.Dim.scaleFactor(from, to);
    p.x *= f; p.z *= f;
    Wd.setDimension(to);
    p.dimension = to;
    if (place) place(p, to);
    if (p.type === 'player') portalSound('block.portal.travel');   // world event 1032 (ServerPlayerEntity.moveToWorld)
    var A = NS.Adv;
    if (A && A.trigger) {
      if (from === 'the_nether' && to === 'overworld' && p.enteredNetherPos) A.trigger(p, 'minecraft:nether_travel', { player: p, entered: p.enteredNetherPos });
    }
    return true;
  };

  // ---- End transit (ServerWorld.END_SPAWN_POS / createEndSpawnPlatform, Entity.getTeleportTarget end branch) ----
  P.END_SPAWN_POS = { x: 100, y: 50, z: 0 };
  /** ServerWorld.createEndSpawnPlatform: air over a 5x5 x 3 volume, obsidian 5x5 floor at END_SPAWN_POS.y - 2. */
  P.createEndSpawnPlatform = function (W) {
    var c = P.END_SPAWN_POS, y0 = c.y - 2, x, z, y;
    for (x = c.x - 2; x <= c.x + 2; x++) for (z = c.z - 2; z <= c.z + 2; z++) for (y = y0 + 1; y <= y0 + 3; y++) W.set(x, y, z, 'air');
    for (x = c.x - 2; x <= c.x + 2; x++) for (z = c.z - 2; z <= c.z + 2; z++) W.set(x, y0, z, 'obsidian');
  };
  /** Entity.getTeleportTarget for End transit: into the End -> END_SPAWN_POS centre; End -> overworld -> the
   *  overworld spawn column's top (W.topSpawn(x,z) = MOTION_BLOCKING top at the spawn). Returns null otherwise. */
  P.endTeleportTarget = function (from, to, spawn, topAt) {
    if (to === 'the_end') return { x: P.END_SPAWN_POS.x + 0.5, y: P.END_SPAWN_POS.y, z: P.END_SPAWN_POS.z + 0.5 };
    if (from === 'the_end' && to === 'overworld') return { x: spawn.x + 0.5, y: topAt(spawn.x, spawn.z), z: spawn.z + 0.5 };
    return null;
  };

  /** EndPortalBlock.onEntityCollision: a free (unmounted, no passengers) entity inside the portal shape moves to
   *  the End, or from the End back to the overworld. ctx = { dimension, inShape, moveToWorld(e, to) }. */
  P.onEndPortalCollision = function (e, ctx) {
    if (e.vehicle || (e.passengers && e.passengers.length) || !ctx.inShape) return false;
    ctx.moveToWorld(e, ctx.dimension === 'the_end' ? 'overworld' : 'the_end');
    return true;
  };

  // ---- End transit, LIVE (#10976): EndPortalBlock.onEntityCollision -> ServerPlayerEntity.moveToWorld ----
  /** W adapter over the live world for createEndSpawnPlatform; reports whether every write landed. */
  P.liveEndWorld = function () {
    var Wd = NS.World, S = NS.States, ok = true;
    return {
      set: function (x, y, z, k) {
        var id = k === 'obsidian' ? S.stateOf('obsidian') : 0;
        if (Wd.getBlock(x, y, z) === id) { if (!Wd.get(x >> 4, z >> 4)) ok = false; return; }
        if (!Wd.setBlock(x, y, z, id, true)) ok = false;
      },
      allLanded: function () { return ok; }
    };
  };
  /** EndPortalBlock shape is 16x12x16 (top at 0.75): does the entity box overlap it? */
  P.inEndPortalShape = function (e, bx, by, bz) {
    var hw = (e.width !== undefined ? e.width : 0.6) / 2, h = e.height || 1.8;
    return e.x + hw > bx && e.x - hw < bx + 1 && e.z + hw > bz && e.z - hw < bz + 1 && e.y + h > by && e.y < by + 0.75;
  };
  /** Per-tick retry of a platform whose chunk was not generated when the player arrived. */
  P.tickEndPending = function (p) {
    if (!P.endPlatformPending || NS.World.dimension !== 'the_end') return;
    var W = P.liveEndWorld(); P.createEndSpawnPlatform(W);
    if (W.allLanded()) { P.endPlatformPending = false; return; }
    // Vanilla loads the platform chunks before the player arrives; here the chunk generates async, so hold the
    // player on the spawn point until it exists (#14450: under load he fell through the void before the platform landed).
    if (p && P.endHold) { p.x = P.endHold.x; p.y = P.endHold.y; p.z = P.endHold.z; p.vx = p.vy = p.vz = 0; p.fallDistance = 0; }
  };
  /** ServerPlayerEntity.moveToWorld for the End. Leaving the End for the first time shows the credits and
   *  then respawns (PlayerManager.respawnPlayer, alive=true); afterwards it is a plain teleport. */
  P.endTransit = function (p, to) {
    var Wd = NS.World, from = Wd.dimension;
    if (to === from) return false;
    if (to === 'the_end') {
      Wd.setDimension('the_end'); p.dimension = 'the_end';
      var W = P.liveEndWorld(); P.createEndSpawnPlatform(W);
      P.endPlatformPending = !W.allLanded();
      var t = P.endTeleportTarget(from, to); P.endHold = t;
      p.x = t.x; p.y = t.y; p.z = t.z; p.vx = p.vy = p.vz = 0; p.fallDistance = 0;
      p.px = p.ex = p.x; p.py = p.ey = p.y; p.pz = p.ez = p.z;
      p.yaw = 90; p.pYaw = 90;   // getTeleportTarget end branch: facing +x... rotation 90
      return true;
    }
    // End -> overworld
    var first = !p.seenCredits;
    p._sbLast = null;   // End exit = PlayerManager.respawnPlayer(alive=true): a NEW ServerPlayerEntity, every last*Score is MIN_VALUE again (Nether/Overworld moveToWorld keeps them)
    Wd.setDimension('overworld'); p.dimension = 'overworld'; P.endPlatformPending = false;
    var sp = NS.Sleep && NS.Sleep.respawnPos && NS.Sleep.respawnPos(p);
    if (first) {
      p.seenCredits = true;
      if (P.onCredits) P.onCredits(p); else if (NS.Credits && NS.Credits.open) NS.Credits.open(true);   // WinGameS2CPacket: the credits screen; respawn follows
    }
    if (sp) { p.x = sp.x; p.y = sp.y; p.z = sp.z; }
    else {
      var ws = (NS.Save && NS.Save.worldSpawn) || { x: 0, z: 0 };
      var top = P.endTeleportTarget('the_end', 'overworld', ws, function (x, z) { return Math.max(NS.World.heightAt(x, z) + 1, 64); });
      p.x = top.x; p.y = top.y; p.z = top.z;
    }
    p.vx = p.vy = p.vz = 0; p.fallDistance = 0;
    p.px = p.ex = p.x; p.py = p.ey = p.y; p.pz = p.ez = p.z;
    return true;
  };
  /** Entity.checkBlockCollision -> EndPortalBlock.onEntityCollision for the live player. */
  P.endPortalContact = function (e, bx, by, bz) {
    if (e !== NS.Player) return false;
    return P.onEndPortalCollision(e, {
      dimension: NS.World.dimension, inShape: P.inEndPortalShape(e, bx, by, bz),
      moveToWorld: function (en, to) { P.endTransit(en, to); }
    });
  };

  // ---- BlockLocating ----
  function moveWhile(pred, p, dx, dy, dz, max) {
    var n = 0;
    while (n < max) { p.x += dx; p.y += dy; p.z += dz; if (!pred(p.x, p.y, p.z)) break; n++; }
    return n;
  }
  P.findLargestRectangle = function (a) {
    var minI = 0, maxI = 0, h = 0, st = [0];
    for (var i = 1; i <= a.length; i++) {
      var cur = i === a.length ? 0 : a[i];
      while (st.length) {
        var top = a[st[st.length - 1]];
        if (cur >= top) { st.push(i); break; }
        st.pop();
        var lo = st.length ? st[st.length - 1] + 1 : 0;
        if (top * (i - lo) > h * (maxI - minI)) { maxI = i; minI = lo; h = top; }
      }
      if (!st.length) st.push(i);
    }
    return { min: minI, max: maxI - 1, h: h };
  };
  var AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  /** getLargestRectangle(origin, axis1, max1, axis2, max2, pred) -> {x,y,z,w,h} (min corner, size). */
  P.getLargestRectangle = function (o, ax1, max1, ax2, max2, pred) {
    var d7 = AX[ax1].map(function (v) { return -v; }), d9 = AX[ax2].map(function (v) { return -v; });   // field_11060 = NEGATIVE
    function at(k, d) { return { x: o.x + d[0] * k, y: o.y + d[1] * k, z: o.z + d[2] * k }; }
    function mw(from, d, sgn, max) { return moveWhile(pred, from, sgn * d[0], sgn * d[1], sgn * d[2], max); }
    var n11 = mw(at(0, d7), d7, 1, max1), n12 = mw(at(0, d7), d7, -1, max1), c = n11;
    var b = new Array(n11 + 1 + n12);
    b[c] = { min: mw(at(0, d9), d9, 1, max2), max: mw(at(0, d9), d9, -1, max2) };
    var base = b[c].min, k, pb;
    for (k = 1; k <= n11; k++) {
      pb = b[c - (k - 1)];
      b[c - k] = { min: mw(at(k, d7), d9, 1, pb.min), max: mw(at(k, d7), d9, -1, pb.max) };
    }
    for (k = 1; k <= n12; k++) {
      pb = b[c + k - 1];
      b[c + k] = { min: mw(at(-k, d7), d9, 1, pb.min), max: mw(at(-k, d7), d9, -1, pb.max) };
    }
    var bx = 0, by = 0, bw = 0, bh = 0, col = new Array(b.length);
    for (var r = base; r >= 0; r--) {
      for (var j = 0; j < b.length; j++) {
        var lo = base - b[j].min, hi = base + b[j].max;
        col[j] = r >= lo && r <= hi ? hi + 1 - r : 0;
      }
      var f = P.findLargestRectangle(col), w = 1 + f.max - f.min;
      if (w * f.h > bw * bh) { bx = f.min; by = r; bw = w; bh = f.h; }
    }
    var s1 = bx - c, s2 = by - base;
    var p1 = AX[ax1], p2 = AX[ax2];   // method_30513 offsets along the POSITIVE axis
    return { x: o.x + p1[0] * s1 + p2[0] * s2, y: o.y + p1[1] * s1 + p2[1] * s2, z: o.z + p1[2] * s1 + p2[2] * s2, w: bw, h: bh };
  };

  // ---- PortalForcer ----
  /** getPortalRect(pos, toNether, W): nearest (then lowest) portal POI inside the border, then its largest 21x21 frame. */
  P.getPortalRect = function (W, pos, toNether) {
    var rad = toNether ? 16 : 128, best = null, bd = 0;
    W.portals().forEach(function (p) {
      if (Math.abs(p.x - pos.x) > rad || Math.abs(p.z - pos.z) > rad || !W.inBorder(p.x, p.z) || !W.axisAt(p.x, p.y, p.z)) return;
      var d = Math.pow(p.x - pos.x, 2) + Math.pow(p.y - pos.y, 2) + Math.pow(p.z - pos.z, 2);
      if (!best || d < bd || (d === bd && p.y < best.y)) { best = p; bd = d; }
    });
    if (!best) return null;
    var ax = W.axisAt(best.x, best.y, best.z), c = best;
    return P.getLargestRectangle(best, ax, 21, 'y', 21, function (x, y, z) { return W.samePortal(c, { x: x, y: y, z: z }); });
  };
  function validPos(W, p, d, cw, off) {
    for (var i = -1; i < 3; i++) for (var j = -1; j < 4; j++) {
      var x = p.x + d[0] * i + cw[0] * off, y = p.y + j, z = p.z + d[1] * i + cw[1] * off;
      if (j < 0 && !W.solid(x, y, z)) return false;
      if (j >= 0 && !W.isAir(x, y, z)) return false;
    }
    return true;
  }
  /** BlockPos.iterateInSquare(center, r, east, south): centre first, then the clockwise spiral. */
  function spiral(c, r, fn) {
    var dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]], x = c.x, z = c.z + 1, max = 4 * r, chg = -1, maxS = 0, steps = 0;
    for (;;) {
      var d = dirs[(chg + 4) % 4]; x += d[0]; z += d[1];
      if (steps >= maxS) { if (chg >= max) return; chg++; steps = 0; maxS = (chg >> 1) + 1; }
      steps++;
      fn(x, z);
    }
  }
  /** createPortal(pos, axis, W) -> {x,y,z,w:2,h:3} or null. */
  P.createPortal = function (W, pos, axis) {
    var d = axis === 'x' ? [1, 0] : [0, 1], cw = [-d[1], d[0]];
    var bestD = -1, bestP = null, fbD = -1, fbP = null, top = W.topLimit - 1, tmp = { x: 0, y: 0, z: 0 };
    spiral(pos, 16, function (x, z) {
      var h = Math.min(top, W.topY(x, z));
      if (!W.inBorder(x, z) || !W.inBorder(x + d[0], z + d[1])) return;
      for (var y = h; y >= W.bottomY; y--) {
        if (!W.isAir(x, y, z)) continue;
        var y0 = y;
        while (y > W.bottomY && W.isAir(x, y - 1, z)) y--;
        if (y + 4 <= top) {
          var run = y0 - y;
          if (run <= 0 || run >= 3) {
            tmp = { x: x, y: y, z: z };
            if (validPos(W, tmp, d, cw, 0)) {
              var dist = Math.pow(pos.x - x, 2) + Math.pow(pos.y - y, 2) + Math.pow(pos.z - z, 2);
              if (validPos(W, tmp, d, cw, -1) && validPos(W, tmp, d, cw, 1) && (bestD === -1 || bestD > dist)) { bestD = dist; bestP = tmp; }
              if (bestD === -1 && (fbD === -1 || fbD > dist)) { fbD = dist; fbP = tmp; }
            }
          }
        }
      }
    });
    if (bestD === -1 && fbD !== -1) { bestP = fbP; bestD = fbD; }
    if (bestD === -1) {
      var lo = Math.max(W.bottomY + 1, 70), hi = top - 9;
      if (hi < lo) return null;
      bestP = { x: pos.x, y: Math.min(hi, Math.max(lo, pos.y)), z: pos.z };
      if (!W.inBorder(bestP.x, bestP.z)) return null;
      for (var a = -1; a < 2; a++) for (var b = 0; b < 2; b++) for (var c = -1; c < 3; c++)
        W.set(bestP.x + b * d[0] + a * cw[0], bestP.y + c, bestP.z + b * d[1] + a * cw[1], c < 0 ? 'obsidian' : 'air');
    }
    var o = bestP, i, j;
    for (i = -1; i < 3; i++) for (j = -1; j < 4; j++)
      if (i === -1 || i === 2 || j === -1 || j === 3) W.set(o.x + i * d[0], o.y + j, o.z + i * d[1], 'obsidian');
    for (i = 0; i < 2; i++) for (j = 0; j < 3; j++) W.set(o.x + i * d[0], o.y + j, o.z + i * d[1], 'portal', axis);
    return { x: o.x, y: o.y, z: o.z, w: 2, h: 3 };
  };
  /** NetherPortalBlock.randomTick (line 48). ctx = { natural, doMobSpawning, difficulty (0..3), isPortal(x,y,z),
   *  allowsSpawning(x,y,z) (zombified_piglin on that block), spawn(x,y,z) -> entity|null (reason NETHER_PORTAL) }.
   *  rnd() is a [0,1) float; nextInt(2000) = floor(rnd()*2000). Returns the spawned entity or null. */
  P.randomTick = function (ctx, rnd, x, y, z) {
    if (!(ctx.natural && ctx.doMobSpawning && Math.floor(rnd() * 2000) < ctx.difficulty)) return null;
    while (ctx.isPortal(x, y, z)) y--;
    if (!ctx.allowsSpawning(x, y, z)) return null;
    var e = ctx.spawn(x, y + 1, z);
    if (e) e.netherPortalCooldown = P.defaultCooldown(e);
    return e || null;
  };
})(typeof MCL !== 'undefined' ? MCL : (typeof globalThis !== 'undefined' ? globalThis : this));
