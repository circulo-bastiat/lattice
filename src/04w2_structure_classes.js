// NS.StructureClasses: net/minecraft/structure core classes (#11756). Cited (Yarn): StructureSetKeys StructureSets
//  StructureSet JigsawJunction StructurePiecesList StructurePiecesHolder.
// StructureSets is vanilla 1.18.2's registered table (.decomp StructureSets.java), kept as DATA so Structures.init can
// cross-check the structure_set JSON it loaded against it (a stray edit to spacing/separation/salt/spread is a ruling, not a typo).
// Boxes are {minX,minY,minZ,maxX,maxY,maxZ} (BlockBox). The per-structure Generator/Data classes are table-driven in 04t/04v/04w.
(function (NS) {
  'use strict';
  var K = NS.StructureClasses = {};
  var LIN = 'linear', TRI = 'triangular';
  function rs(spacing, sep, spread, salt, off) { return { type: 'random_spread', spacing: spacing, separation: sep, spread: spread, salt: salt, locateOffset: off || null }; }
  // key (StructureSetKeys id) -> { structures: [[name, weight]], placement }
  K.SETS = {
    villages: { structures: [['village_plains', 1], ['village_desert', 1], ['village_savanna', 1], ['village_snowy', 1], ['village_taiga', 1]], placement: rs(34, 8, LIN, 10387312) },
    desert_pyramids: { structures: [['desert_pyramid', 1]], placement: rs(32, 8, LIN, 14357617) },
    igloos: { structures: [['igloo', 1]], placement: rs(32, 8, LIN, 14357618) },
    jungle_temples: { structures: [['jungle_pyramid', 1]], placement: rs(32, 8, LIN, 14357619) },
    swamp_huts: { structures: [['swamp_hut', 1]], placement: rs(32, 8, LIN, 14357620) },
    pillager_outposts: { structures: [['pillager_outpost', 1]], placement: rs(32, 8, LIN, 165745296) },
    ocean_monuments: { structures: [['monument', 1]], placement: rs(32, 5, TRI, 10387313) },
    woodland_mansions: { structures: [['mansion', 1]], placement: rs(80, 20, TRI, 10387319) },
    buried_treasures: { structures: [['buried_treasure', 1]], placement: rs(1, 0, LIN, 0, [9, 0, 9]) },
    mineshafts: { structures: [['mineshaft', 1], ['mineshaft_mesa', 1]], placement: rs(1, 0, LIN, 0) },
    ruined_portals: { structures: [['ruined_portal', 1], ['ruined_portal_desert', 1], ['ruined_portal_jungle', 1], ['ruined_portal_swamp', 1], ['ruined_portal_mountain', 1], ['ruined_portal_ocean', 1], ['ruined_portal_nether', 1]], placement: rs(40, 15, LIN, 34222645) },
    shipwrecks: { structures: [['shipwreck', 1], ['shipwreck_beached', 1]], placement: rs(24, 4, LIN, 165745295) },
    ocean_ruins: { structures: [['ocean_ruin_cold', 1], ['ocean_ruin_warm', 1]], placement: rs(20, 8, LIN, 14357621) },
    nether_complexes: { structures: [['fortress', 2], ['bastion_remnant', 3]], placement: rs(27, 4, LIN, 30084232) },
    nether_fossils: { structures: [['nether_fossil', 1]], placement: rs(2, 1, LIN, 14357921) },
    end_cities: { structures: [['end_city', 1]], placement: rs(20, 11, TRI, 10387313) },
    strongholds: { structures: [['stronghold', 1]], placement: { type: 'concentric_rings', distance: 32, spread: 3, count: 128 } }
  };
  K.KEYS = Object.keys(K.SETS); // StructureSetKeys, in declaration order

  /** Compare Structures.sets (the loaded JSON) with the vanilla table. Returns a list of mismatch strings (empty = equal). */
  K.verifySets = function (sets) {
    var bad = [], seen = {}, i, j;
    for (i = 0; i < sets.length; i++) {
      var s = sets[i], v = K.SETS[s.name]; seen[s.name] = 1;
      if (!v) { bad.push(s.name + ': not a vanilla structure set'); continue; }
      var p = s.placement, q = v.placement;
      if (q.type === 'concentric_rings') {
        if (p.kind !== 'concentric_rings' || p.distance !== q.distance || p.spread !== q.spread || p.count !== q.count) bad.push(s.name + ': rings differ');
      } else {
        if (p.kind !== 'random_spread' || p.spacing !== q.spacing || p.separation !== q.separation || p.salt !== q.salt || p.spreadType !== q.spread) bad.push(s.name + ': spread/salt differ');
        var lo = q.locateOffset ? [q.locateOffset[0], q.locateOffset[2]] : [0, 0];
        if (p.locateOffset[0] !== lo[0] || p.locateOffset[1] !== lo[1]) bad.push(s.name + ': locate offset differs');
      }
      if (s.members.length !== v.structures.length) { bad.push(s.name + ': member count'); continue; }
      for (j = 0; j < v.structures.length; j++) {
        var m = s.members[j], nm = m.def && (m.def.name || m.def.id);
        if (nm !== v.structures[j][0] || m.weight !== v.structures[j][1]) bad.push(s.name + ': member ' + j + ' is ' + nm + 'x' + m.weight);
      }
    }
    for (i = 0; i < K.KEYS.length; i++) if (!seen[K.KEYS[i]]) bad.push(K.KEYS[i] + ': missing');
    return bad;
  };

  // JigsawJunction (StructurePool.Projection id: 'rigid' | 'terrain_matching'). equals ignores sourceGroundY, as vanilla does.
  K.JigsawJunction = function (sourceX, sourceGroundY, sourceZ, deltaY, destProjection) {
    return {
      sourceX: sourceX | 0, sourceGroundY: sourceGroundY | 0, sourceZ: sourceZ | 0, deltaY: deltaY | 0, destProjection: destProjection,
      getSourceX: function () { return this.sourceX; }, getSourceGroundY: function () { return this.sourceGroundY; },
      getSourceZ: function () { return this.sourceZ; }, getDeltaY: function () { return this.deltaY; }, getDestProjection: function () { return this.destProjection; },
      serialize: function () { return { source_x: this.sourceX, source_ground_y: this.sourceGroundY, source_z: this.sourceZ, delta_y: this.deltaY, dest_proj: this.destProjection }; },
      equals: function (o) { return !!o && this.sourceX === o.sourceX && this.sourceZ === o.sourceZ && this.deltaY === o.deltaY && this.destProjection === o.destProjection; },
      toString: function () { return 'JigsawJunction{sourceX=' + this.sourceX + ', sourceGroundY=' + this.sourceGroundY + ', sourceZ=' + this.sourceZ + ', deltaY=' + this.deltaY + ', destProjection=' + this.destProjection + '}'; }
    };
  };
  K.JigsawJunction.deserialize = function (d) {
    var g = function (k) { return d[k] === undefined ? 0 : d[k] | 0; };
    return K.JigsawJunction(g('source_x'), g('source_ground_y'), g('source_z'), g('delta_y'), d.dest_proj === undefined ? 'rigid' : d.dest_proj);
  };

  function boxContains(b, x, y, z) { return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && y >= b.minY && y <= b.maxY; }
  function boxIntersects(a, b) { return a.maxX >= b.minX && a.minX <= b.maxX && a.maxZ >= b.minZ && a.minZ <= b.maxZ && a.maxY >= b.minY && a.minY <= b.maxY; }
  K.boxContains = boxContains; K.boxIntersects = boxIntersects;

  // StructurePiecesList (a record over a copied list of pieces; each piece has .box).
  K.StructurePiecesList = function (pieces) {
    var list = pieces.slice();
    return {
      pieces: list,
      isEmpty: function () { return list.length === 0; },
      contains: function (x, y, z) { for (var i = 0; i < list.length; i++) if (boxContains(list[i].box, x, y, z)) return true; return false; },
      getBoundingBox: function () {
        if (!list.length) throw new Error('Pieces must not be empty');
        var r = { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity };
        for (var i = 0; i < list.length; i++) { var b = list[i].box; r.minX = Math.min(r.minX, b.minX); r.minY = Math.min(r.minY, b.minY); r.minZ = Math.min(r.minZ, b.minZ); r.maxX = Math.max(r.maxX, b.maxX); r.maxY = Math.max(r.maxY, b.maxY); r.maxZ = Math.max(r.maxZ, b.maxZ); }
        return r;
      }
    };
  };

  // StructurePiecesHolder: addPiece + getIntersecting (first piece whose box meets the query, or null).
  K.StructurePiecesHolder = function () {
    var list = [];
    return {
      addPiece: function (p) { list.push(p); },
      getIntersecting: function (box) { for (var i = 0; i < list.length; i++) if (boxIntersects(list[i].box, box)) return list[i]; return null; },
      toList: function () { return K.StructurePiecesList(list); }
    };
  };
  // StructurePieceType (#11756): Registry.STRUCTURE_PIECE ids in registration order (.decomp StructurePieceType.java, lowercased).
  K.PIECE_TYPES = [
    'mscorridor', 'mscrossing', 'msroom', 'msstairs', 'nebcr', 'nebef', 'nebs', 'neccs', 'nectb', 'nece',
    'nescsc', 'nesclt', 'nesc', 'nescrt', 'necsr', 'nemt', 'nerc', 'nesr', 'nestart', 'shcc',
    'shfc', 'sh5c', 'shlt', 'shli', 'shpr', 'shph', 'shrt', 'shrc', 'shsd', 'shstart',
    'shs', 'shssd', 'tejp', 'orp', 'iglu', 'rupo', 'tesh', 'tedp', 'omb', 'omcr',
    'omdxr', 'omdxyr', 'omdyr', 'omdyzr', 'omdzr', 'omentry', 'ompenthouse', 'omsimple', 'omsimplet', 'omwr',
    'ecp', 'wmp', 'btp', 'shipwreck', 'nefos', 'jigsaw'
  ];
  K.StructurePieceType = {
    ids: K.PIECE_TYPES,
    has: function (id) { return K.PIECE_TYPES.indexOf(String(id).toLowerCase()) >= 0; },
    rawId: function (id) { return K.PIECE_TYPES.indexOf(String(id).toLowerCase()); },
    get: function (rawId) { return K.PIECE_TYPES[rawId] || null; }
  };
  // ShiftableStructurePiece (#11756): the two height adjusters (.decomp ShiftableStructurePiece.java). piece = {box, hPos (-1 unset)};
  // w = {topY, top(x, z)} with top the WORLD_SURFACE_WG height; clip = the chunk box the sample must lie in (columns tested at y 64).
  function moveBox(b, dy) { b.minY += dy; b.maxY += dy; }
  K.ShiftableStructurePiece = {
    adjustToAverageHeight: function (piece, w, clip, dy) {
      if (piece.hPos === undefined) piece.hPos = -1;
      if (piece.hPos >= 0) return true;
      var b = piece.box, sum = 0, n = 0;
      for (var z = b.minZ; z <= b.maxZ; z++) for (var x = b.minX; x <= b.maxX; x++) {
        if (x >= clip.minX && x <= clip.maxX && 64 >= clip.minY && 64 <= clip.maxY && z >= clip.minZ && z <= clip.maxZ) { sum += w.top(x, z); n++; }
      }
      if (n === 0) return false;
      piece.hPos = Math.trunc(sum / n);
      moveBox(b, piece.hPos - b.minY + dy);
      return true;
    },
    adjustToMinHeight: function (piece, w, dy) {
      if (piece.hPos === undefined) piece.hPos = -1;
      if (piece.hPos >= 0) return true;
      var b = piece.box, m = w.topY, any = false;
      for (var z = b.minZ; z <= b.maxZ; z++) for (var x = b.minX; x <= b.maxX; x++) { m = Math.min(m, w.top(x, z)); any = true; }
      if (!any) return false;
      piece.hPos = m;
      moveBox(b, piece.hPos - b.minY + dy);
      return true;
    }
  };
  // ShipwreckGenerator / IglooGenerator template tables (#11756; .decomp ShipwreckGenerator.java, IglooGenerator.java).
  var SW = ['with_mast', 'upsidedown_full', 'upsidedown_fronthalf', 'upsidedown_backhalf', 'sideways_full', 'sideways_fronthalf', 'sideways_backhalf', 'rightsideup_full', 'rightsideup_fronthalf', 'rightsideup_backhalf'];
  function swNames(list) { return list.map(function (n) { return 'shipwreck/' + n; }); }
  K.ShipwreckGenerator = {
    DEFAULT_POSITION: [4, 0, 15],
    REGULAR_TEMPLATES: swNames(SW.concat(SW.map(function (n) { return n + '_degraded'; }))),
    BEACHED_TEMPLATES: swNames(['with_mast', 'sideways_full', 'sideways_fronthalf', 'sideways_backhalf', 'rightsideup_full', 'rightsideup_fronthalf', 'rightsideup_backhalf',
      'with_mast_degraded', 'rightsideup_full_degraded', 'rightsideup_fronthalf_degraded', 'rightsideup_backhalf_degraded']),
    templates: function (beached) { return beached ? this.BEACHED_TEMPLATES : this.REGULAR_TEMPLATES; }
  };
  K.IglooGenerator = {
    OFFSET_Y: 90, TOP: 'igloo/top', MIDDLE: 'igloo/middle', BOTTOM: 'igloo/bottom',
    OFFSETS: { 'igloo/top': [3, 5, 5], 'igloo/middle': [1, 3, 1], 'igloo/bottom': [3, 6, 7] },
    OFFSETS_FROM_TOP: { 'igloo/top': [0, 0, 0], 'igloo/middle': [2, -3, 4], 'igloo/bottom': [0, -3, -2] }
  };
  // BuriedTreasureGenerator.Piece.generate (#11756; .decomp BuriedTreasureGenerator.java). w: {top(x,z), bottomY, get(x,y,z)->name, set(x,y,z,name)}.
  K.BuriedTreasureGenerator = {
    BASE: ['sandstone', 'stone', 'andesite', 'granite', 'diorite'],
    DIRS: [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]],
    generate: function (piece, w) {
      var b = piece.box, x = b.minX, z = b.minZ, y = w.top(x, z), self = this;
      function liq(n) { return n === 'water' || n === 'lava'; }
      function air(n) { return n === 'air' || n === 'cave_air' || n === 'void_air'; }
      for (; y > w.bottomY; y--) {
        var cur = w.get(x, y, z), below = w.get(x, y - 1, z);
        if (self.BASE.indexOf(below) < 0) continue;
        var fill = !air(cur) && !liq(cur) ? cur : 'sand';
        for (var i = 0; i < 6; i++) {
          var d = self.DIRS[i], nx = x + d[0], ny = y + d[1], nz = z + d[2], nb = w.get(nx, ny, nz);
          if (air(nb) || liq(nb)) {
            var nbb = w.get(nx, ny - 1, nz);
            w.set(nx, ny, nz, ((air(nbb) || liq(nbb)) && i !== 1) ? below : fill);
          }
        }
        piece.box = { minX: x, minY: y, minZ: z, maxX: x, maxY: y, maxZ: z };
        return [x, y, z];
      }
      return null;
    }
  };
  // SwampHutGenerator layout (#11756; .decomp SwampHutGenerator.java): size 7x7x9, hPos 64; fills are [x1,y1,z1,x2,y2,z2,block], then single blocks.
  K.SwampHutGenerator = {
    WIDTH: 7, HEIGHT: 7, DEPTH: 9, H_POS: 64,
    FILLS: [[1, 1, 1, 5, 1, 7, 'spruce_planks'], [1, 4, 2, 5, 4, 7, 'spruce_planks'], [2, 1, 0, 4, 1, 0, 'spruce_planks'], [2, 2, 2, 3, 3, 2, 'spruce_planks'],
      [1, 2, 3, 1, 3, 6, 'spruce_planks'], [5, 2, 3, 5, 3, 6, 'spruce_planks'], [2, 2, 7, 4, 3, 7, 'spruce_planks'],
      [1, 0, 2, 1, 3, 2, 'oak_log'], [5, 0, 2, 5, 3, 2, 'oak_log'], [1, 0, 7, 1, 3, 7, 'oak_log'], [5, 0, 7, 5, 3, 7, 'oak_log']],
    BLOCKS: [[2, 3, 2, 'oak_fence'], [3, 3, 7, 'oak_fence'], [1, 3, 4, 'air'], [5, 3, 4, 'air'], [5, 3, 5, 'air'], [1, 3, 5, 'potted_red_mushroom'],
      [3, 2, 6, 'crafting_table'], [4, 2, 6, 'cauldron'], [1, 2, 1, 'oak_fence'], [5, 2, 1, 'oak_fence']],
    WITCH_CAT_POS: [2, 2, 5], PILLARS: [[1, 2], [5, 2], [1, 7], [5, 7]]
  };
  // DesertTempleGenerator.generate (#11756; .decomp DesertTempleGenerator.java) as an ordered op list in piece-local coords:
  // ['fill', x1,y1,z1,x2,y2,z2, outlineBlock, insideBlock] (fillWithOutline), ['block', name, x,y,z], ['down', name, x,y,z] (fillDownwards),
  // ['chest', dirIndex, x,y,z] (addChest, per horizontal direction 0..3 = S,W,N,E, loot desert_pyramid). Stairs are 'sandstone_stairs[facing]'.
  K.DesertTempleGenerator = {
    WIDTH: 21, DEPTH: 21, HEIGHT: 15, H_POS: 64, LOOT: 'chests/desert_pyramid',
    ops: function () {
      var W = this.WIDTH, D = this.DEPTH, o = [], SS = 'sandstone', AIR = 'air', CUT = 'cut_sandstone', CH = 'chiseled_sandstone', OR = 'orange_terracotta';
      function F(a, b, c, d, e, f, g, h) { o.push(['fill', a, b, c, d, e, f, g, h]); }
      function B(n, x, y, z) { o.push(['block', n, x, y, z]); }
      var N = 'sandstone_stairs[north]', S = 'sandstone_stairs[south]', E = 'sandstone_stairs[east]', Wt = 'sandstone_stairs[west]', i, x, y, z;
      F(0, -4, 0, W - 1, 0, D - 1, SS, SS);
      for (i = 1; i <= 9; i++) { F(i, i, i, W - 1 - i, i, D - 1 - i, SS, SS); F(i + 1, i, i + 1, W - 2 - i, i, D - 2 - i, AIR, AIR); }
      for (x = 0; x < W; x++) for (z = 0; z < D; z++) o.push(['down', SS, x, -5, z]);
      F(0, 0, 0, 4, 9, 4, SS, AIR); F(1, 10, 1, 3, 10, 3, SS, SS);
      B(N, 2, 10, 0); B(S, 2, 10, 4); B(E, 0, 10, 2); B(Wt, 4, 10, 2);
      F(W - 5, 0, 0, W - 1, 9, 4, SS, AIR); F(W - 4, 10, 1, W - 2, 10, 3, SS, SS);
      B(N, W - 3, 10, 0); B(S, W - 3, 10, 4); B(E, W - 5, 10, 2); B(Wt, W - 1, 10, 2);
      F(8, 0, 0, 12, 4, 4, SS, AIR); F(9, 1, 0, 11, 3, 4, AIR, AIR);
      [[9, 1, 1], [9, 2, 1], [9, 3, 1], [10, 3, 1], [11, 3, 1], [11, 2, 1], [11, 1, 1]].forEach(function (p) { B(CUT, p[0], p[1], p[2]); });
      F(4, 1, 1, 8, 3, 3, SS, AIR); F(4, 1, 2, 8, 2, 2, AIR, AIR); F(12, 1, 1, 16, 3, 3, SS, AIR); F(12, 1, 2, 16, 2, 2, AIR, AIR);
      F(5, 4, 5, W - 6, 4, D - 6, SS, SS); F(9, 4, 9, 11, 4, 11, AIR, AIR);
      F(8, 1, 8, 8, 3, 8, CUT, CUT); F(12, 1, 8, 12, 3, 8, CUT, CUT); F(8, 1, 12, 8, 3, 12, CUT, CUT); F(12, 1, 12, 12, 3, 12, CUT, CUT);
      F(1, 1, 5, 4, 4, 11, SS, SS); F(W - 5, 1, 5, W - 2, 4, 11, SS, SS);
      F(6, 7, 9, 6, 7, 11, SS, SS); F(W - 7, 7, 9, W - 7, 7, 11, SS, SS);
      F(5, 5, 9, 5, 7, 11, CUT, CUT); F(W - 6, 5, 9, W - 6, 7, 11, CUT, CUT);
      B(AIR, 5, 5, 10); B(AIR, 5, 6, 10); B(AIR, 6, 6, 10); B(AIR, W - 6, 5, 10); B(AIR, W - 6, 6, 10); B(AIR, W - 7, 6, 10);
      F(2, 4, 4, 2, 6, 4, AIR, AIR); F(W - 3, 4, 4, W - 3, 6, 4, AIR, AIR);
      B(N, 2, 4, 5); B(N, 2, 3, 4); B(N, W - 3, 4, 5); B(N, W - 3, 3, 4);
      F(1, 1, 3, 2, 2, 3, SS, SS); F(W - 3, 1, 3, W - 2, 2, 3, SS, SS);
      B(SS, 1, 1, 2); B(SS, W - 2, 1, 2); B('sandstone_slab', 1, 2, 2); B('sandstone_slab', W - 2, 2, 2); B(Wt, 2, 1, 2); B(E, W - 3, 1, 2);
      F(4, 3, 5, 4, 3, 17, SS, SS); F(W - 5, 3, 5, W - 5, 3, 17, SS, SS);
      F(3, 1, 5, 4, 2, 16, AIR, AIR); F(W - 6, 1, 5, W - 5, 2, 16, AIR, AIR);
      for (i = 5; i <= 17; i += 2) { B(CUT, 4, 1, i); B(CH, 4, 2, i); B(CUT, W - 5, 1, i); B(CH, W - 5, 2, i); }
      [[10, 7], [10, 8], [9, 9], [11, 9], [8, 10], [12, 10], [7, 10], [13, 10], [9, 11], [11, 11], [10, 12], [10, 13]].forEach(function (p) { B(OR, p[0], 0, p[1]); });
      B('blue_terracotta', 10, 0, 10);
      // the wall crosses: column of [y, block] for x-edge (z 1..3) and for the z-edge (x-1..x+1)
      var COL = [[2, 'c', 'o', 'c'], [3, 'c', 'o', 'c'], [4, 'o', 'h', 'o'], [5, 'c', 'o', 'c'], [6, 'o', 'h', 'o'], [7, 'o', 'o', 'o'], [8, 'c', 'c', 'c']];
      function pick(k) { return k === 'c' ? CUT : k === 'o' ? OR : CH; }
      for (x = 0; x <= W - 1; x += W - 1) COL.forEach(function (r) { for (var k = 0; k < 3; k++) B(pick(r[1 + k]), x, r[0], 1 + k); });
      for (x = 2; x <= W - 3; x += W - 3 - 2) COL.forEach(function (r) { for (var k = 0; k < 3; k++) B(pick(r[1 + k]), x - 1 + k, r[0], 0); });
      F(8, 4, 0, 12, 6, 0, CUT, CUT); B(AIR, 8, 6, 0); B(AIR, 12, 6, 0); B(OR, 9, 5, 0); B(CH, 10, 5, 0); B(OR, 11, 5, 0);
      F(8, -14, 8, 12, -11, 12, CUT, CUT); F(8, -10, 8, 12, -10, 12, CH, CH); F(8, -9, 8, 12, -9, 12, CUT, CUT);
      F(8, -8, 8, 12, -1, 12, SS, SS); F(9, -11, 9, 11, -1, 11, AIR, AIR);
      B('stone_pressure_plate', 10, -11, 10); F(9, -13, 9, 11, -13, 11, 'tnt', AIR);
      B(AIR, 8, -11, 10); B(AIR, 8, -10, 10); B(CH, 7, -10, 10); B(CUT, 7, -11, 10);
      B(AIR, 12, -11, 10); B(AIR, 12, -10, 10); B(CH, 13, -10, 10); B(CUT, 13, -11, 10);
      B(AIR, 10, -11, 8); B(AIR, 10, -10, 8); B(CH, 10, -10, 7); B(CUT, 10, -11, 7);
      B(AIR, 10, -11, 12); B(AIR, 10, -10, 12); B(CH, 10, -10, 13); B(CUT, 10, -11, 13);
      // Direction.Type.HORIZONTAL order: north, east, south, west (getHorizontal 2,3,0,1); offsets x*2, z*2
      [[2, 0, -1], [3, 1, 0], [0, 0, 1], [1, -1, 0]].forEach(function (d) { o.push(['chest', d[0], 10 + d[1] * 2, -11, 10 + d[2] * 2]); });
      return o;
    },
    /** Apply the op list to a world adapter {set(x,y,z,name)}; boxes are clipped by `clip` ({minX..maxZ} in piece-local coords) or not at all. */
    apply: function (w, clip) {
      var ops = this.ops(), n = 0;
      function inClip(x, y, z) { return !clip || (x >= clip.minX && x <= clip.maxX && y >= clip.minY && y <= clip.maxY && z >= clip.minZ && z <= clip.maxZ); }
      ops.forEach(function (op) {
        var t = op[0], x, y, z;
        if (t === 'block') { if (inClip(op[2], op[3], op[4])) { w.set(op[2], op[3], op[4], op[1]); n++; } }
        else if (t === 'fill') {
          for (y = op[2]; y <= op[5]; y++) for (x = op[1]; x <= op[4]; x++) for (z = op[3]; z <= op[6]; z++) {
            if (!inClip(x, y, z)) continue;
            var edge = x === op[1] || x === op[4] || y === op[2] || y === op[5] || z === op[3] || z === op[6];
            w.set(x, y, z, edge ? op[7] : op[8]); n++;
          }
        } else if (t === 'down') { if (inClip(op[2], op[3], op[4])) { (w.down || w.set).call(w, op[2], op[3], op[4], op[1]); n++; } }
      });
      return n;
    }
  };
  // JungleTempleGenerator.generate (#11756; .decomp JungleTempleGenerator.java) as an ordered op list, piece-local coords:
  // ['rfill', x1..z2] (fillWithOutline with CobblestoneRandomizer: each block 40% mossy_cobblestone else cobblestone, drawn in y,x,z order incl. interior),
  // ['air', x1..z2] (fill), ['block', name, x,y,z], ['dispenser', trapName, facing, x,y,z, loot], ['chest', which, x,y,z, loot].
  K.JungleTempleGenerator = {
    WIDTH: 12, HEIGHT: 10, DEPTH: 15, H_POS: 64, LOOT: 'chests/jungle_temple', LOOT_TRAP: 'chests/jungle_temple_dispenser',
    ops: function () {
      var o = [], i, j, k, MS = 'mossy_cobblestone', C = 'cobblestone', ST = 'cobblestone_stairs';
      function R(a, b, c, d, e, f) { o.push(['rfill', a, b, c, d, e, f]); }
      function A(a, b, c, d, e, f) { o.push(['air', a, b, c, d, e, f]); }
      function B(n, x, y, z) { o.push(['block', n, x, y, z]); }
      var E = ST + '[east]', Wt = ST + '[west]', S = ST + '[south]', N = ST + '[north]';
      var HOOK = function (d) { return 'tripwire_hook[facing=' + d + ',attached=true]'; };
      var TWEW = 'tripwire[east=true,west=true,attached=true]', TWNS = 'tripwire[north=true,south=true,attached=true]';
      var RNS = 'redstone_wire[north=side,south=side]';
      R(0, -4, 0, 11, 0, 14); R(2, 1, 2, 9, 2, 2); R(2, 1, 12, 9, 2, 12); R(2, 1, 3, 2, 2, 11); R(9, 1, 3, 9, 2, 11);
      R(1, 3, 1, 10, 6, 1); R(1, 3, 13, 10, 6, 13); R(1, 3, 2, 1, 6, 12); R(10, 3, 2, 10, 6, 12); R(2, 3, 2, 9, 3, 12);
      R(2, 6, 2, 9, 6, 12); R(3, 7, 3, 8, 7, 11); R(4, 8, 4, 7, 8, 10);
      A(3, 1, 3, 8, 2, 11); A(4, 3, 6, 7, 3, 9); A(2, 4, 2, 9, 5, 12); A(4, 6, 5, 7, 6, 9); A(5, 7, 6, 6, 7, 8);
      A(5, 1, 2, 6, 2, 2); A(5, 2, 12, 6, 2, 12); A(5, 5, 1, 6, 5, 1); A(5, 5, 13, 6, 5, 13);
      B('air', 1, 5, 5); B('air', 10, 5, 5); B('air', 1, 5, 9); B('air', 10, 5, 9);
      for (i = 0; i <= 14; i += 14) { R(2, 4, i, 2, 5, i); R(4, 4, i, 4, 5, i); R(7, 4, i, 7, 5, i); R(9, 4, i, 9, 5, i); }
      R(5, 6, 0, 6, 6, 0);
      for (i = 0; i <= 11; i += 11) { for (j = 2; j <= 12; j += 2) R(i, 4, j, i, 5, j); R(i, 6, 5, i, 6, 5); R(i, 6, 9, i, 6, 9); }
      R(2, 7, 2, 2, 9, 2); R(9, 7, 2, 9, 9, 2); R(2, 7, 12, 2, 9, 12); R(9, 7, 12, 9, 9, 12);
      R(4, 9, 4, 4, 9, 4); R(7, 9, 4, 7, 9, 4); R(4, 9, 10, 4, 9, 10); R(7, 9, 10, 7, 9, 10); R(5, 9, 7, 6, 9, 7);
      B(N, 5, 9, 6); B(N, 6, 9, 6); B(S, 5, 9, 8); B(S, 6, 9, 8);
      B(N, 4, 0, 0); B(N, 5, 0, 0); B(N, 6, 0, 0); B(N, 7, 0, 0);
      B(N, 4, 1, 8); B(N, 4, 2, 9); B(N, 4, 3, 10); B(N, 7, 1, 8); B(N, 7, 2, 9); B(N, 7, 3, 10);
      R(4, 1, 9, 4, 1, 9); R(7, 1, 9, 7, 1, 9); R(4, 1, 10, 7, 2, 10); R(5, 4, 5, 6, 4, 5);
      B(E, 4, 4, 5); B(Wt, 7, 4, 5);
      for (k = 0; k < 4; k++) { B(S, 5, 0 - k, 6 + k); B(S, 6, 0 - k, 6 + k); A(5, 0 - k, 7 + k, 6, 0 - k, 9 + k); }
      A(1, -3, 12, 10, -1, 13); A(1, -3, 1, 3, -1, 13); A(1, -3, 1, 9, -1, 5);
      for (k = 1; k <= 13; k += 2) R(1, -3, k, 1, -2, k);
      for (k = 2; k <= 12; k += 2) R(1, -1, k, 3, -1, k);
      R(2, -2, 1, 5, -2, 1); R(7, -2, 1, 9, -2, 1); R(6, -3, 1, 6, -3, 1); R(6, -1, 1, 6, -1, 1);
      B(HOOK('east'), 1, -3, 8); B(HOOK('west'), 4, -3, 8); B(TWEW, 2, -3, 8); B(TWEW, 3, -3, 8);
      for (k = 7; k >= 2; k--) B(RNS, 5, -3, k);
      B('redstone_wire[north=side,west=side]', 5, -3, 1); B('redstone_wire[east=side,west=side]', 4, -3, 1); B(C, 3, -3, 1);
      o.push(['dispenser', 'trap1', 'north', 3, -2, 1, this.LOOT_TRAP]);
      B('vine[south=true]', 3, -2, 2);
      B(HOOK('north'), 7, -3, 1); B(HOOK('south'), 7, -3, 5); B(TWNS, 7, -3, 2); B(TWNS, 7, -3, 3); B(TWNS, 7, -3, 4);
      B('redstone_wire[east=side,west=side]', 8, -3, 6); B('redstone_wire[west=side,south=side]', 9, -3, 6);
      B('redstone_wire[north=side,south=none]', 9, -3, 5); B(C, 9, -3, 4); B(RNS, 9, -2, 4);
      o.push(['dispenser', 'trap2', 'west', 9, -2, 3, this.LOOT_TRAP]);
      B('vine[east=true]', 8, -1, 3); B('vine[east=true]', 8, -2, 3);
      o.push(['chest', 'main', 8, -3, 3, this.LOOT]);
      B(C, 9, -3, 2); B(C, 8, -3, 1); B(C, 4, -3, 5); B(C, 5, -2, 5); B(C, 5, -1, 5); B(C, 6, -3, 5); B(C, 7, -2, 5); B(C, 7, -1, 5); B(C, 8, -3, 5);
      R(9, -1, 1, 9, -1, 5); A(8, -3, 8, 10, -1, 10);
      B('chiseled_stone_bricks', 8, -2, 11); B('chiseled_stone_bricks', 9, -2, 11); B('chiseled_stone_bricks', 10, -2, 11);
      for (k = 8; k <= 10; k++) B('lever[facing=north,face=wall]', k, -2, 12);
      R(8, -3, 8, 8, -3, 10); R(10, -3, 8, 10, -3, 10);
      B(C, 10, -2, 9); B(RNS, 8, -2, 9); B(RNS, 8, -2, 10);
      B('redstone_wire[north=side,south=side,east=side,west=side]', 10, -1, 9);
      B('sticky_piston[facing=up]', 9, -2, 8); B('sticky_piston[facing=west]', 10, -2, 8); B('sticky_piston[facing=west]', 10, -1, 8);
      B('repeater[facing=north]', 10, -2, 10);
      o.push(['chest', 'hidden', 9, -3, 10, this.LOOT]);
      return o;
    },
    /** Apply ops with a Random-like `rnd.nextFloat()`; w = {set(x,y,z,name)}; returns {placed, dispensers, chests}. */
    apply: function (w, rnd) {
      var res = { placed: 0, dispensers: [], chests: [] };
      this.ops().forEach(function (op) {
        var t = op[0], x, y, z;
        if (t === 'block') { w.set(op[2], op[3], op[4], op[1]); res.placed++; }
        else if (t === 'air') { for (y = op[2]; y <= op[5]; y++) for (x = op[1]; x <= op[4]; x++) for (z = op[3]; z <= op[6]; z++) { w.set(x, y, z, 'air'); res.placed++; } }
        else if (t === 'rfill') { for (y = op[2]; y <= op[5]; y++) for (x = op[1]; x <= op[4]; x++) for (z = op[3]; z <= op[6]; z++) { w.set(x, y, z, rnd.nextFloat() < 0.4 ? 'mossy_cobblestone' : 'cobblestone'); res.placed++; } }
        else if (t === 'dispenser') { res.dispensers.push(op.slice(1)); if (w.dispenser) w.dispenser(op[3], op[4], op[5], op[2], op[6]); }
        else if (t === 'chest') { res.chests.push(op.slice(1)); if (w.chest) w.chest(op[2], op[3], op[4], op[5]); }
      });
      return res;
    }
  };
  // SwampHutGenerator.generate as ops (#11756): ['fill',x1,y1,z1,x2,y2,z2,name] / ['block',name,x,y,z] / ['down',name,x,y,z]; then the witch+cat at WITCH_CAT_POS.
  K.SwampHutGenerator.ops = function () {
    var o = [], i, j, st = function (f, sh) { return 'spruce_stairs[facing=' + f + (sh ? ',shape=' + sh : '') + ']'; };
    this.FILLS.forEach(function (f) { o.push(['fill', f[0], f[1], f[2], f[3], f[4], f[5], f[6]]); });
    this.BLOCKS.forEach(function (b) { o.push(['block', b[3], b[0], b[1], b[2]]); });
    o.push(['fill', 0, 4, 1, 6, 4, 1, st('north')]); o.push(['fill', 0, 4, 2, 0, 4, 7, st('east')]);
    o.push(['fill', 6, 4, 2, 6, 4, 7, st('west')]); o.push(['fill', 0, 4, 8, 6, 4, 8, st('south')]);
    o.push(['block', st('north', 'outer_right'), 0, 4, 1]); o.push(['block', st('north', 'outer_left'), 6, 4, 1]);
    o.push(['block', st('south', 'outer_left'), 0, 4, 8]); o.push(['block', st('south', 'outer_right'), 6, 4, 8]);
    for (j = 2; j <= 7; j += 5) for (i = 1; i <= 5; i += 4) o.push(['down', 'oak_log', i, -1, j]);
    return o;
  };
  K.SwampHutGenerator.apply = function (w) {
    var n = 0;
    this.ops().forEach(function (op) {
      var x, y, z;
      if (op[0] === 'fill') { for (y = op[2]; y <= op[5]; y++) for (x = op[1]; x <= op[4]; x++) for (z = op[3]; z <= op[6]; z++) { w.set(x, y, z, op[7]); n++; } }
      else if (op[0] === 'block') { w.set(op[2], op[3], op[4], op[1]); n++; }
      else w.down(op[1], op[2], op[3], op[4]);
    });
    return n;
  };
  // OceanRuinGenerator (#11756; .decomp OceanRuinGenerator.java): template tables, addPieces (rnd: nextFloat(), nextInt(n)) and the floor search method_14829.
  function ruinNames(p, n) { var a = []; for (var i = 1; i <= n; i++) a.push('underwater_ruin/' + p + '_' + i); return a; }
  function bigNames(p, ids) { return ids.map(function (i) { return 'underwater_ruin/big_' + p + '_' + i; }); }
  K.OceanRuinGenerator = {
    WARM: ruinNames('warm', 8), BRICK: ruinNames('brick', 8), CRACKED: ruinNames('cracked', 8), MOSSY: ruinNames('mossy', 8),
    BIG_BRICK: bigNames('brick', [1, 2, 3, 8]), BIG_MOSSY: bigNames('mossy', [1, 2, 3, 8]), BIG_CRACKED: bigNames('cracked', [1, 2, 3, 8]), BIG_WARM: bigNames('warm', [4, 5, 6, 7]),
    nextInt: function (r, lo, hi) { return lo >= hi ? lo : r.nextInt(hi - lo + 1) + lo; },
    // BlockRotation values in enum order; Structure.transformAround (no mirror, pivot origin) of an offset.
    ROT: ['none', 'clockwise_90', 'clockwise_180', 'counterclockwise_90'],
    rotate: function (rot, x, z) { return rot === 'clockwise_90' ? [-z, x] : rot === 'clockwise_180' ? [-x, -z] : rot === 'counterclockwise_90' ? [z, -x] : [x, z]; },
    roomPositions: function (r, p) {
      var N = this.nextInt.bind(this, r), a = [];
      function add(dx, dz) { a.push([p[0] + dx, p[1], p[2] + dz]); }
      add(-16 + N(1, 8), 16 + N(1, 7)); add(-16 + N(1, 8), N(1, 7)); add(-16 + N(1, 8), -16 + N(4, 8));
      add(N(1, 7), 16 + N(1, 7)); add(N(1, 7), -16 + N(4, 6));
      add(16 + N(1, 7), 16 + N(3, 8)); add(16 + N(1, 7), N(1, 7)); add(16 + N(1, 7), -16 + N(4, 8));
      return a;
    },
    piece: function (h, name, pos, rot, integrity, biome, large) { h.addPiece({ type: 'ocean_ruin', template: name, pos: pos, rotation: rot, integrity: integrity, biomeType: biome, large: large, box: { minX: pos[0], minY: pos[1], minZ: pos[2], maxX: pos[0], maxY: pos[1], maxZ: pos[2] } }); },
    one: function (pos, rot, h, r, cfg, large, integ) {
      if (cfg.biomeType === 'cold') {
        var b = large ? this.BIG_BRICK : this.BRICK, c = large ? this.BIG_CRACKED : this.CRACKED, m = large ? this.BIG_MOSSY : this.MOSSY, i = r.nextInt(b.length);
        this.piece(h, b[i], pos, rot, integ, 'cold', large); this.piece(h, c[i], pos, rot, 0.7, 'cold', large); this.piece(h, m[i], pos, rot, 0.5, 'cold', large);
      } else { var l = large ? this.BIG_WARM : this.WARM; this.piece(h, l[r.nextInt(l.length)], pos, rot, integ, 'warm', large); }
    },
    addPieces: function (pos, rot, h, r, cfg) {
      var large = r.nextFloat() <= cfg.largeProbability, self = this;
      this.one(pos, rot, h, r, cfg, large, large ? 0.9 : 0.8);
      if (large && r.nextFloat() <= cfg.clusterProbability) {
        var o = [pos[0], 90, pos[2]], d = this.rotate(rot, 15, 15), e = [o[0] + d[0], o[1], o[2] + d[1]];
        var lo = [Math.min(o[0], e[0]), o[1], Math.min(o[2], e[2])], rooms = this.roomPositions(r, lo), n = this.nextInt(r, 4, 8);
        var bx0 = Math.min(o[0], e[0]), bx1 = Math.max(o[0], e[0]), bz0 = Math.min(o[2], e[2]), bz1 = Math.max(o[2], e[2]);
        for (var k = 0; k < n; k++) {
          if (!rooms.length) continue;
          var rp = rooms.splice(r.nextInt(rooms.length), 1)[0], rr = self.ROT[r.nextInt(4)], t = self.rotate(rr, 5, 6);
          var cx0 = Math.min(rp[0], rp[0] + t[0]), cx1 = Math.max(rp[0], rp[0] + t[0]), cz0 = Math.min(rp[2], rp[2] + t[1]), cz1 = Math.max(rp[2], rp[2] + t[1]);
          if (!(cx1 >= bx0 && cx0 <= bx1 && rp[1] >= o[1] && rp[1] <= o[1] && cz1 >= bz0 && cz0 <= bz1)) self.one(rp, rr, h, r, cfg, false, 0.8);
        }
      }
    },
    // method_14829: w = {bottomY, get(x,y,z)->{air,water,ice(BlockTags.field_15467)} flags via w.soft(x,y,z)}. Returns the Y the ruin is placed at.
    floorY: function (pos, end, w) {
      var y0 = pos[1], low = 512, ref = y0 - 1, cnt = 0, x, z, y;
      for (x = Math.min(pos[0], end[0]); x <= Math.max(pos[0], end[0]); x++) for (z = Math.min(pos[2], end[2]); z <= Math.max(pos[2], end[2]); z++) {
        y = pos[1] - 1; while (w.soft(x, y, z) && y > w.bottomY + 1) y--;
        low = Math.min(low, y); if (y < ref - 2) cnt++;
      }
      var dx = Math.abs(pos[0] - end[0]);
      return (ref - low > 2 && cnt > dx - 2) ? low + 1 : y0;
    }
  };
  // PostPlacementProcessor.EMPTY / StructureContext (#11756; .decomp PostPlacementProcessor.java, StructureContext.java).
  K.PostPlacementProcessor = { EMPTY: { afterPlace: function () {} }, of: function (fn) { return { afterPlace: fn }; } };
  K.StructureContext = function (resources, registries, structureManager) { return { resourceManager: resources, registryManager: registries, structureManager: structureManager }; };
  K.StructureContext.from = function (server) { return K.StructureContext(server.resourceManager, server.registryManager, server.structureManager); };
  // BastionRemnantGenerator (#11756; .decomp BastionRemnantGenerator.java): the bastion/starts pool + init() registering the five data classes.
  K.BastionRemnantGenerator = {
    STRUCTURE_POOL: { name: 'bastion/starts', fallback: 'empty', projection: 'rigid', elements: ['bastion/units/air_base', 'bastion/hoglin_stable/air_base', 'bastion/treasure/big_air_full', 'bastion/bridge/starting_pieces/entrance_base'].map(function (l) { return ['single', l, 'bastion_generic_degradation', 1]; }) },
    DATA_CLASSES: ['BastionUnitsData', 'HoglinStableData', 'BastionTreasureData', 'BastionBridgeData', 'BastionData'],
    init: function () { var r = []; K.BastionRemnantGenerator.DATA_CLASSES.forEach(function (c) { r = r.concat(K.poolsOf(c)); }); return r; }
  };
  // OceanMonumentGenerator / WoodlandMansionGenerator (#11756; .decomp OceanMonumentGenerator.java:29-39,1293-1297). The room classes are NOT
  // ported (see 04w_struct_rest.js); only the facts the shell uses: the 58x23x58 base box, its materials and the registered structure ids.
  K.OceanMonumentGenerator = { STRUCTURE: 'monument', WIDTH: 58, HEIGHT: 23, DEPTH: 58, BASE_LINE: 39, MATERIALS: ['prismarine', 'prismarine_bricks', 'dark_prismarine', 'sea_lantern'], partial: true };
  K.WoodlandMansionGenerator = { STRUCTURE: 'mansion', FLOORS: 3, partial: true };
  // MathHelper.hashCode(x,y,z) (.decomp MathHelper.java:369): 64-bit long math, returned as BigInt.
  K.hashCode3 = function (x, y, z) {
    var a = BigInt(Math.imul(x, 3129871)) ^ (BigInt.asIntN(64, BigInt(z) * 116129781n)) ^ BigInt(y);
    a = BigInt.asIntN(64, a * a * 42317861n + a * 11n);
    return a >> 16n;
  };
  // StructurePlacementData (#11756; .decomp StructurePlacementData.java): the fluent placement settings. makeRandom(seed) builds a Java Random.
  K.StructurePlacementData = function () {
    var d = { mirror: 'none', rotation: 'none', position: [0, 0, 0], ignoreEntities: false, boundingBox: null, placeFluids: true, random: null, field_15575: 0, processors: [], updateNeighbors: false, initializeMobs: false };
    d.copy = function () { var c = K.StructurePlacementData(); ['mirror', 'rotation', 'position', 'ignoreEntities', 'boundingBox', 'placeFluids', 'random', 'field_15575', 'updateNeighbors', 'initializeMobs'].forEach(function (k) { c[k] = d[k]; }); c.processors = d.processors.slice(); return c; };
    ['mirror', 'rotation', 'position', 'ignoreEntities', 'boundingBox', 'random', 'placeFluids', 'updateNeighbors', 'initializeMobs'].forEach(function (k) {
      d['set' + k.charAt(0).toUpperCase() + k.slice(1)] = function (v) { d[k] = v; return d; };
    });
    d.clearProcessors = function () { d.processors.length = 0; return d; };
    d.addProcessor = function (p) { d.processors.push(p); return d; };
    d.removeProcessor = function (p) { var i = d.processors.indexOf(p); if (i >= 0) d.processors.splice(i, 1); return d; };
    d.getRandom = function (pos, makeRandom) {
      if (d.random) return d.random;
      return makeRandom(pos ? K.hashCode3(pos[0], pos[1], pos[2]) : BigInt(Date.now()));
    };
    d.getRandomBlockInfos = function (palettes, pos, makeRandom) {
      if (!palettes.length) throw new Error('No palettes');
      return palettes[d.getRandom(pos, makeRandom).nextInt(palettes.length)];
    };
    return d;
  };
  // StructureGeneratorFactory (#11756; .decomp StructureGeneratorFactory.java): simple(), checkForBiomeOnTop(), Context helpers.
  K.StructureGeneratorFactory = {
    simple: function (pred, gen) { return function (ctx) { return pred(ctx) ? gen : null; }; },
    checkForBiomeOnTop: function (type) { return function (ctx) { return K.StructureGeneratorFactory.isBiomeValid(ctx, type); }; },
    isBiomeValid: function (c, type) {
      var x = c.chunkPos.centerX, z = c.chunkPos.centerZ, y = c.chunkGenerator.getHeightInGround(x, z, type, c.world);
      return c.validBiome(c.chunkGenerator.getBiomeForNoiseGen(x >> 2, y >> 2, z >> 2));
    },
    getCornerHeights: function (c, x, dx, z, dz) {
      var g = c.chunkGenerator, t = 'WORLD_SURFACE_WG';
      return [g.getHeightInGround(x, z, t, c.world), g.getHeightInGround(x, z + dz, t, c.world), g.getHeightInGround(x + dx, z, t, c.world), g.getHeightInGround(x + dx, z + dz, t, c.world)];
    },
    getMinCornerHeight: function (c, dx, dz) {
      var h = K.StructureGeneratorFactory.getCornerHeights(c, c.chunkPos.startX, dx, c.chunkPos.startZ, dz);
      return Math.min(Math.min(h[0], h[1]), Math.min(h[2], h[3]));
    }
  };
  // StructureSet (#11756; .decomp StructureSet.java): record {structures:[{structure,weight}], placement}; createEntry; WeightedEntry.matches.
  K.StructureSet = {
    createEntry: function (structure, weight) { return { structure: structure, weight: weight === undefined ? 1 : weight, matches: function (pred) { return (structure.biomes || []).some(pred); } }; },
    make: function (structuresOrOne, placement) {
      var list = Array.isArray(structuresOrOne) ? structuresOrOne : [K.StructureSet.createEntry(structuresOrOne, 1)];
      return { structures: list, placement: placement };
    }
  };
  // PoolStructurePiece (#11756; .decomp PoolStructurePiece.java): the jigsaw piece's state, translate() and junction list.
  K.PoolStructurePiece = function (manager, poolElement, pos, groundLevelDelta, rotation, box) {
    var p = { type: 'jigsaw', manager: manager, poolElement: poolElement, pos: pos.slice(), groundLevelDelta: groundLevelDelta, rotation: rotation, box: box, junctions: [] };
    p.addJunction = function (j) { p.junctions.push(j); };
    p.translate = function (dx, dy, dz) {
      p.box = { minX: p.box.minX + dx, minY: p.box.minY + dy, minZ: p.box.minZ + dz, maxX: p.box.maxX + dx, maxY: p.box.maxY + dy, maxZ: p.box.maxZ + dz };
      p.pos = [p.pos[0] + dx, p.pos[1] + dy, p.pos[2] + dz];
    };
    p.toString = function () { return '<PoolStructurePiece | [' + p.pos.join(', ') + '] | ' + p.rotation + ' | ' + p.poolElement + '>'; };
    return p;
  };
  // StructureManager (#11756; .decomp StructureManager.java): the cache of loaded templates. No filesystem on file://, so the
  // generated-dir and resource lookups are injected: loadFile(id)/loadResource(id) -> structure|null. Cache stores Optional as {v}.
  K.StructureManager = function (loadFile, loadResource) {
    var cache = new Map(), m = { loadFile: loadFile, loadResource: loadResource };
    m.getStructure = function (id) {
      if (!cache.has(id)) { var s = m.loadFile ? m.loadFile(id) : null; if (!s) s = m.loadResource ? m.loadResource(id) : null; cache.set(id, { v: s || null }); }
      return cache.get(id).v;
    };
    m.getStructureOrBlank = function (id) {
      var s = m.getStructure(id);
      if (s) return s;
      s = { blank: true }; cache.set(id, { v: s }); return s;
    };
    m.setResourceManager = function (loadResource) { m.loadResource = loadResource; cache.clear(); };
    m.unloadStructure = function (id) { cache['delete'](id); };
    m.saveStructure = function (id, write) { var e = cache.get(id); if (!e || !e.v) return false; return write ? write(id, e.v) !== false : true; };
    return m;
  };
})(MCL);
