// 07zzv2_leaks.js — #13583: the randomDisplayTick sources of the BlockLeakParticle family (dripping_*, falling_spore_blossom)
// and the torch flames (small_flame / soul_fire_flame). Vanilla, read off .decomp: CryingObsidianBlock:15-27,
// LeavesBlock:93-107, WetSpongeBlock:26-58, SporeBlossomBlock:37-60, TorchBlock:42-48, ClientWorld.randomBlockDisplayTick:322-343
// (the fluid drip: nextInt(10), then addParticle(pos below, ...)). `r` is the caller's Random-alike () => [0,1).
(function (NS) {
  'use strict';
  var Lk = NS.Leaks = {};   // NS = MCL
  var S = function () { return NS.States; };
  function ri(r, n) { return Math.floor(r() * n); }
  function add(type, x, y, z) { if (NS.Particle && NS.Particle.spawn) NS.Particle.spawn(type, x, y, z, 0, 0, 0); return 1; }
  // Direction.random: values()[nextInt(6)] = DOWN UP NORTH SOUTH WEST EAST -> [dx,dy,dz, ARCH dir of the opposite face]
  var DIRS = [[0, -1, 0, 2], [0, 1, 0, 3], [0, 0, -1, 4], [0, 0, 1, 5], [-1, 0, 0, 0], [1, 0, 0, 1]];
  var DOWN = 0, UP = 1, SOUTH = 3, EAST = 5;
  function isOpaque(st) { var s = S(); return !!(s.opaque && s.opaque[st]); }
  function sideFull(st, archDir) { var s = S(); return !!(s.faceSturdy && s.faceSturdy(st, archDir, s.SUPPORT_FULL)); }
  function nameOf(st) { return NS.Reg.names[S().block[st]]; }

  /** `World.hasRain(pos)`: raining, open sky, a rain biome warm enough. Overridable for the check. */
  Lk.hasRain = function (x, y, z) {
    var Sky = NS.Sky, Wx = NS.Weather, B = NS.Biomes, W = NS.World;
    if (!Sky || !Sky.weather || !(Sky.weather.rainLevel > 0.2) || !Wx || !B || !B.ready || !W) return false;
    if (Wx.motionTop(x, z) > y) return false;
    var bio = W.biomeAt3(x, y, z);
    return B.precipitation(bio) === 1 && !!B.warmEnoughToRain(bio, x, y, z);
  };

  Lk.cryingObsidian = function (x, y, z, r) {            // CryingObsidianBlock.randomDisplayTick
    var W = NS.World;
    if (ri(r, 5) !== 0) return 0;
    var d = DIRS[ri(r, 6)];
    if (d === DIRS[UP]) return 0;
    var nb = W.getBlock(x + d[0], y + d[1], z + d[2]);
    if (isOpaque(W.getBlock(x, y, z)) && sideFull(nb, d[3])) return 0;
    var px = d[0] === 0 ? r() : 0.5 + d[0] * 0.6, py = d[1] === 0 ? r() : 0.5 + d[1] * 0.6, pz = d[2] === 0 ? r() : 0.5 + d[2] * 0.6;
    return add('dripping_obsidian_tear', x + px, y + py, z + pz);
  };

  Lk.leaves = function (x, y, z, r) {                    // LeavesBlock.randomDisplayTick
    var W = NS.World;
    if (!Lk.hasRain(x, y + 1, z) || ri(r, 15) !== 1) return 0;
    var below = W.getBlock(x, y - 1, z);
    if (isOpaque(below) && sideFull(below, 2)) return 0;
    return add('dripping_water', x + r(), y - 0.05, z + r());
  };

  Lk.wetSponge = function (x, y, z, r) {                 // WetSpongeBlock.randomDisplayTick
    var W = NS.World, di = ri(r, 6), d = DIRS[di];
    if (di === UP) return 0;
    var nb = W.getBlock(x + d[0], y + d[1], z + d[2]);
    if (isOpaque(W.getBlock(x, y, z)) && sideFull(nb, d[3])) return 0;
    var px = x, py = y, pz = z;
    if (di === DOWN) { py -= 0.05; px += r(); pz += r(); }
    else {
      py += r() * 0.8;
      if (d[0] !== 0) { pz += r(); px += di === EAST ? 1 : 0.05; }
      else { px += r(); pz += di === SOUTH ? 1 : 0.05; }
    }
    return add('dripping_water', px, py, pz);
  };

  Lk.sporeBlossom = function (x, y, z, r) {              // SporeBlossomBlock.randomDisplayTick: the falling spore (the air spores belong to spore_blossom_air)
    var px = x + r(), pz = z + r();
    return add('falling_spore_blossom', px, y + 0.7, pz);
  };

  Lk.torch = function (st, x, y, z, r) {                 // TorchBlock / WallTorchBlock: smoke + the torch's own flame
    var nm = nameOf(st), soul = nm === 'soul_torch' || nm === 'soul_wall_torch';
    if (!soul && nm !== 'torch' && nm !== 'wall_torch') return 0;
    var px = x + 0.5, py = y + 0.7, pz = z + 0.5;
    if (nm === 'wall_torch' || nm === 'soul_wall_torch') {   // WallTorchBlock.randomDisplayTick: 0.22 up the wall, 0.27 out
      var f = NS.Behave.propName(st, 'facing'), o = { east: [-1, 0], west: [1, 0], south: [0, -1], north: [0, 1] }[f] || [0, 0];
      px += 0.27 * o[0]; py += 0.22; pz += 0.27 * o[1];
    }
    add('smoke', px, py, pz);
    return 1 + add(soul ? 'soul_fire_flame' : 'flame', px, py, pz);
  };

  /** VoxelShape bounds of the collision boxes at a cell: {min,max} (Y) and X/Z extents, or null for an empty shape. */
  Lk.shapeOf = function (x, y, z) {
    var Ph = NS.Physics, bx = Ph && Ph.shapeAt ? Ph.shapeAt(x, y, z) : null;
    if (!bx || !bx.length) return null;
    var o = { min: Infinity, max: -Infinity, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (var i = 0; i < bx.length; i++) {
      var q = bx[i];
      o.minX = Math.min(o.minX, q[0]); o.min = Math.min(o.min, q[1]); o.minZ = Math.min(o.minZ, q[2]);
      o.maxX = Math.max(o.maxX, q[3]); o.max = Math.max(o.max, q[4]); o.maxZ = Math.max(o.maxZ, q[5]);
    }
    return o;
  };

  /** The block-hook dispatch for one random-display-tick cell. Returns the particle count. */
  /** Furnace / BlastFurnace / Smoker `randomDisplayTick` (.decomp FurnaceBlock:45-64, BlastFurnaceBlock:45-63, SmokerBlock:45-54):
   *  LIT only; nextDouble()<0.1 plays the crackle (BLOCKS, vol 1, pitch 1) at (x+.5,y,z+.5); furnace/blast_furnace put a SMOKE
   *  (+ FLAME for the furnace) at the front face, the smoker a SMOKE at y+1.1. */
  Lk.furnace = function (st, x, y, z, r) {
    var nm = nameOf(st);
    if (nm !== 'furnace' && nm !== 'blast_furnace' && nm !== 'smoker') return 0;
    if (NS.Behave.propName(st, 'lit') !== 'true') return 0;
    var cx = x + 0.5, cz = z + 0.5;
    if (r() < 0.1 && NS.Sound && NS.Sound.entitySound)
      NS.Sound.entitySound(nm === 'furnace' ? 'block.furnace.fire_crackle' : nm === 'blast_furnace' ? 'block.blastfurnace.fire_crackle' : 'block.smoker.smoke', cx, y, cz, 1, 1, 'block');
    if (nm === 'smoker') return add('smoke', cx, y + 1.1, cz);
    var f = NS.Behave.propName(st, 'facing'), ox = { east: 1, west: -1 }[f] || 0, oz = { south: 1, north: -1 }[f] || 0;
    var d = r() * 0.6 - 0.3, px = ox ? ox * 0.52 : d, py = r() * (nm === 'furnace' ? 6 : 9) / 16, pz = oz ? oz * 0.52 : d;
    var n = add('smoke', cx + px, y + py, cz + pz);
    return nm === 'furnace' ? n + add('flame', cx + px, y + py, cz + pz) : n;
  };

  /** `CampfireBlock.randomDisplayTick` sound (.decomp 151-164): LIT; nextInt(10)==0 plays block.campfire.crackle (BLOCKS) at the
   *  block centre, volume 0.5+nextFloat, pitch nextFloat*0.7+0.6. (The smoke particle is the weather module's.) */
  Lk.campfire = function (st, x, y, z, r) {
    if (NS.Behave.propName(st, 'lit') !== 'true') return 0;
    if (r() < 0.1 && NS.Sound && NS.Sound.entitySound) {
      var v = 0.5 + r(), p = r() * 0.7 + 0.6;
      NS.Sound.entitySound('block.campfire.crackle', x + 0.5, y + 0.5, z + 0.5, v, p, 'block');
    }
    return 0;
  };

  function snd(ev, x, y, z, v, p) { if (NS.Sound && NS.Sound.entitySound) NS.Sound.entitySound(ev, x, y, z, v, p, 'block'); }

  /** `WaterFluid.randomDisplayTick` (.decomp 44-58): flowing (not still, not falling) water, nextInt(64)==0, block.water.ambient,
   *  BLOCKS, vol r*0.25+0.75, pitch r+0.5, block centre. */
  Lk.water = function (st, x, y, z, r) {
    var s = S();
    if (!s.fluidCell[st] || s.fluidKind[st] !== 1 || s.fluidFalling[st] || s.fluidAmt[st] >= 8) return 0;
    if (ri(r, 64) === 0) { var v = r() * 0.25 + 0.75; snd('block.water.ambient', x + 0.5, y + 0.5, z + 0.5, v, r() + 0.5); }
    return 0;
  };

  /** `BubbleColumnBlock.randomDisplayTick` (.decomp 119-141): nextInt(200)==0; DRAG whirlpool_ambient else upwards_ambient,
   *  at the block CORNER, vol 0.2+r*0.2, pitch 0.9+r*0.15. */
  Lk.bubbleColumn = function (st, x, y, z, r) {
    if (ri(r, 200) !== 0) return 0;
    var v = 0.2 + r() * 0.2;
    snd(NS.Behave.propName(st, 'drag') === 'true' ? 'block.bubble_column.whirlpool_ambient' : 'block.bubble_column.upwards_ambient',
      x, y, z, v, 0.9 + r() * 0.15);
    return 0;
  };

  /** `NetherPortalBlock.randomDisplayTick` (.decomp 80-93): nextInt(100)==0, block.portal.ambient, 0.5, r*0.4+0.8. */
  Lk.portal = function (x, y, z, r) {
    if (ri(r, 100) === 0) snd('block.portal.ambient', x + 0.5, y + 0.5, z + 0.5, 0.5, r() * 0.4 + 0.8);
    return 0;
  };

  // `CandleBlock.CANDLES_TO_PARTICLE_OFFSETS` / `CandleCakeBlock.PARTICLE_OFFSETS`
  var CANDLE_OFF = [[[0.5, 0.5, 0.5]], [[0.375, 0.44, 0.5], [0.625, 0.5, 0.44]], [[0.5, 0.313, 0.625], [0.375, 0.44, 0.5], [0.56, 0.5, 0.44]],
    [[0.44, 0.313, 0.56], [0.625, 0.44, 0.56], [0.375, 0.44, 0.375], [0.56, 0.5, 0.375]]];
  var CAKE_OFF = [[0.5, 1.0, 0.5]];
  /** `AbstractCandleBlock.randomDisplayTick` (.decomp 44-76): LIT, per wick f=nextFloat; f<0.3 smoke, f<0.17 also block.candle.ambient
   *  (vol 1+r, pitch r*0.7+0.3; vanilla adds another 0.5 to the already absolute wick position); then small_flame. */
  Lk.candle = function (st, x, y, z, r, cake) {
    if (NS.Behave.propName(st, 'lit') !== 'true') return 0;
    var off = cake ? CAKE_OFF : CANDLE_OFF[(+NS.Behave.propName(st, 'candles') || 1) - 1], n = 0;
    for (var i = 0; i < off.length; i++) {
      var px = x + off[i][0], py = y + off[i][1], pz = z + off[i][2], f = r();
      if (f < 0.3) {
        n += add('smoke', px, py, pz);
        if (f < 0.17) { var v = 1 + r(); snd('block.candle.ambient', px + 0.5, py + 0.5, pz + 0.5, v, r() * 0.7 + 0.3); }
      }
      n += add('small_flame', px, py, pz);
    }
    return n;
  };

  Lk.displayTick = function (st, x, y, z, r) {
    var S0 = S(), b = nameOf(st);
    if (S0.fluidCell && S0.fluidCell[st]) return Lk.water(st, x, y, z, r);
    if (b === 'bubble_column') return Lk.bubbleColumn(st, x, y, z, r);
    if (b === 'nether_portal') return Lk.portal(x, y, z, r);
    if (b === 'candle' || /_candle$/.test(b)) return Lk.candle(st, x, y, z, r, false);
    if (/candle_cake$/.test(b)) return Lk.candle(st, x, y, z, r, true);
    if (b === 'campfire' || b === 'soul_campfire') return Lk.campfire(st, x, y, z, r);
    if (b === 'crying_obsidian') return Lk.cryingObsidian(x, y, z, r);
    if (b === 'furnace' || b === 'blast_furnace' || b === 'smoker') return Lk.furnace(st, x, y, z, r);
    if (b === 'wet_sponge') return Lk.wetSponge(x, y, z, r);
    if (b === 'spore_blossom') return Lk.sporeBlossom(x, y, z, r);
    if (S0.leavesBlocks && S0.leavesBlocks[S0.block[st]] === 1) return Lk.leaves(x, y, z, r);
    return 0;
  };

  /** `ClientWorld.randomBlockDisplayTick`'s fluid part (java:329-337): a fluid cell with a particle (water/lava drip) rolls
   *  nextInt(10), then `addParticle(pos below, ...)` — the leak under a block's underside. `shapeOf(x,y,z)` -> {min,max} Y of the
   *  collision shape (a full cube 0..1, air null) with {minX,maxX,minZ,maxZ}. */
  Lk.fluidDrip = function (st, x, y, z, r, shapeOf) {
    var Wx = NS.Weather, W = NS.World, f = Wx && Wx.fluidOf ? Wx.fluidOf(st) : [0, 0];
    if (!f[0] || ri(r, 10) !== 0) return 0;
    var type = f[0] === 1 ? 'dripping_water' : 'dripping_lava';
    var sideSolid = sideFull(st, 3);                       // isSideSolidFullSquare(DOWN)
    return Lk.leakBelow(x, y - 1, z, W.getBlock(x, y - 1, z), type, sideSolid, r, shapeOf);
  };
  /** `ClientWorld.addParticle(pos, state, effect, bl)` (java:368-393). */
  Lk.leakBelow = function (x, y, z, st, type, sideSolid, r, shapeOf) {
    var Wx = NS.Weather, W = NS.World; shapeOf = shapeOf || Lk.shapeOf; var sh = shapeOf(x, y, z, st);
    if (Wx.fluidOf(st)[0]) return 0;
    var span = function (b, yy) { return add(type, b.minX + r() * (b.maxX - b.minX) + x, yy, b.minZ + r() * (b.maxZ - b.minZ) + z); };
    var top = sh ? sh.max : 0;
    if (top < 1) { if (sideSolid) return span({ minX: 0, maxX: 1, minZ: 0, maxZ: 1 }, y + 1 - 0.05); return 0; }
    if (isLeavesTag(st)) return 0;
    if (sh.min > 0) return span(sh, y + sh.min - 0.05);
    var bst = W.getBlock(x, y - 1, z), bsh = shapeOf(x, y - 1, z, bst);
    if ((bsh ? bsh.max : 0) < 1 && !Wx.fluidOf(bst)[0]) return span(sh, y - 0.05);
    return 0;
  };
  function isLeavesTag(st) { var s = S(); return !!(s.leavesBlocks && s.leavesBlocks[s.block[st]] === 1); }
})(typeof MCL !== 'undefined' ? MCL : (typeof globalThis !== 'undefined' ? globalThis : this));
