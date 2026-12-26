// 04t_jigsaw.js — the template writer and the jigsaw assembler (PLAN W15, D-187).
// #14028 cites: StructurePoolElement, StructurePoolElementType, SinglePoolElement, EmptyPoolElement, FeaturePoolElement, ListPoolElement (the `*_pool_element` kinds in the pool compiler), StructurePools (04w3_structure_pools.js data), StructureProcessor, StructureProcessorType, StructureProcessorList, StructureProcessorLists (processorsOf), StructureProcessorRule, RuleStructureProcessor, BlockRotStructureProcessor, JigsawReplacementStructureProcessor, ProtectedBlocksStructureProcessor (compileProcessor).
// Runs on: main thread AND workers. No DOM.
//
// PLAN W15 is one stage with six bullets, and this file is the last five of them — the first,
// `tools/nbt.mjs` plus the re-encoding, is a build stage (D-186):
//
//   * `structure_void` handled as "LEAVE WHAT IS THERE", never as air
//   * `legacy_single_pool_element` writes air, plain `single_pool_element` does not
//   * `palettes` (plural) chosen per placement, seeded from the piece position
//   * the processor types and predicate types
//   * the jigsaw matcher: for each connector, weighted-shuffle candidate elements, try each
//     rotation, match `name`/`target` pairs, respect `aligned` vs `rollable`, translate so the
//     mating connector sits in front, reject on bounding-box intersection, recurse to the depth
//     budget (`size`: villages 6, outposts 7), then fall back to the terminator pool
//   * unconnected jigsaws replaced by their `final_state`
//
// ── ⚠ THE TWO THAT LOOK LIKE DETAILS AND ARE NOT ───────────────────────────────────────────
//
// `structure_void` is the reason a village house does not come with a cube of air around it.
// Every template is a solid box of `size`, and the parts of that box which are not the building
// are `minecraft:structure_void` — a marker meaning *skip this cell entirely*. Treating it as
// air (which is what a naive palette walk does, since it is a block like any other) hollows out
// a 13x13x13 cube around every house and leaves the village standing in a grid of pits.
//
// `legacy_single_pool_element` vs `single_pool_element` differ in exactly one thing, and it is
// AIR. ⚠ **AND THIS FILE HAD IT THE WRONG WAY ROUND UNTIL D-216.** The LEGACY form is the one
// that does NOT write air — vanilla's `LegacySinglePoolElement.getSettings` pops
// `BlockIgnoreProcessor.STRUCTURE_BLOCK` and adds `STRUCTURE_AND_AIR`, so an air cell in a
// legacy template never reaches the world; the plain form keeps only the structure-block filter
// and writes its air. 601 of the 836 pool elements are legacy and 176 are plain, and every one
// of the plain ones is a BASTION piece — `single_pool_element` appears in 60 `template_pool`
// files and all 60 are under `bastion/` — so in an overworld generator this rule is entirely
// about villages and the pillager outpost.
//
// ⚠ THE PROOF IS THE REAL GAME, NOT A READING OF THE TWO NAMES (D-216, on D-199's referee).
// `village/snowy/streets/straight_02` is 16x2x16: layer 0 is 48 `dirt_path` and **208 AIR**,
// layer 1 is 253 AIR. In the golden 1.18.2 world at seed 1337 the snowy village at chunk
// (-503, 92) lays that road across a slope — 73 path cells stepping 93 -> 94 -> 95 with the
// ground — and the surface on both shoulders is intact `grass_block` AT THE SAME Y AS THE ROAD.
// If the legacy form wrote its air, every shoulder would sit one block lower than the road it
// flanks, everywhere, in every village in the game. It does not, anywhere. What the inverted
// rule cost MC-Lite is measured in D-216: a street tile wrote air over the surface block a
// house was standing on.
//
// ── ⚠ WHAT IS NOT VANILLA HERE, AND IT IS THE SAME DEVIATION AS D-141 AND D-185 ────────────
//
// Vanilla's `random_block_match` processor rule draws from a `Random` seeded per PIECE and
// consumes it in block order, so the twentieth cobblestone's mossiness depends on how many
// cobblestones came before it. A piece spans several chunks and `write` is entered once per
// target chunk, so a sequential draw answers differently in each pass and would moss half a wall.
// Every processor decision here is therefore a PURE HASH of the world position and the piece's
// own seed. The DISTRIBUTION is vanilla's — 20% of cobblestone becomes mossy where the rule says
// 0.2 — and the particular blocks are not.

(function (NS) {
  'use strict';

  var CFG = NS.CFG;
  var MINY = CFG.WORLD_MIN_Y;
  var H = CFG.CHUNK_H;

  var JG = NS.Jigsaw = { ready: false, G: null, pools: null, procs: null, stats0: null };

  var T = null, WG = null, ST = null;

  // ── directions ────────────────────────────────────────────────────────────────────────────
  // 0 north(-z) 1 east(+x) 2 south(+z) 3 west(-x) 4 up 5 down. The first four rotate; the last
  // two do not, which is the whole of "rotation is around Y".
  var DIR = { north: 0, east: 1, south: 2, west: 3, up: 4, down: 5 };
  var DIRNAME = ['north', 'east', 'south', 'west', 'up', 'down'];
  var DX = [0, 1, 0, -1, 0, 0], DY = [0, 0, 0, 0, 1, -1], DZ = [-1, 0, 1, 0, 0, 0];
  var OPPOSITE = [2, 3, 0, 1, 5, 4];
  JG.DIR = DIR; JG.DX = DX; JG.DY = DY; JG.DZ = DZ; JG.OPPOSITE = OPPOSITE;
  /** Rotate a direction r quarter-turns clockwise about Y. Up and down are fixed points. */
  function rotDir(d, r) { return d >= 4 ? d : ((d + r) & 3); }
  JG.rotDir = rotDir;

  // ── ROTATING A BLOCK STATE ────────────────────────────────────────────────────────────────
  //
  // ⚠ IT IS A TABLE, AND IT HAD TO BE, AND THE REASON IS WORTH THE PARAGRAPH (D-187). The first
  // version rotated states here, at runtime, by editing properties through `States.withProp`.
  // It measured as working — four turns returned the original state for all 1,075 entries — and
  // it was rotating almost nothing, because the packed placement table carries SIX property
  // names (`facing`, `axis`, `half`, `type`, `face`, `waterlogged`; D-157 put them there for the
  // block-placement path) and a template rotates by six DIFFERENT ones. `rotation` on a sign,
  // `orientation` on a jigsaw block, a rail's `shape` and the four side flags of every fence,
  // wall and pane are not in the engine at all, so `withProp` returned the state unchanged and
  // the four-turn test passed on a function that was a no-op for them. A test that cannot see
  // the difference between "rotated correctly" and "not rotated" is exactly the shape §24 warns
  // about.
  //
  // So the rotation is computed in `tools/pack-structures.mjs`, where `block-constants.json`
  // knows every property of every block, and shipped as one palette-index-to-palette-index
  // table. `pack-structures` refuses to write a blob unless four turns is the identity for every
  // entry, and `jigsawcheck` §2 re-derives the rotated STATE from the source NBT and compares.
  var ROT_FACE = null;                 // [4][paletteIndex] -> REAL state
  var ROT_PAL = null;                  // [4][paletteIndex] -> palette index

  // ── the hash every per-block decision uses (D-185's rule, one level up) ────────────────────
  function hash4(s, x, y, z) {
    var a = (s ^ (x * 0x9E3779B1) ^ (y * 0x85EBCA77) ^ (z * 0xC2B2AE3D)) | 0;
    a = (a ^ (a >>> 16)) | 0; a = Math.imul(a, 0x7FEB352D) | 0;
    a = (a ^ (a >>> 15)) | 0; a = Math.imul(a, 0x846CA68B) | 0;
    return (a ^ (a >>> 16)) >>> 0;
  }
  JG.hash4 = hash4;
  var HASH1 = 2.3283064365386963e-10;                     // 1 / 2^32
  JG.HASH1 = HASH1;

  // net/minecraft/structure/rule (#11759): RuleTest / RuleTestType (AlwaysTrueRuleTest, BlockMatchRuleTest, BlockStateMatchRuleTest,
  // RandomBlockMatchRuleTest, RandomBlockStateMatchRuleTest, TagMatchRuleTest) and PosRuleTest / PosRuleTestType (AlwaysTruePosRuleTest,
  // AxisAlignedLinearPosRuleTest, LinearPosRuleTest) are all compilePredicate() below, keyed by predicate_type.
  // ── PROCESSORS ────────────────────────────────────────────────────────────────────────────
  //
  // ⚠ THREE PROCESSOR TYPES AND SIX PREDICATE TYPES, NOT PLAN's "10 AND 8". PLAN W15 counts
  // vanilla's whole registry; the 33 `processor_list` files the overworld can reach use
  // `rule` (29), `block_rot` (4) and `protected_blocks` (3), over `always_true` (132),
  // `random_block_match` (104), `block_match` (33), `blockstate_match` (8), `tag_match` (5) and
  // `axis_aligned_linear_pos` (1). The counts are asserted in `jigsawcheck` §3 against the files
  // themselves, and an unknown type THROWS rather than being skipped: a processor that silently
  // does nothing is a village that quietly loses its cobwebs.
  function compilePredicate(p, what) {
    if (!p) return function () { return true; };
    var t = String(p.predicate_type || '').replace('minecraft:', '');
    if (t === 'always_true') return function () { return true; };
    if (t === 'block_match') {
      var want = String(p.block).replace('minecraft:', '');
      return function (ctx) { return ctx.name === want; };
    }
    if (t === 'blockstate_match') {
      var st = WG.stateOf(p.block_state);
      return function (ctx) { return ctx.state === st; };
    }
    if (t === 'random_block_match') {
      var wantB = String(p.block).replace('minecraft:', ''), pr = +p.probability;
      return function (ctx) { return ctx.name === wantB && (hash4(ctx.seed ^ 0x5CA1AB1E, ctx.x, ctx.y, ctx.z) * HASH1) < pr; };
    }
    if (t === 'random_blockstate_match') {
      var wantS = WG.stateOf(p.block_state), pr2 = +p.probability;
      return function (ctx) { return ctx.state === wantS && (hash4(ctx.seed ^ 0x5CA1AB1E, ctx.x, ctx.y, ctx.z) * HASH1) < pr2; };
    }
    if (t === 'tag_match') {
      // ⚠ ONE TAG, `minecraft:doors`, AND IT IS WHAT MAKES A ZOMBIE VILLAGE A RUIN. Five of the
      // 33 processor lists carry the single rule "anything in `doors` becomes air". The tag's
      // members are packed into the structure blob (D-187) — narrow on purpose; PLAN G1 owns the
      // general substrate — and are folded here into a flag per BLOCK index, so the test in the
      // write loop is one array read.
      var members = T.blockTag(p.tag);
      if (!members) throw new Error('jigsaw: no block tag ' + p.tag + ' in the blob, for ' + what);
      var R = NS.Reg;
      var flag = new Uint8Array(R.blockCount);
      for (var m = 0; m < members.length; m++) {
        var bi = R.id[members[m]];
        if (bi !== undefined) flag[bi] = 1;
      }
      return function (ctx) { return flag[NS.States.block[ctx.state]] === 1; };
    }
    if (t === 'axis_aligned_linear_pos') {
      var axis = String(p.axis), minC = +p.min_chance, maxC = +p.max_chance;
      var minD = +p.min_dist, maxD = +p.max_dist;
      return function (ctx) {
        var d = Math.abs(axis === 'x' ? ctx.x - (ctx.px | 0) : (axis === 'y' ? ctx.y - (ctx.py | 0) : ctx.z - (ctx.pz | 0)));   // |current - pivot| (#14012)
        var f = maxD === minD ? 0 : (d - minD) / (maxD - minD);
        if (f < 0) f = 0; else if (f > 1) f = 1;
        var chance = minC + (maxC - minC) * f;
        return (hash4(ctx.seed ^ 0x11AC7, ctx.x, ctx.y, ctx.z) * HASH1) < chance;
      };
    }
    if (t === 'linear_pos') {                             // LinearPosRuleTest: Manhattan distance, same lerp as axis_aligned
      var lMinC = +p.min_chance, lMaxC = +p.max_chance, lMinD = +p.min_dist, lMaxD = +p.max_dist;
      if (lMinD >= lMaxD) throw new Error('jigsaw: Invalid range: [' + lMinD + ',' + lMaxD + '] in ' + what);
      return function (ctx) {
        var d = Math.abs(ctx.x - (ctx.px | 0)) + Math.abs(ctx.y - (ctx.py | 0)) + Math.abs(ctx.z - (ctx.pz | 0));
        var f = (d - lMinD) / (lMaxD - lMinD);
        if (f < 0) f = 0; else if (f > 1) f = 1;
        return (hash4(ctx.seed ^ 0x11AC8, ctx.x, ctx.y, ctx.z) * HASH1) < lMinC + (lMaxC - lMinC) * f;
      };
    }
    throw new Error('jigsaw: unknown predicate type ' + t + ' in ' + what);
  }
  JG.compilePredicate = compilePredicate;

  function compileProcessor(p, what) {
    var t = String(p.processor_type || '').replace('minecraft:', '');
    if (t === 'rule') {
      var rules = [];
      for (var i = 0; i < p.rules.length; i++) {
        var r = p.rules[i];
        // ⚠ A RULE HAS THREE PREDICATE SLOTS, NOT TWO. `input_predicate` tests the block the
        // template holds and `location_predicate` the block already in the world; the third,
        // `position_predicate`, tests the POSITION and appears exactly once in the 33 lists —
        // `high_rampart`, where it thins a bastion's wall with height. Missing it does not throw,
        // it makes that rule fire unconditionally, which is why it is named here rather than
        // handled by a default.
        rules.push({
          input: compilePredicate(r.input_predicate, what + '.input'),
          loc: compilePredicate(r.location_predicate, what + '.location'),
          pos: r.position_predicate ? compilePredicate(r.position_predicate, what + '.position') : null,
          out: WG.stateOf(r.output_state)
        });
      }
      return { kind: 'rule', rules: rules };
    }
    if (t === 'block_rot') {
      // ⚠ `integrity` is a SURVIVAL fraction, not a decay fraction: 0.9 keeps nine blocks in ten.
      var integrity = p.integrity === undefined ? 1 : +p.integrity;
      return { kind: 'rot', integrity: integrity };
    }
    if (t === 'protected_blocks') {
      // "do not overwrite a block matching this tag". With no tag substrate the one thing it
      // ever names is `minecraft:features_cannot_replace`; the honest reading with the tables
      // this build has is "do not overwrite anything that is not air", which is what it means
      // for a ruined portal landing on a village.
      return { kind: 'protect' };
    }
    // ── the remaining net/minecraft/structure/processor classes (#11758) ──
    if (t === 'nop') return { kind: 'nop' };                      // NopStructureProcessor
    if (t === 'gravity') return { kind: 'nop', gravity: p };      // GravityStructureProcessor: done by the per-column drape (D-216)
    if (t === 'jigsaw_replacement') return { kind: 'nop' };       // jigsaw blocks are resolved to final_state at template pack time
    if (t === 'block_ignore') {                                   // BlockIgnoreStructureProcessor
      var ign = {};
      for (var bi = 0; bi < (p.blocks || []).length; bi++) {
        var nm = String(p.blocks[bi].Name || p.blocks[bi].name || p.blocks[bi]).replace('minecraft:', '');
        ign[nm] = 1;
      }
      return { kind: 'ignore', names: ign };
    }
    if (t === 'lava_submerged_block') return { kind: 'lavasub' }; // LavaSubmergedBlockStructureProcessor
    if (t === 'block_age') return { kind: 'age', mossiness: +p.mossiness }; // BlockAgeStructureProcessor
    throw new Error('jigsaw: unknown processor type ' + t + ' in ' + what);
  }

  /** processorsOf(id) -> the compiled list for a `processor_list` id. Cached. */
  function processorsOf(id) {
    if (!id) return null;
    var key = String(id).replace('minecraft:', '');
    var got = JG.procs[key];
    if (got !== undefined) return got;
    var src = WG.get('processor_list', key);
    if (!src) throw new Error('jigsaw: no processor_list ' + key);
    var out = [];
    for (var i = 0; i < (src.processors || []).length; i++) out.push(compileProcessor(src.processors[i], key + '[' + i + ']'));
    JG.procs[key] = out.length ? out : null;
    return JG.procs[key];
  }
  JG.processorsOf = processorsOf;
  JG.compileProcessor = function (p, w) { return compileProcessor(p, w); };

  // ── TEMPLATE POOLS ────────────────────────────────────────────────────────────────────────
  var PROJ_RIGID = 0, PROJ_TERRAIN = 1;
  JG.PROJ_RIGID = PROJ_RIGID; JG.PROJ_TERRAIN = PROJ_TERRAIN;

  function compileElement(e, what) {
    var t = String(e.element_type || '').replace('minecraft:', '');
    var proj = e.projection === 'terrain_matching' ? PROJ_TERRAIN : PROJ_RIGID;
    if (t === 'empty_pool_element') return { kind: 'empty' };
    if (t === 'single_pool_element' || t === 'legacy_single_pool_element') {
      var loc = String(e.location).replace('minecraft:', '');
      var ti = T.index(loc);
      if (ti < 0) throw new Error('jigsaw: ' + what + ' names template ' + loc + ', which is not in the blob');
      return {
        kind: 'single', tpl: ti, proj: proj,
        // ⚠ THE ONE-WORD DIFFERENCE, AND IT IS THE OTHER WAY ROUND FROM WHAT PLAN W15 SAYS:
        // the PLAIN form writes air, the LEGACY form drops it. See the header, and D-216 for
        // the golden-world measurement that settles it.
        writeAir: t === 'single_pool_element',
        procs: processorsOf(e.processors)
      };
    }
    if (t === 'feature_pool_element') {
      // a single configured feature standing in for a piece — village decoration, mostly
      return { kind: 'feature', feature: String(e.feature).replace('minecraft:', ''), proj: proj };
    }
    if (t === 'list_pool_element') {
      var subs = [];
      for (var i = 0; i < e.elements.length; i++) subs.push(compileElement(e.elements[i], what + '[' + i + ']'));
      return { kind: 'list', subs: subs, proj: proj };
    }
    throw new Error('jigsaw: unknown element type ' + t + ' in ' + what);
  }

  /** poolOf(id) -> { name, fallback, elements:[{el, weight}], total }. Cached. */
  function poolOf(id) {
    var key = String(id).replace('minecraft:', '');
    var got = JG.pools[key];
    if (got !== undefined) return got;
    var src = WG.get('template_pool', key);
    if (!src) throw new Error('jigsaw: no template_pool ' + key);
    var out = { name: key, fallback: src.fallback ? String(src.fallback).replace('minecraft:', '') : null,
                elements: [], total: 0 };
    for (var i = 0; i < (src.elements || []).length; i++) {
      var w = src.elements[i].weight === undefined ? 1 : (src.elements[i].weight | 0);
      out.elements.push({ el: compileElement(src.elements[i].element, key + '[' + i + ']'), weight: w });
      out.total += w;
    }
    JG.pools[key] = out;
    return out;
  }
  JG.poolOf = poolOf;

  JG.init = function (G) {
    JG.G = G;
    T = NS.Templates; WG = NS.WG; ST = NS.Structures;
    JG.ready = false;
    if (!T || !T.ready) return JG;               // no template blob: W15 is simply not there
    JG.pools = Object.create(null);
    JG.vmemo = Object.create(null);
    JG.procs = Object.create(null);
    // the four turns, folded once out of the blob's one-turn table
    var n = T.paletteCount(), one = T.rotTable();
    ROT_PAL = [new Int32Array(n), new Int32Array(n), new Int32Array(n), new Int32Array(n)];
    ROT_FACE = [new Int32Array(n), new Int32Array(n), new Int32Array(n), new Int32Array(n)];
    for (var i = 0; i < n; i++) ROT_PAL[0][i] = i;
    for (var r = 1; r < 4; r++) for (i = 0; i < n; i++) ROT_PAL[r][i] = one[ROT_PAL[r - 1][i]];
    for (r = 0; r < 4; r++) for (i = 0; i < n; i++) ROT_FACE[r][i] = T.realOf(ROT_PAL[r][i]);
    VOID_STATE = NS.States.stateOf('structure_void');
    JG.ready = true;
    return JG;
  };

  /**
   * rotateStateReal(st, r) — rotate a REAL state that did NOT come from the template palette.
   *
   * ⚠ IT CAN ONLY TURN `facing` AND `axis`, AND THAT IS A PROPERTY OF THE RUNTIME REGISTRY, NOT
   * A SHORTCUT (D-188). The packed placement table carries six property names and those are the
   * only two of them that rotate; `rotation`, `orientation`, rail `shape` and the four side
   * flags are not reachable from the engine at all, which is exactly why the TEMPLATE path uses
   * a build-time table instead (D-187). So this is for the hand-built pieces only — the two
   * temples, the hut, the stronghold's rooms — and `structcheck` §7 asserts that every state
   * those pieces place is either rotation-invariant or carries `facing`/`axis`, so the
   * limitation is a checked precondition rather than a silent wrong answer.
   */
  var HFACE = null;
  JG.rotateStateReal = function (st, r) {
    r &= 3;
    if (!st || !r) return st;
    var S = NS.States, R = NS.Reg;
    if (HFACE === null) {
      HFACE = {};
      for (var d = 0; d < 4; d++) HFACE[R.PVAL[DIRNAME[d]]] = R.PVAL[DIRNAME[(d + 1) & 3]];
    }
    while (r--) {
      var pv = S.propValue(st, R.PROP.facing);
      if (pv >= 0 && HFACE[pv] !== undefined) st = S.withProp(st, R.PROP.facing, HFACE[pv]);
      var av = S.propValue(st, R.PROP.axis);
      if (av >= 0) {
        if (av === R.PVAL.x) st = S.withProp(st, R.PROP.axis, R.PVAL.z);
        else if (av === R.PVAL.z) st = S.withProp(st, R.PROP.axis, R.PVAL.x);
      }
    }
    return st;
  };

  /** The REAL state for a global palette index under r quarter-turns. */
  JG.rotated = function (pi, r) { return ROT_FACE[r & 3][pi]; };

  // ── PLACING ONE TEMPLATE ──────────────────────────────────────────────────────────────────
  //
  // A PIECE is `{tpl, palIdx, rot, ox, oy, oz, writeAir, procs, proj, seed}` in WORLD blocks:
  // `ox/oy/oz` is where the rotated template's minimum corner goes. The rotated size is the
  // template's own with x and z swapped on an odd quarter-turn, which is the only thing rotation
  // does to a bounding box.

  function rotSize(e, rot, out) {
    if (rot & 1) { out[0] = e.sz; out[1] = e.sy; out[2] = e.sx; }
    else { out[0] = e.sx; out[1] = e.sy; out[2] = e.sz; }
    return out;
  }
  JG.rotSize = rotSize;

  /** Local (x,z) of a template, rotated r quarter-turns inside its own rotated footprint. */
  function rotX(e, rot, x, z) {
    switch (rot & 3) {
      case 0: return x;
      case 1: return e.sz - 1 - z;
      case 2: return e.sx - 1 - x;
      default: return z;
    }
  }
  function rotZ(e, rot, x, z) {
    switch (rot & 3) {
      case 0: return z;
      case 1: return x;
      case 2: return e.sz - 1 - z;
      default: return e.sx - 1 - x;
    }
  }
  JG.rotX = rotX; JG.rotZ = rotZ;

  /** The world box a piece occupies. */
  JG.pieceBox = function (p) {
    var e = T.get(p.tpl), s = [0, 0, 0];
    rotSize(e, p.rot, s);
    return { x0: p.ox, y0: p.oy, z0: p.oz, x1: p.ox + s[0] - 1, y1: p.oy + s[1] - 1, z1: p.oz + s[2] - 1 };
  };

  /**
   * groundLy(tpl) -> how far above the template's own bottom the piece's UNDERSIDE is (D-216).
   *
   * ⚠ A TEMPLATE'S BOX FLOOR IS NOT ITS UNDERSIDE, and the beard has been filling to the box
   * floor. `village/desert/houses/desert_farm_2` is 7x7x10 whose layer 0 holds THREE
   * smooth_sandstone cells and 67 `structure_void`; the farm itself — 24 farmland, 29
   * sandstone stairs — is layer 1. A plinth built to `box.y0 - 1` therefore stops two blocks
   * under the farm and the whole plot stands over air: 54 of one instance's 56 base cells and
   * 46 of another's, which is the same "building over a one-block void" D-216 is about, wearing
   * a different template. Vanilla has the number already — `ground_level_delta`, which its own
   * saved village pieces carry (0, 1 and -1 all appear in the golden 1.18.2 world's
   * `Children`) — and it is not in the packed blob, so it is derived here.
   *
   * ⚠ A QUARTER OF THE COLUMNS, because the two cheap answers are both wrong. "The lowest layer
   * with anything solid in it" is layer 0 for the farm above (three cells of one corner post)
   * and for every building that sinks a foundation pillar; "every column's own lowest solid
   * cell" makes a roof eave over a doorway into a floor. What is wanted is which LAYER is the
   * underside, and a layer that fills a quarter of the footprint is one. It is a definition of
   * a shape, not a threshold on a measurement.
   */
  JG.groundLy = function (tpl) {
    var e = T.get(tpl);
    if (e.__gly !== undefined) return e.__gly;
    var b = T.blocksOf(tpl, 0);
    var per = new Int32Array(e.sy), seen = new Uint8Array(e.sx * e.sz), cols = 0;
    for (var i = 0; i < b.pos.length; i++) {
      var fl = T.flagOf(b.pal[i]);
      if (fl & (T.FLAG_VOID | T.FLAG_AIR | T.FLAG_JIGSAW)) continue;
      var st = ROT_FACE[0][b.pal[i]];
      if (st <= 0 || NS.States.opaque[st] !== 1) continue;
      var li = b.pos[i];
      var ly = (li / (e.sx * e.sz)) | 0, k = li % (e.sx * e.sz);
      per[ly]++;
      if (!seen[k]) { seen[k] = 1; cols++; }
    }
    var need = Math.max(1, Math.ceil(cols / 4)), g = 0;
    for (var y = 0; y < e.sy; y++) if (per[y] >= need) { g = y; break; }
    e.__gly = g;
    return g;
  };

  var VOID_STATE = -1;

  /**
   * writePiece(SB, cx, cz, p) — write the part of one template piece that lands in chunk (cx,cz).
   *
   * ⚠ CLIPPED, NEVER BOUNDED. `ST.api.set` drops a write outside the target chunk, so this walks
   * the whole template every time and keeps what lands. That is what makes "run every piece that
   * can reach me and keep the part that lands here" correct rather than lucky — and the walk is
   * over the RUN-DECODED arrays, which are already sorted, so the cost is one pass and no search.
   */
  // ── ⚠ THE PER-COLUMN DRAPE, WHICH IS VANILLA'S `GravityProcessor` (D-216) ─────────────────
  //
  // `Projection.TERRAIN_MATCHING` carries exactly one processor in vanilla:
  // `new GravityProcessor(Heightmap.Types.WORLD_SURFACE_WG, -1)`, and all it does is move each
  // block to `getHeight(WORLD_SURFACE_WG, x, z) - 1 + localY`. `getHeight` is the first FREE
  // cell, so that is `Column.height(x, z) + localY` here, one column at a time. It is a PURE
  // FUNCTION OF (x, z) — the same answer from any chunk, on any thread, in any order (D-185) —
  // which is the whole reason it is safe to do at write time when `edgesLiquid` was not.
  //
  // MC-Lite tried this once before and it dug a hole under 62 of a desert village's 467 house
  // floor columns, which is why `tryAttach` below says it does the vertical fit at ASSEMBLY
  // time instead. That diagnosis was wrong by one line: the holes were the STREET'S OWN AIR,
  // written because `legacy_single_pool_element` was inverted (see the header). With the air
  // rule fixed a draped street writes nothing but its 48 path cells, and each of them lands on
  // the ground it is draped onto. The assembly-time fit STAYS — vanilla does that too, it is
  // what decides which piece attaches where — and this is what happens when the piece is
  // finally written.
  //
  // ONE `Column.height` PER COLUMN PER CHUNK, memoised: `writePiece` is entered once per piece
  // per target chunk and several street tiles reach the same chunk, so the cache is keyed by
  // (seed, cx, cz) and holds the 256 columns of the chunk being filled. The seed is in the key
  // because a check that generates chunk (0, 0) under four seeds in one process would otherwise
  // read the first seed's ground for the other three.
  //
  // ⚠ AND IT READS NOTHING. A walk down the written column — land on whatever is solid now,
  // the way vanilla's `WORLD_SURFACE_WG` already contains the Beardifier's terrace — was tried
  // and is NOT here, for two reasons worth the paragraph. It made the answer depend on how much
  // of the structure had been written when this piece's turn came, which is a different kind of
  // purity from D-185's and a worse one to give up; and it made things WORSE where it mattered,
  // because a road that drops onto the shaved terrace stops being the thing holding up the
  // house floor above it — 903 supported rigid floor columns in a desert village became 901.
  // What it would have fixed is a road hanging over a terrace another piece's beard shaved out
  // from under it, which is the residual `structcheck` §9 prints and does not hide: 1,026 of
  // 1,041 draped road cells rest on ground, and the fifteen are all on one beard's skirt.
  var _dSeed = -1, _dCx = 0x7fffffff, _dCz = 0x7fffffff;
  var _dCol = new Int32Array(256);
  var DRAPE_NONE = -0x40000000;
  function drapeAt(cx, cz, x, z) {
    var seed = (NS.Gen && NS.Gen.seed) | 0;
    if (seed !== _dSeed || cx !== _dCx || cz !== _dCz) {
      _dSeed = seed; _dCx = cx; _dCz = cz; _dCol.fill(DRAPE_NONE);
    }
    var i = ((z & 15) << 4) | (x & 15);
    var v = _dCol[i];
    if (v === DRAPE_NONE) { v = NS.Column.height(x, z); _dCol[i] = v; }
    return v;
  }
  JG.drapeAt = drapeAt;

  /**
   * StructureTemplate.placeEntities: each template entity is rotated with the piece (the same
   * quarter-turn as the blocks, on the continuous coordinate) and belongs to the ONE chunk that
   * holds its block position, so a piece crossing chunks never spawns it twice. The list rides
   * gen:done like the spawner log; the main thread makes the mobs (World.installChunk).
   */
  function writeEntities(cx, cz, p, e, drape) {
    var list = NS.Gen.entityLog, rot = p.rot & 3;
    for (var i = 0; i < e.ents.length; i++) {
      var en = e.ents[i], x = en.x, z = en.z, rx, rz;
      switch (rot) {
        case 0: rx = x; rz = z; break;
        case 1: rx = e.sz - z; rz = x; break;
        case 2: rx = e.sx - x; rz = e.sz - z; break;
        default: rx = z; rz = e.sx - x;
      }
      var wx = p.ox + rx, wz = p.oz + rz;
      if ((Math.floor(wx) >> 4) !== cx || (Math.floor(wz) >> 4) !== cz) continue;
      var wy = drape ? drapeAt(cx, cz, Math.floor(wx), Math.floor(wz)) + en.y : p.oy + en.y;
      list.push([en.id, wx, wy, wz, en.yaw + 90 * rot]);
    }
  }

  /** LootTable of the chest block entity in each bastion template (read out of the 1.18.2 jar's .nbt; netherstructcheck re-reads the jar). */
  JG.CHEST_LOOT = {
    'bastion/bridge/ramparts/rampart_0': 'bastion_other',
    'bastion/bridge/ramparts/rampart_1': 'bastion_other',
    'bastion/bridge/starting_pieces/entrance': 'bastion_bridge',
    'bastion/hoglin_stable/large_stables/inner_3': 'bastion_hoglin_stable',
    'bastion/hoglin_stable/ramparts/ramparts_1': 'bastion_other',
    'bastion/hoglin_stable/ramparts/ramparts_2': 'bastion_other',
    'bastion/hoglin_stable/ramparts/ramparts_3': 'bastion_other',
    'bastion/hoglin_stable/small_stables/inner_2': 'bastion_hoglin_stable',
    'bastion/hoglin_stable/walls/side_wall_0': 'bastion_other',
    'bastion/hoglin_stable/walls/wall_base': 'bastion_other',
    'bastion/treasure/bases/centers/center_0': 'bastion_treasure',
    'bastion/treasure/bases/centers/center_1': 'bastion_treasure',
    'bastion/treasure/bases/centers/center_2': 'bastion_treasure',
    'bastion/treasure/bases/centers/center_3': 'bastion_treasure',
    'bastion/treasure/ramparts/mid_wall_main': 'bastion_other',
    'bastion/treasure/ramparts/mid_wall_side': 'bastion_other',
    'bastion/treasure/walls/bottom/wall_0': 'bastion_other',
    'bastion/treasure/walls/mid/wall_0': 'bastion_other',
    'bastion/units/center_pieces/center_0': 'bastion_other',
    'bastion/units/center_pieces/center_1': 'bastion_other',
    'bastion/units/center_pieces/center_2': 'bastion_other',
    'bastion/units/ramparts/ramparts_0': 'bastion_other',
    'bastion/units/ramparts/ramparts_1': 'bastion_other',
    'bastion/units/stages/stage_0_2': 'bastion_other',
    'bastion/units/stages/stage_1_2': 'bastion_other',
    'bastion/units/walls/wall_base': 'bastion_other',
    // #14495: IglooGenerator.handleMetadata (chests/igloo_chest) and the chest block entity in each ruined_portal .nbt
    'igloo/bottom': 'igloo_chest'
  };
  for (var rp = 1; rp <= 10; rp++) JG.CHEST_LOOT['ruined_portal/portal_' + rp] = 'ruined_portal';
  for (rp = 1; rp <= 3; rp++) JG.CHEST_LOOT['ruined_portal/giant_portal_' + rp] = 'ruined_portal';
  // #14639: village and outpost chests, the LootTable of each template's chest block entity (chestlootcheck re-reads the jar).
  var VILLAGE_CHESTS = {
    'pillager_outpost': 'pillager_outpost/watchtower pillager_outpost/watchtower_overgrown',
    'village/village_armorer': 'village/snowy/houses/snowy_armorer_house_1',
    'village/village_butcher': 'village/savanna/houses/savanna_butchers_shop_2',
    'village/village_cartographer': 'village/plains/houses/plains_cartographer_1 village/savanna/houses/savanna_cartographer_1 village/snowy/houses/snowy_cartographer_house_1 village/taiga/houses/taiga_cartographer_house_1 village/taiga/zombie/houses/taiga_cartographer_house_1',
    'village/village_desert_house': 'village/desert/houses/desert_medium_house_1 village/desert/houses/desert_medium_house_2 village/desert/houses/desert_small_house_4 village/desert/houses/desert_small_house_6 village/desert/zombie/houses/desert_medium_house_1 village/desert/zombie/houses/desert_medium_house_2 village/desert/zombie/houses/desert_small_house_4 village/desert/zombie/houses/desert_small_house_6',
    'village/village_fisher': 'village/plains/houses/plains_fisher_cottage_1',
    'village/village_fletcher': 'village/taiga/houses/taiga_fletcher_house_1',
    'village/village_mason': 'village/savanna/houses/savanna_mason_1',
    'village/village_plains_house': 'village/plains/houses/plains_big_house_1 village/plains/houses/plains_medium_house_2 village/plains/houses/plains_small_house_7 village/plains/zombie/houses/plains_big_house_1 village/plains/zombie/houses/plains_medium_house_2 village/plains/zombie/houses/plains_small_house_7',
    'village/village_savanna_house': 'village/savanna/houses/savanna_medium_house_1 village/savanna/houses/savanna_medium_house_2 village/savanna/houses/savanna_small_house_2 village/savanna/houses/savanna_small_house_4 village/savanna/houses/savanna_small_house_7 village/savanna/zombie/houses/savanna_medium_house_1 village/savanna/zombie/houses/savanna_medium_house_2 village/savanna/zombie/houses/savanna_small_house_2 village/savanna/zombie/houses/savanna_small_house_4 village/savanna/zombie/houses/savanna_small_house_7',
    'village/village_shepherd': 'village/snowy/houses/snowy_shepherds_house_1',
    'village/village_snowy_house': 'village/snowy/houses/snowy_small_house_5 village/snowy/houses/snowy_small_house_6 village/snowy/zombie/houses/snowy_small_house_5 village/snowy/zombie/houses/snowy_small_house_6',
    'village/village_taiga_house': 'village/taiga/houses/taiga_medium_house_1 village/taiga/houses/taiga_medium_house_2 village/taiga/houses/taiga_medium_house_3 village/taiga/houses/taiga_small_house_3 village/taiga/houses/taiga_small_house_5 village/taiga/zombie/houses/taiga_medium_house_1 village/taiga/zombie/houses/taiga_medium_house_2 village/taiga/zombie/houses/taiga_medium_house_3 village/taiga/zombie/houses/taiga_small_house_3 village/taiga/zombie/houses/taiga_small_house_5',
    'village/village_tannery': 'village/plains/houses/plains_tannery_1 village/savanna/houses/savanna_tannery_1 village/snowy/houses/snowy_tannery_1 village/taiga/houses/taiga_tannery_1',
    'village/village_temple': 'village/desert/houses/desert_temple_1',
    'village/village_toolsmith': 'village/desert/houses/desert_tool_smith_1 village/taiga/houses/taiga_tool_smith_1 village/taiga/zombie/houses/taiga_tool_smith_1',
    'village/village_weaponsmith': 'village/desert/houses/desert_weaponsmith_1 village/plains/houses/plains_weaponsmith_1 village/savanna/houses/savanna_weaponsmith_2 village/snowy/houses/snowy_weapon_smith_1 village/taiga/houses/taiga_weaponsmith_1'
  };
  Object.keys(VILLAGE_CHESTS).forEach(function (t) { VILLAGE_CHESTS[t].split(' ').forEach(function (n) { JG.CHEST_LOOT[n] = t; }); });
  var chestBlock = -1;
  function logChest(p, wx, wy, wz, st) {
    var G = NS.Gen;
    if (!G || !G.chestLog) return;
    var R = NS.Reg;
    if (chestBlock < 0) chestBlock = R.id['chest'];
    if (st < R.realFirst[chestBlock] || st >= R.realFirst[chestBlock + 1]) return;
    var t = JG.CHEST_LOOT[T.names()[p.tpl]];
    if (t) G.chestLog.push([wx, wy, wz, 'minecraft:chests/' + t]);
  }

  // #14640: the handleMetadata of ShipwreckGenerator (marker sits ON TOP of the template's chest), OceanRuinGenerator and
  // WoodlandMansionGenerator (the marker IS the chest cell). Drowned and illager markers are not handled here.
  var WRECK_LOOT = { map_chest: 'shipwreck_map', treasure_chest: 'shipwreck_treasure', supply_chest: 'shipwreck_supply' };
  var FACE = ['north', 'east', 'south', 'west'];
  function markerChests(SB, cx, cz, p, e) {
    var G = NS.Gen, name = T.names()[p.tpl];
    var wreck = name.indexOf('shipwreck/') === 0, ruin = name.indexOf('underwater_ruin/') === 0;
    if (!wreck && !ruin && name.indexOf('woodland_mansion/') !== 0) return;
    var A = ST.api, sx = e.sx, sz = e.sz;
    for (var i = 0; i < e.meta.length; i++) {
      var li = e.meta[i].pos, data = e.meta[i].data;
      var lx = li % sx, ly = (li / (sx * sz)) | 0, lz = ((li / sx) | 0) % sz;
      var wx = p.ox + rotX(e, p.rot, lx, lz), wz = p.oz + rotZ(e, p.rot, lx, lz), wy = p.oy + ly;
      if ((wx >> 4) !== cx || (wz >> 4) !== cz) continue;
      var table = null;
      if (wreck) { table = WRECK_LOOT[data]; wy--; }
      else if (ruin) { if (data === 'chest') table = name.indexOf('/big_') >= 0 ? 'underwater_ruin_big' : 'underwater_ruin_small'; }
      else if (data.indexOf('Chest') === 0) table = 'woodland_mansion';
      if (!table || wy < MINY || wy >= MINY + H) continue;
      if (!wreck) {
        var f = FACE.indexOf(data.slice(5).toLowerCase()), was = A.get(SB, cx, cz, wx, wy, wz) | 0;
        var st = A.withProp(A.stateOf('chest'), 'waterlogged', ruin && NS.States.waterIn[was] ? 'true' : 'false');
        if (f >= 0) st = A.withProp(st, 'facing', FACE[(f + p.rot) & 3]);
        A.set(SB, cx, cz, wx, wy, wz, st);
      }
      if (G && G.chestLog) G.chestLog.push([wx, wy, wz, 'minecraft:chests/' + table]);
    }
  }

  JG.writePiece = function (SB, cx, cz, p) {
    var e = T.get(p.tpl);
    var b = T.blocksOf(p.tpl, p.palIdx);
    var pos = b.pos, pal = b.pal;
    var sx = e.sx, sz = e.sz;
    var n = 0, ox = p.ox, oy = p.oy, oz = p.oz;
    var drape = (p.proj === PROJ_TERRAIN);
    var A = ST.api;
    var minX = cx << 4, minZ = cz << 4;
    if (e.ents && e.ents.length && NS.Gen && NS.Gen.entityLog) writeEntities(cx, cz, p, e, drape);
    for (var i = 0; i < pos.length; i++) {
      var li = pos[i];
      var lx = li % sx, ly = (li / (sx * sz)) | 0, lz = ((li / sx) | 0) % sz;
      var mlx = p.mirror ? sx - 1 - lx : lx;   // BlockMirror.FRONT_BACK: x -> -x, before the rotation
      var wx = ox + rotX(e, p.rot, mlx, lz);
      var wz = oz + rotZ(e, p.rot, mlx, lz);
      // the cheap reject FIRST: nine tenths of a village piece is in somebody else's chunk
      if (wx < minX || wx > minX + 15 || wz < minZ || wz > minZ + 15) continue;
      var pi = pal[i];
      var fl = T.flagOf(pi);
      // ⚠ structure_void: LEAVE WHAT IS THERE. Not air, not stone — untouched.
      if (fl & T.FLAG_VOID) continue;
      if ((fl & T.FLAG_AIR) && !p.writeAir) continue;
      var wy = drape ? (drapeAt(cx, cz, wx, wz) + ly) : (oy + ly);
      if (wy < MINY || wy >= MINY + H) continue;
      var st = ROT_FACE[p.rot & 3][pi];
      // ── ⚠ EVERY JIGSAW BLOCK BECOMES ITS `final_state`, AND MOST OF THOSE ARE VOID ────────
      //
      // PLAN W15's last bullet says *"unconnected jigsaws replaced by their `final_state`"*, and
      // the connected ones need the same treatment for the same reason: a jigsaw block never
      // survives into a finished world — it is a generation-time marker, and leaving one behind
      // puts a debug block in the wall of a village house.
      //
      // ⚠ AND `final_state` OBEYS THE VOID RULE. **1,124 of the 2,605 jigsaw blocks in the jar
      // name `minecraft:structure_void`** — it is by a distance the commonest value — so a
      // writer that treats `final_state` as "a block to place" scatters structure_void through
      // every village it builds. It did: 72 of them in one desert village, which is how this
      // was found. Void means LEAVE WHAT IS THERE here exactly as it does in the palette.
      if (fl & T.FLAG_JIGSAW) {
        var fin = e.finalAt || (e.finalAt = buildFinalMap(e));
        var f = fin[li];
        if (f === undefined) { st = 0; }
        else {
          var ff = T.flagOf(f);
          if (ff & T.FLAG_VOID) continue;
          if ((ff & T.FLAG_AIR) && !p.writeAir) continue;
          st = ROT_FACE[p.rot & 3][f];
        }
      }
      if (p.mirror) st = JG.mirrorState(st, p.rot & 1);
      if (p.procs) {
        st = applyProcessors(p, st, wx, wy, wz, SB, cx, cz);
        if (st < 0) continue;
      }
      // no rule in the 33 overworld processor lists outputs `structure_void`, and if one ever
      // does it means the same thing it means everywhere else
      if (st === VOID_STATE) continue;
      if (st === 0 && !p.writeAir && !p.ruleAir) continue;   // #14495: a rule's own air (gold -> air) IS placed
      // ⚠ `keepLiquids` — AIR NEVER REPLACES WATER (D-212). Vanilla places every structure
      // template with `StructurePlaceSettings.keepLiquids` true, which is why an ocean ruin, a
      // shipwreck and a monument are FULL of water rather than sitting in a bubble. MC-Lite wrote
      // the template's air straight over the sea: `structaudit` §6 measured structure-written air
      // against water at 80x the natural baseline, and the wall of that bubble is what a glitched
      // underwater structure looks like from inside the game. A solid block still replaces water,
      // exactly as vanilla's does.
      if (st === 0 && NS.States.waterIn[A.get(SB, cx, cz, wx, wy, wz) | 0]) continue;
      var wrote = A.set(SB, cx, cz, wx, wy, wz, st);
      if (wrote) logChest(p, wx, wy, wz, st);
      n += wrote;
      // #13925: a draped street lands on the pre-structure Column.height, but a neighbouring house's
      // shave (which runs first) may have lowered the ground under it. Vanilla's beard changes the
      // terrain BEFORE the heightmap the street reads, so its road never hangs; here the road's floor
      // layer is carried down (up to 6 blocks) with the first solid block found under it.
      if (drape && ly === 0 && st !== 0 && NS.States.opaque[st] === 1) {
        var fy = wy - 1, fillSt = 0;
        for (var dd = 0; dd < 6 && fy >= MINY; dd++, fy--) {
          var cur = A.get(SB, cx, cz, wx, fy, wz) | 0;
          if (cur !== 0 && NS.States.opaque[cur] === 1) { fillSt = cur; break; }
        }
        if (fillSt !== 0) for (var fy2 = wy - 1; fy2 > fy; fy2--) n += A.set(SB, cx, cz, wx, fy2, wz, fillSt);
      }
    }
    if (e.meta && e.meta.length) markerChests(SB, cx, cz, p, e);
    return n;
  };

  /** pos -> final_state palette index, for one template. Built once, kept on the header. */
  function buildFinalMap(e) {
    var m = Object.create(null);
    for (var i = 0; i < e.jig.length; i++) m[e.jig[i].pos] = e.jig[i].finalPal;
    return m;
  }

  // RuinedPortalStructurePiece for portal_type 'nether' (VerticalPlacement.IN_NETHER, cold=false, replaceWithBlackstone):
  // gold_block -> air 0.3; lava -> magma_block 0.2; netherrack -> magma_block 0.07; then BlackstoneReplacementStructureProcessor
  // (replacementMap out of Blocks.java; facing/half/type are copied). Returns -1 for "leave the cell alone"/air.
  var BS_MAP = {
    cobblestone: 'blackstone', mossy_cobblestone: 'blackstone', stone: 'polished_blackstone',
    stone_bricks: 'polished_blackstone_bricks', mossy_stone_bricks: 'polished_blackstone_bricks',
    cobblestone_stairs: 'blackstone_stairs', mossy_cobblestone_stairs: 'blackstone_stairs',
    stone_stairs: 'polished_blackstone_stairs', stone_brick_stairs: 'polished_blackstone_brick_stairs',
    mossy_stone_brick_stairs: 'polished_blackstone_brick_stairs',
    cobblestone_slab: 'blackstone_slab', mossy_cobblestone_slab: 'blackstone_slab',
    smooth_stone_slab: 'polished_blackstone_slab', stone_slab: 'polished_blackstone_slab',
    stone_brick_slab: 'polished_blackstone_brick_slab', mossy_stone_brick_slab: 'polished_blackstone_brick_slab',
    stone_brick_wall: 'polished_blackstone_brick_wall', mossy_stone_brick_wall: 'polished_blackstone_brick_wall',
    cobblestone_wall: 'blackstone_wall', mossy_cobblestone_wall: 'blackstone_wall',
    chiseled_stone_bricks: 'chiseled_polished_blackstone', cracked_stone_bricks: 'cracked_polished_blackstone_bricks',
    iron_bars: 'chain'
  };
  /** BlockAgeStructureProcessor (#14495), branch for branch; `random(pos)` is a position hash here. */
  var FACE4 = ['north', 'east', 'south', 'west'];
  function blockAge(st, mossiness, seed, x, y, z) {
    var S = NS.States, P = NS.Reg.PROP, V = NS.Reg.PVAL, n = 0;
    function f() { return hash4(seed ^ (0xA6E + 977 * n++), x, y, z) * HASH1; }
    function stair(name) {
      var t = S.withProp(S.stateOf(name), P.facing, V[FACE4[(f() * 4) | 0]]);
      return S.withProp(t, P.half, V[f() < 0.5 ? 'top' : 'bottom']);
    }
    function pick(list) { return list[(f() * list.length) | 0]; }
    var nm = S.name(st).split('[')[0].replace('minecraft:', '');
    if (nm === 'stone_bricks' || nm === 'stone' || nm === 'chiseled_stone_bricks') {
      if (f() >= 0.5) return st;
      var plain = [S.stateOf('cracked_stone_bricks'), stair('stone_brick_stairs')];
      var mossy = [S.stateOf('mossy_stone_bricks'), stair('mossy_stone_brick_stairs')];
      return pick(f() < mossiness ? mossy : plain);
    }
    if (/_stairs$/.test(nm)) {
      if (f() >= 0.5) return st;
      if (f() >= mossiness) return pick([S.stateOf('stone_slab'), S.stateOf('stone_brick_slab')]);
      var m = S.stateOf('mossy_stone_brick_stairs');
      m = S.withProp(m, P.facing, S.propValue(st, P.facing));
      m = S.withProp(m, P.half, S.propValue(st, P.half));
      return pick([m, S.stateOf('mossy_stone_brick_slab')]);
    }
    if (/_slab$/.test(nm)) return f() < mossiness ? S.stateOf('mossy_stone_brick_slab') : st;
    if (/_wall$/.test(nm)) return f() < mossiness ? S.stateOf('mossy_stone_brick_wall') : st;
    if (nm === 'obsidian') return f() < 0.15 ? S.stateOf('crying_obsidian') : st;
    return st;
  }
  JG.blockAge = blockAge;

  /** BlockMirror on a state already turned by the piece: `alongZ` swaps north/south, else east/west; stair shapes swap hands. */
  JG.mirrorState = function (st, alongZ) {
    if (!st) return st;
    var S = NS.States, P = NS.Reg.PROP, V = NS.Reg.PVAL;
    var a = alongZ ? 'north' : 'east', b = alongZ ? 'south' : 'west';
    var f = S.propValue(st, P.facing);
    if (f === V[a]) st = S.withProp(st, P.facing, V[b]); else if (f === V[b]) st = S.withProp(st, P.facing, V[a]);
    var va = S.propValue(st, P[a]), vb = S.propValue(st, P[b]);
    if (va >= 0 && vb >= 0 && va !== vb) st = S.withProp(S.withProp(st, P[a], vb), P[b], va);
    var sh = S.propValue(st, P.shape);
    var SW = [['inner_left', 'inner_right'], ['outer_left', 'outer_right']];
    for (var i = 0; i < 2; i++) {
      if (sh === V[SW[i][0]]) return S.withProp(st, P.shape, V[SW[i][1]]);
      if (sh === V[SW[i][1]]) return S.withProp(st, P.shape, V[SW[i][0]]);
    }
    return st;
  };

  /**
   * RuinedPortalStructurePiece.createPlacementData's chain, in its order (#14495): RuleStructureProcessor (gold -> air 0.3; lava ->
   * magma on the ocean floor, netherrack when cold, else magma 0.2; netherrack -> magma 0.07 unless cold), BlockAge(mossiness),
   * ProtectedBlocks(features_cannot_replace, on the block already there), LavaSubmerged, then BlackstoneReplacement in the Nether.
   * `pr` = {cold, mossiness, oceanFloor, blackstone}. Returns -1 to leave the cell.
   */
  var CANNOT_REPLACE = { bedrock: 1, spawner: 1, chest: 1, end_portal_frame: 1 };
  JG.cannotReplace = function (st) { return !!CANNOT_REPLACE[NS.States.name(st).split('[')[0].replace('minecraft:', '')]; };
  function ruinedPortalProcs(pr, st, seed, x, y, z, SB, cx, cz) {
    var S = NS.States;
    var nm = S.name(st).split('[')[0].replace('minecraft:', '');
    var h = hash4(seed ^ 0x2A1, x, y, z) * HASH1;
    if (nm === 'gold_block') { if (h < 0.3) st = 0; }
    else if (nm === 'lava') {
      if (pr.oceanFloor) st = S.stateOf('magma_block');
      else if (pr.cold) st = S.stateOf('netherrack');
      else if (h < 0.2) st = S.stateOf('magma_block');
    } else if (nm === 'netherrack' && !pr.cold && h < 0.07) st = S.stateOf('magma_block');
    if (st) st = blockAge(st, pr.mossiness, seed, x, y, z);
    var cur = SB ? NS.Structures.api.get(SB, cx, cz, x, y, z) : 0;
    if (cur > 0 && JG.cannotReplace(cur)) return -1;
    if (cur > 0 && S.name(cur).indexOf('lava') === 0 && !S.opaque[st]) st = cur;
    if (st && pr.blackstone) st = rpBlackstone(st);
    return st;
  }

  var _bsIds = null;
  function rpIds() {
    var S = NS.States;
    if (!_bsIds) {
      _bsIds = Object.create(null);
      for (var k in BS_MAP) { var a = S.stateOf(k), b = S.stateOf(BS_MAP[k]); if (a && b) _bsIds[S.block[a]] = b; }
      _bsIds.gold = S.block[S.stateOf('gold_block')]; _bsIds.lava = S.block[S.stateOf('lava')];
      _bsIds.nr = S.block[S.stateOf('netherrack')]; _bsIds.magma = S.stateOf('magma_block');
    }
  }
  function rpNether(st, seed, x, y, z) {
    rpIds();
    var S = NS.States;
    var b0 = S.block[st];
    if (b0 === _bsIds.gold) { if ((hash4(seed ^ 0x2A1, x, y, z) * HASH1) < 0.3) return 0; return st; }
    if (b0 === _bsIds.lava) { if ((hash4(seed ^ 0x2A2, x, y, z) * HASH1) < 0.2) return _bsIds.magma; return st; }
    if (b0 === _bsIds.nr) { if ((hash4(seed ^ 0x2A3, x, y, z) * HASH1) < 0.07) return _bsIds.magma; return st; }
    return rpBlackstone(st);
  }
  /** BlackstoneReplacementStructureProcessor alone. */
  function rpBlackstone(st) {
    rpIds();
    var S = NS.States, R = NS.Reg;
    var t = _bsIds[S.block[st]];
    if (!t) return st;
    var P = R.PROP, props = [P.facing, P.half, P.type];
    for (var i = 0; i < 3; i++) {
      if (P && props[i] !== undefined) { var v = S.propValue(st, props[i]); if (v >= 0) t = S.withProp(t, props[i], v); }
    }
    return t;
  }

  JG.rpNether = rpNether; JG.rpNetherMap = BS_MAP; JG.rpNetherReset = function () { _bsIds = null; };
  // #14012: vanilla's PosRuleTest gets (original pos, current pos, PIVOT) and measures |current - pivot|; the pivot is
  // StructureStart.place's (centre x, minY, centre z) of the FIRST piece's box. Stamped on every piece at assemble time.
  function stampPivot(list) {
    if (!list.length) return;
    var b = list[0].__box || JG.pieceBox(list[0]);
    var px = (b.x0 + b.x1 + 1) >> 1, py = b.y0, pz = (b.z0 + b.z1 + 1) >> 1;   // BlockBox.getCenter: min + (max-min+1)/2
    for (var i = 0; i < list.length; i++) { list[i].pivX = px; list[i].pivY = py; list[i].pivZ = pz; }
  }
  var _ctx = { name: '', state: 0, x: 0, y: 0, z: 0, seed: 0, px: 0, py: 0, pz: 0 };
  function applyProcessors(p, st, x, y, z, SB, cx, cz) {
    var S = NS.States;
    for (var i = 0; i < p.procs.length; i++) {
      var pr = p.procs[i];
      if (pr.kind === 'rot') {
        if ((hash4(p.seed ^ 0x120F7, x, y, z) * HASH1) >= pr.integrity) return -1;
      } else if (pr.kind === 'rpnether') {
        st = rpNether(st, p.seed, x, y, z);
        if (st < 0) return -1;
      } else if (pr.kind === 'nop') {
        continue;
      } else if (pr.kind === 'ignore') {
        if (pr.names[S.name(st).split('[')[0].replace('minecraft:', '')]) return -1;
      } else if (pr.kind === 'lavasub') {
        var cur2 = SB ? NS.Structures.api.get(SB, cx, cz, x, y, z) : 0;
        if (cur2 > 0 && S.name(cur2).indexOf('lava') === 0 && !S.opaque[st]) st = cur2;
      } else if (pr.kind === 'age') {
        st = blockAge(st, pr.mossiness, p.seed, x, y, z);
      } else if (pr.kind === 'rportal') {
        st = ruinedPortalProcs(pr, st, p.seed, x, y, z, SB, cx, cz);
        if (st < 0) return -1;
      } else if (pr.kind === 'protect') {
        var cur = NS.Structures.api.get(SB, cx, cz, x, y, z);
        if (cur > 0) return -1;
      } else {
        _ctx.px = p.pivX | 0; _ctx.py = p.pivY | 0; _ctx.pz = p.pivZ | 0;
        _ctx.state = st; _ctx.x = x; _ctx.y = y; _ctx.z = z; _ctx.seed = p.seed;
        _ctx.name = S.name(st);
        for (var r = 0; r < pr.rules.length; r++) {
          var rule = pr.rules[r];
          if (!rule.input(_ctx)) continue;
          if (!rule.loc(_ctx)) continue;
          if (rule.pos && !rule.pos(_ctx)) continue;
          st = rule.out;
          break;
        }
      }
    }
    return st;
  }

  /** test entry: run a compiled processor array over one state (no world). */
  JG.runProcs = function (procs, st, x, y, z, piv) { return applyProcessors({ procs: procs, seed: 7, pivX: piv ? piv[0] : 0, pivY: piv ? piv[1] : 0, pivZ: piv ? piv[2] : 0 }, st, x, y, z, null, 0, 0); };

  // ── THE JIGSAW MATCHER ────────────────────────────────────────────────────────────────────
  //
  // Breadth-first out of the start element, exactly as `JigsawPlacement.addPieces` is: a stack
  // would finish one street to the depth budget before starting the second, and a village made
  // of one street is what that bug looks like.

  // ⚠ counted, because "the village has no houses" is a thing a piece COUNT cannot tell you and
  // a rejection histogram can. `jigsawcheck` §4 asserts the shape of these numbers.
  JG.reject = { tried: 0, bound: 0, world: 0, overlap: 0, nomatch: 0 };

  var MAX_DIST = 80;                   // vanilla's own placement bound, in blocks from the start
  JG.MAX_DIST = MAX_DIST;

  /**
   * The front and top directions of a jigsaw connector, after r quarter-turns.
   * ⚠ `front` and `top` come out of the BLOB, resolved from the jigsaw block state's
   * `orientation` at pack time (D-187) — `orientation` is not one of the six properties the
   * runtime registry carries, so the engine could not read it back if it wanted to.
   */
  function connectorDirs(j, rot, out) {
    out[0] = rotDir(j.front, rot);
    out[1] = rotDir(j.top, rot);
    return out;
  }
  JG.connectorDirs = connectorDirs;

  function boxesHit(a, b) {
    return a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0 && a.z0 <= b.z1 && a.z1 >= b.z0;
  }

  /** A weighted draw that removes what it drew, so n members cost at most n draws. */
  function drawOrder(pool, r) {
    var idx = [], w = [], total = 0, i;
    for (i = 0; i < pool.elements.length; i++) { idx.push(i); w.push(pool.elements[i].weight); total += pool.elements[i].weight; }
    var out = [];
    while (idx.length) {
      var pick = r.nextInt(total > 0 ? total : 1), at = 0, k = 0;
      for (i = 0; i < idx.length; i++) { at += w[i]; if (pick < at) { k = i; break; } k = i; }
      out.push(idx[k]); total -= w[k];
      idx.splice(k, 1); w.splice(k, 1);
    }
    return out;
  }

  // ── #13941: THE VANILLA ASSEMBLY (StructurePoolBasedGenerator.generate / StructurePoolGenerator.generatePiece, 1.18.2) ──
  // Draw for draw: start element = nextInt(total); then a FIFO queue; per piece its connectors are Collections.shuffle'd;
  // per connector the pool (unless size == max) and the terminators are fastutil-shuffled (weight-expanded); per candidate
  // the four rotations are shuffled and, PER ROTATION, the candidate's connectors are shuffled again. Placement is
  // element -> rotation -> candidate connector. The free space is vanilla's two-level VoxelShape (the shared one, or the
  // parent's own box when the connector's front is inside it), modelled as "an outer box minus placed boxes".
  var EMPTY_EL = { kind: 'empty' };
  var FEATURE_JIG = { name: 'bottom', target: 'empty', pool: 'empty', joint: 0, front: 5, top: 2 };
  function vpool(id) {                  // memoised by the raw id (#14461): asked per connector per candidate rotation
    var got = JG.vmemo[id];
    if (got !== undefined) return got;
    var key = String(id).replace('minecraft:', '');
    if (key === 'empty') return { name: 'empty', fallback: null, elements: [{ el: EMPTY_EL, weight: 1 }], total: 1, isEmpty: true };
    try { return (JG.vmemo[id] = poolOf(key)); } catch (e) { return null; }
  }
  function expanded(pool) {             // a fresh copy each call: the caller shuffles it
    if (pool.__ex) return pool.__ex.slice();
    var a = [];
    for (var i = 0; i < pool.elements.length; i++) for (var k = 0; k < pool.elements[i].weight; k++) a.push(pool.elements[i].el);
    pool.__ex = a;
    return a.slice();
  }
  function fuShuffle(a, r) {            // fastutil ObjectArrays.shuffle
    for (var i = a.length; i-- !== 0;) { var p = r.nextInt(i + 1), t = a[i]; a[i] = a[p]; a[p] = t; }
    return a;
  }
  function collShuffle(a, r) {          // java.util.Collections.shuffle
    for (var i = a.length; i > 1; i--) { var p = r.nextInt(i), t = a[i - 1]; a[i - 1] = a[p]; a[p] = t; }
    return a;
  }
  function tplOfEl(el) { return el.kind === 'list' ? el.subs[0] : el; }
  function jigsSorted(e) {
    if (e.__jv) return e.__jv;
    var l = [];
    for (var i = 0; i < e.jig.length; i++) {
      var j = e.jig[i];
      l.push({ j: j, x: j.pos % e.sx, y: (j.pos / (e.sx * e.sz)) | 0, z: ((j.pos / e.sx) | 0) % e.sz });
    }
    l.sort(function (a, b) { return (a.y - b.y) || (a.x - b.x) || (a.z - b.z); });
    return (e.__jv = l);
  }
  /** an element's size at a rotation, [sx, sy, sz] */
  function elSize(el, rot, out) {
    var t = tplOfEl(el);
    if (t.kind === 'feature') { out[0] = out[1] = out[2] = 1; return out; }
    return rotSize(T.get(t.tpl), rot, out);
  }
  /** the element's connectors at a rotation, relative to its box min corner, in vanilla's pre-shuffle order */
  function connsOf(el, rot) {
    var t = tplOfEl(el), out = [], i;
    if (t.kind === 'feature') { out.push({ x: 0, y: 0, z: 0, name: FEATURE_JIG.name, target: FEATURE_JIG.target, pool: FEATURE_JIG.pool, joint: 0, front: 5, top: 2 }); return out; }
    if (t.kind !== 'single') return out;
    var e = T.get(t.tpl), memo = e.__conn || (e.__conn = []);
    if (memo[rot]) return memo[rot].slice();   // a fresh array (the caller shuffles it); the connectors are read-only
    var l = jigsSorted(e), d = [0, 0];
    for (i = 0; i < l.length; i++) {
      connectorDirs(l[i].j, rot, d);
      out.push({ x: rotX(e, rot, l[i].x, l[i].z), y: l[i].y, z: rotZ(e, rot, l[i].x, l[i].z), name: l[i].j.name, target: l[i].j.target,
                 pool: l[i].j.pool, joint: l[i].j.joint, front: d[0], top: d[1] });
    }
    memo[rot] = out;
    return out.slice();
  }
  var highCache = {};
  function highestY(pool) {
    if (!pool) return 0;
    if (highCache[pool.name] !== undefined) return highCache[pool.name];
    var m = 0, s = [0, 0, 0];
    for (var i = 0; i < pool.elements.length; i++) {
      var el = pool.elements[i].el;
      if (el.kind === 'empty') continue;
      if (elSize(el, 0, s)[1] > m) m = s[1];
    }
    return (highCache[pool.name] = m);
  }
  function freeFits(sh, b) {
    if (b.x0 < sh.x0 || b.x1 > sh.x1 || b.y0 < sh.y0 || b.y1 > sh.y1 || b.z0 < sh.z0 || b.z1 > sh.z1) return false;
    for (var i = 0; i < sh.subs.length; i++) if (boxesHit(sh.subs[i], b)) return false;
    return true;
  }
  function assembleVanilla(opts) {
    var rng = opts.rng, startPool = poolOf(opts.pool);
    if (!startPool.elements.length) return null;
    var startRot = rng.nextInt(4);
    var ex = expanded(startPool);
    var startEl = ex[rng.nextInt(ex.length)];
    if (startEl.kind !== 'single') return null;
    var s3 = [0, 0, 0]; rotSize(T.get(startEl.tpl), startRot, s3);
    var sx0 = opts.x - ((startRot === 1 || startRot === 2) ? s3[0] - 1 : 0);
    var sz0 = opts.z - ((startRot === 2 || startRot === 3) ? s3[2] - 1 : 0);
    var out = [];
    function outPiece(el, rot, ox, oy, oz) {
      var e = T.get(el.tpl);
      var pi = e.pal.length > 1 ? (hash4(0x9A1E7, ox, oy, oz) % e.pal.length) : 0;
      var p = { tpl: el.tpl, palIdx: pi, rot: rot & 3, ox: ox, oy: oy, oz: oz, writeAir: el.writeAir, procs: el.procs, proj: el.proj,
                seed: hash4(0x50EED, ox, oy, oz), finalOf: null };
      p.__box = JG.pieceBox(p);
      out.push(p);
      return p;
    }
    // vanilla: y = the heightmap at the START BOX's centre (first free block), minus the element's ground_level_delta (1)
    var gcx = (((sx0 + sx0 + s3[0] - 1) / 2) | 0), gcz = (((sz0 + sz0 + s3[2] - 1) / 2) | 0);
    var startY = opts.fixedY ? opts.y - 1 : Math.max(NS.Column.height(gcx, gcz), 63) + 1 - 1;   // #13926: a bastion is not projected to a heightmap (y 33, minus the ground_level_delta)
    var p0 = outPiece(startEl, startRot, sx0, startY, sz0);
    var b0 = p0.__box;
    if (opts.accept && !opts.accept(b0)) return null;   // #14697: vanilla asks the biome here, before the queue
    var cxm = ((b0.x1 + b0.x0) / 2) | 0, czm = ((b0.z1 + b0.z0) / 2) | 0;
    var shared = { x0: cxm - MAX_DIST, x1: cxm + MAX_DIST, y0: startY + 1 - MAX_DIST, y1: startY + 1 + MAX_DIST, z0: czm - MAX_DIST, z1: czm + MAX_DIST, subs: [b0] };
    var queue = [{ el: startEl, rot: startRot, box: b0, proj: startEl.proj, shape: shared, size: 0 }], head = 0;
    var hack = !opts.fixedY;   // #13926: vanilla passes bl=false for a bastion (BastionRemnantFeature), true for villages
    while (head < queue.length) {
      var P = queue[head++];
      var conns = collShuffle(connsOf(P.el, P.rot), rng);
      var local = null;
      var minY = P.box.y0;
      var pRigid = P.proj !== PROJ_TERRAIN;
      for (var ci = 0; ci < conns.length; ci++) {
        var c = conns[ci];
        var wx = P.box.x0 + c.x, wy = P.box.y0 + c.y, wz = P.box.z0 + c.z;
        var fx = wx + DX[c.front], fy = wy + DY[c.front], fz = wz + DZ[c.front];
        var pool = vpool(c.pool);
        if (!pool || (!pool.isEmpty && !pool.elements.length)) continue;
        var term = vpool(pool.fallback || 'empty');
        if (!term || (!term.isEmpty && !term.elements.length)) continue;
        var inParent = fx >= P.box.x0 && fx <= P.box.x1 && fy >= P.box.y0 && fy <= P.box.y1 && fz >= P.box.z0 && fz <= P.box.z1;
        var shape;
        if (inParent) {
          if (!local) local = { x0: P.box.x0, x1: P.box.x1, y0: P.box.y0, y1: P.box.y1, z0: P.box.z0, z1: P.box.z1, subs: [] };
          shape = local;
        } else shape = P.shape;
        var cands = [];
        if (P.size !== opts.depth && !pool.isEmpty) cands = cands.concat(fuShuffle(expanded(pool), rng));   // #13926: minecraft:empty has NO elements in vanilla, so no shuffle draw
        // measured vs the golden (#13941): the EMPTY terminator pool costs no draw (its shuffle is not observable in the server's stream)
        if (!term.isEmpty) cands = cands.concat(fuShuffle(expanded(term), rng));
        else cands.push(EMPTY_EL);
        var ground = -2147483648, placed = false;
        for (var ki = 0; ki < cands.length && !placed; ki++) {
          var cel = cands[ki];
          if (cel.kind === 'empty') break;
          var rots = collShuffle([0, 1, 2, 3], rng);
          for (var ri = 0; ri < 4 && !placed; ri++) {
            var rot2 = rots[ri], sz2 = [0, 0, 0];
            var c2s = collShuffle(connsOf(cel, rot2), rng);
            elSize(cel, rot2, sz2);
            var extra = 0;
            if (hack && sz2[1] <= 16) {
              for (var q = 0; q < c2s.length; q++) {
                var cq = c2s[q];
                var qx = cq.x + DX[cq.front], qy = cq.y + DY[cq.front], qz = cq.z + DZ[cq.front];
                if (qx < 0 || qy < 0 || qz < 0 || qx >= sz2[0] || qy >= sz2[1] || qz >= sz2[2]) continue;
                var pq = vpool(cq.pool), tq = pq ? vpool(pq.fallback || 'empty') : null;
                var hv = Math.max(highestY(pq), highestY(tq));
                if (hv > extra) extra = hv;
              }
            }
            for (var qi = 0; qi < c2s.length && !placed; qi++) {
              var c2 = c2s[qi];
              if (!(c.front === OPPOSITE[c2.front] && (c.joint !== 1 || c.top === c2.top) && c.target === c2.name)) continue;
              var cRigid = cel.proj !== PROJ_TERRAIN;
              var ox2 = fx - c2.x, oz2 = fz - c2.z, oy2;
              if (pRigid && cRigid) oy2 = fy - c2.y;
              else {
                if (ground === -2147483648) ground = Math.max(NS.Column.height(wx, wz), 63) + 1;
                oy2 = ground - c2.y;
              }
              var bx = { x0: ox2, y0: oy2, z0: oz2, x1: ox2 + sz2[0] - 1, y1: oy2 + sz2[1] - 1, z1: oz2 + sz2[2] - 1 };
              if (extra > 0) { var ny = oy2 + Math.max(extra + 1, bx.y1 - bx.y0); if (ny > bx.y1) bx.y1 = ny; }
              JG.reject.tried++;
              if (!freeFits(shape, bx)) { JG.reject.overlap++; continue; }
              shape.subs.push(bx);
              var tel = tplOfEl(cel);
              if (tel.kind === 'single') outPiece(tel, rot2, ox2, oy2, oz2).__box = bx;
              if (P.size + 1 <= opts.depth) queue.push({ el: cel, rot: rot2, box: bx, proj: cel.proj, shape: shape, size: P.size + 1 });
              placed = true;
            }
          }
        }
      }
    }
    stampPivot(out);
    return out;
  }

  /**
   * assemble(opts) -> the piece list, or null.
   *   opts: { pool, x, y, z, depth, rng, proj, groundY }
   *
   * `x, y, z` is where the start element's own bounding box is centred horizontally and where
   * its floor sits vertically. Every later piece is placed relative to it.
   */
  JG.assemble = function (opts) {
    if (opts.rotFirst) return assembleVanilla(opts);   // #13941: villages take vanilla's own order
    var rng = opts.rng;
    var startPool = poolOf(opts.pool);
    if (!startPool.elements.length) return null;

    var pieces = [];
    var boxes = [];
    var startRot = opts.rotFirst ? rng.nextInt(4) : -1;
    var order = drawOrder(startPool, rng);
    var startEl = null;
    if (startRot < 0) startRot = rng.nextInt(4);
    for (var oi = 0; oi < order.length; oi++) {
      var cand = startPool.elements[order[oi]].el;
      if (cand.kind === 'single') { startEl = cand; break; }
    }
    if (!startEl) return null;

    var sz3 = [0, 0, 0];
    var se = T.get(startEl.tpl);
    rotSize(se, startRot, sz3);
    var p0 = mkPiece(startEl, startRot,
                     opts.rotFirst ? opts.x - ((startRot === 1 || startRot === 2) ? sz3[0] - 1 : 0) : opts.x - (sz3[0] >> 1), opts.y,
                     opts.rotFirst ? opts.z - ((startRot === 2 || startRot === 3) ? sz3[2] - 1 : 0) : opts.z - (sz3[2] >> 1), rng);   // rotFirst: x,z is vanilla's pivot (the chunk's min corner); the box turns about it
    p0.__box = JG.pieceBox(p0);
    if (opts.accept && !opts.accept(p0.__box)) return null;   // #14697
    pieces.push(p0); boxes.push(p0.__box);

    var bound = { x0: opts.x - MAX_DIST, x1: opts.x + MAX_DIST,
                  z0: opts.z - MAX_DIST, z1: opts.z + MAX_DIST };

    // BFS over pieces; `depth` is vanilla's `size`
    var head = 0;
    var depthOf = [0];
    var dirs = [0, 0];
    while (head < pieces.length) {
      var cur = pieces[head], d = depthOf[head];
      head++;
      if (d >= opts.depth) continue;
      var ce = T.get(cur.tpl);
      for (var ji = 0; ji < ce.jig.length; ji++) {
        var j = ce.jig[ji];
        // the connector's world position and facing, after this piece's rotation
        var jx = j.pos % ce.sx, jy = (j.pos / (ce.sx * ce.sz)) | 0, jz = ((j.pos / ce.sx) | 0) % ce.sz;
        var wx = cur.ox + rotX(ce, cur.rot, jx, jz);
        var wz = cur.oz + rotZ(ce, cur.rot, jx, jz);
        var wy = cur.oy + jy;
        connectorDirs(j, cur.rot, dirs);
        var front = dirs[0];
        var fx = wx + DX[front], fy = wy + DY[front], fz = wz + DZ[front];
        // ⚠ A CONNECTOR MAY POINT INTO ITS OWN PIECE, AND THAT IS THE WHOLE OF WHY A VILLAGE HAS
        // HOUSES. A plains street tile is 16x2x16 and its `building_entrance` jigsaw sits at
        // local (8,1,6) — the MIDDLE of the tile, not its edge — so the block in front of it is
        // still inside the street's own bounding box, and a house attached there necessarily
        // overlaps the street. Tested against every placed box including the parent's, the
        // rejection rate was **4,347 of 4,398 candidates** and three seeds in a row produced a
        // village of fifty street tiles and not one building.
        //
        // Vanilla has a branch for exactly this (`JigsawPlacement.Placer.tryPlacingChildren`
        // takes the free space from the piece itself when `pieceBox.isInside(frontPos)`), and
        // this is that branch: when the front position is inside the parent, the parent's own box
        // is excluded from the overlap test and every other placed box still applies. A house may
        // therefore sit on the street tile that spawned it and may not sit on its neighbour.
        var selfMounted = cur.__box && fx >= cur.__box.x0 && fx <= cur.__box.x1 &&
                          fy >= cur.__box.y0 && fy <= cur.__box.y1 &&
                          fz >= cur.__box.z0 && fz <= cur.__box.z1;
        var attached = tryAttach(j, front, dirs[1], fx, fy, fz, pieces, boxes, depthOf, d, bound, rng, cur,
                                 selfMounted ? head - 1 : -1);
        if (!attached) JG.reject.nomatch++;
      }
    }
    stampPivot(pieces);
    return pieces;

    function mkPiece(el, rot, ox, oy, oz, r) {
      var e = T.get(el.tpl);
      // ⚠ `palettes` (plural) chosen PER PLACEMENT and seeded from the piece POSITION, which is
      // PLAN W15's own wording. Seeding from the rng instead would make the same house in the
      // same place take a different palette depending on how many pieces were placed before it.
      var pi = e.pal.length > 1 ? (hash4(0x9A1E7, ox, oy, oz) % e.pal.length) : 0;
      return { tpl: el.tpl, palIdx: pi, rot: rot & 3, ox: ox, oy: oy, oz: oz,
               writeAir: el.writeAir, procs: el.procs, proj: el.proj,
               seed: hash4(0x50EED, ox, oy, oz), finalOf: null };
    }

    function tryAttach(j, front, top, fx, fy, fz, pieces, boxes, depthOf, d, bound, r, parent, skipBox) {
      // ⚠ ONE HEIGHTMAP LOOKUP PER CONNECTOR, NOT PER CANDIDATE. `Column.height` is the whole
      // spline stack and this loop runs over every element of the pool, every jigsaw in it and
      // every rotation — a few thousand times per village. Calling it inside made gencheck's
      // window jump from 14.96 ms a chunk to 16.6; hoisted, it is one call. `fx`/`fz` cannot
      // change inside the loop, so the two are the same answer.
      var groundY = -2147483648;
      var pools = [j.pool];
      var tp = poolOf(j.pool);
      if (tp.fallback) pools.push(tp.fallback);
      for (var pi = 0; pi < pools.length; pi++) {
        var pool = poolOf(pools[pi]);
        var ord = drawOrder(pool, r);
        for (var oi2 = 0; oi2 < ord.length; oi2++) {
          var el = pool.elements[ord[oi2]].el;
          if (el.kind === 'list') el = el.subs[0];
          if (el.kind !== 'single') continue;
          var e2 = T.get(el.tpl);
          for (var jj = 0; jj < e2.jig.length; jj++) {
            var j2 = e2.jig[jj];
            // ⚠ the pair must match BOTH WAYS: their name is our target and their target is our
            // name. Matching one way lets a street connect to a roof.
            if (j2.name !== j.target || j2.target !== j.name) continue;
            // ⚠ ONE DRAW, THEN A CYCLE — not a fresh draw per attempt. The first version drew
            // `r.nextInt(4)` INSIDE the loop, so the four tries were four independent samples
            // rather than a permutation: the one rotation that fits was missed about a third of
            // the time, and a street's house connector is exactly the case where only one
            // rotation fits.
            var rbase = r.nextInt(4);
            for (var rr = 0; rr < 4; rr++) {
              var rot2 = (rbase + rr) & 3;
              connectorDirs(j2, rot2, dirs2);
              if (dirs2[0] !== OPPOSITE[front]) continue;
              // `aligned` also pins the roll about the connector axis; `rollable` does not
              if (j.joint === 1 && dirs2[1] !== top) continue;
              var jx2 = j2.pos % e2.sx, jy2 = (j2.pos / (e2.sx * e2.sz)) | 0, jz2 = ((j2.pos / e2.sx) | 0) % e2.sz;
              var ox2 = fx - rotX(e2, rot2, jx2, jz2);
              var oz2 = fz - rotZ(e2, rot2, jx2, jz2);
              // ── ⚠ `terrain_matching` IS BOTH: A VERTICAL FIT HERE **AND** A PER-COLUMN DRAPE
              // WHEN THE PIECE IS WRITTEN (D-216). PLAN W17 asks for *"paths that follow
              // contours — which is `projection: terrain_matching`, data, already fetched"*, and
              // vanilla answers it in two places, not one. `JigsawPlacement` is the first: a
              // terrain-matching child takes its Y from the heightmap AT ITS CONNECTOR instead
              // of inheriting its parent's, which is what makes a village street STEP down a
              // hill one tile at a time, and that is this line. `Projection.TERRAIN_MATCHING`'s
              // own `GravityProcessor` is the second, and it lives in `writePiece` — see the
              // note there.
              //
              // ⚠ THIS FILE USED TO CLAIM THE DRAPE WAS A MISTAKE, on the evidence that draping
              // once put air cells inside the ground — *"62 of one desert village's 467 house
              // floor columns ended up over a hole a street tile had just dug under them"*. The
              // hole was real; the diagnosis was one line off. A street tile is
              // `legacy_single_pool_element`, which in vanilla is the form that does NOT write
              // air, and this file had that rule inverted. Making the piece rigid did not stop
              // it writing air, it only stopped the air landing in the same place every time —
              // which is why the same 62-column failure was still there, wearing a different
              // shape, three sessions later (D-216).
              if (el.proj === PROJ_TERRAIN && groundY === -2147483648) groundY = NS.Column.height(fx, fz) + 1;
              var oy2 = (el.proj === PROJ_TERRAIN) ? (groundY - jy2) : (fy - jy2);
              var cand = mkPiece(el, rot2, ox2, oy2, oz2, r);
              var bx = JG.pieceBox(cand);
              JG.reject.tried++;
              if (bx.x0 < bound.x0 || bx.x1 > bound.x1 || bx.z0 < bound.z0 || bx.z1 > bound.z1) { JG.reject.bound++; continue; }
              if (bx.y0 < MINY + 1 || bx.y1 >= MINY + H) { JG.reject.world++; continue; }
              var hit = false;
              for (var b = 0; b < boxes.length; b++) if (b !== skipBox && boxesHit(boxes[b], bx)) { hit = true; break; }
              // #13925: a rigid piece may not be tucked UNDER another rigid piece's footprint (a house in the
              // hillside below the meeting point): its shave would hollow the plinth the upper piece stands on.
              if (!hit) {
                for (var b2 = 0; b2 < boxes.length; b2++) {
                  var ob2 = boxes[b2];
                  if (pieces[b2].proj === PROJ_TERRAIN || b2 === skipBox) continue;
                  if (bx.y1 < ob2.y0 && bx.x0 <= ob2.x1 && bx.x1 >= ob2.x0 && bx.z0 <= ob2.z1 && bx.z1 >= ob2.z0) { hit = true; break; }
                }
              }
              if (hit) { JG.reject.overlap++; continue; }
              cand.__box = bx;
              pieces.push(cand); boxes.push(bx); depthOf.push(d + 1);
              return true;
            }
          }
        }
      }
      return false;
    }
  };
  var dirs2 = [0, 0];

  JG.stats = function () {
    return { ready: JG.ready, pools: JG.pools ? Object.keys(JG.pools).length : 0,
             processors: JG.procs ? Object.keys(JG.procs).length : 0 };
  };
})(MCL);
