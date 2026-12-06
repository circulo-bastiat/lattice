// 07pp_bookitems.js — #11737 (AUDIT-MAP net/minecraft/item/KnowledgeBookItem, CommandBlockItem; BookItem is ET.info 'book').
// KnowledgeBookItem.use: the book is spent (unless creative) BEFORE its `Recipes` list is read; a missing/non-list tag, or ANY
// id that is not a recipe, fails the use (nothing unlocked); otherwise every recipe is unlocked and the stat counted.
// CommandBlockItem.getPlacementState: a player who is not creative + op level 2 gets null (the block is not placed).
(function (NS) {
  'use strict';
  var BI = NS.BookItems = {};
  var CMD = { command_block: 1, chain_command_block: 1, repeating_command_block: 1 };
  /** PlayerEntity.isCreativeLevelTwoOp: creative mode and permission level >= 2 (cheats on). */
  BI.isCreativeLevelTwoOp = function (P) { return !!P && !!P.instabuild && !(NS.Save && NS.Save.cheats === false); };
  /** CommandBlockItem.getPlacementState gate: may this player place this item's block? */
  BI.mayPlace = function (P, name) { return !CMD[name] || BI.isCreativeLevelTwoOp(P); };
  /** KnowledgeBookItem.use -> 'success' | 'fail'. `stack.t.Recipes` is a list of ids. */
  BI.knowledgeUse = function (P, stack, spend) {
    var L = stack && stack.t && stack.t.Recipes;
    if (!P.instabuild && spend) spend();
    if (!Array.isArray(L)) return 'fail';
    var R = NS.Recipes, ids = [];
    for (var i = 0; i < L.length; i++) {
      var id = String(L[i]);
      if (id.indexOf(':') >= 0) { if (id.slice(0, 10) !== 'minecraft:') return 'fail'; id = id.slice(10); }
      if (!R || !R.byId || !R.byId[id]) return 'fail';
      ids.push(id);
    }
    if (NS.Adv && NS.Adv.unlockRecipes) NS.Adv.unlockRecipes(P, ids);
    return 'success';
  };
  // EmptyMapItem.use: unless creative the empty map is spent, the stat counted, a sound played, and FilledMapItem.createMap
  // (scale 0, trackingPosition true, unlimitedTracking false) is handed over: it REPLACES a now-empty stack, else it goes to
  // the inventory (dropped when full) and the remaining empties are kept. `env`: {nextId(), center(x, z, scale), give(stack)->bool, drop(stack), sound()}.
  var _seq = 0;
  BI.emptyMapUse = function (P, stack, env, spend) {
    if (!P.instabuild && spend) spend();
    if (env.sound) env.sound();
    var id = env.nextId ? env.nextId() : _seq++;
    var tag = { map: id, scale: 0, dimension: 'overworld', trackingPosition: true, unlimitedTracking: false,
      x: 0, z: 0 };
    var c = env.center(Math.floor(P.x), Math.floor(P.z), 0); tag.x = c.x; tag.z = c.z;
    var made = { name: 'filled_map', n: 1, tag: tag };
    if (env.remaining() <= 0) return { result: 'consume', replace: made };
    if (!env.give(made)) env.drop(made);
    return { result: 'consume', replace: null };
  };
  // ItemUsageContext: what an item's useOnBlock sees - player, stack, clicked cell (BlockHitResult.getBlockPos), face
  // (getSide), exact hit point (getHitPos), and shouldCancelInteraction (the player is sneaking). `P` is the player, whose
  // target fields (tx/ty/tz, tface, thx/thy/thz) are the BlockHitResult.
  BI.usageContext = function (P, stack) {
    var pos = { x: P.tx | 0, y: P.ty | 0, z: P.tz | 0 }, hit = { x: P.thx, y: P.thy, z: P.thz };
    return { getPlayer: function () { return P; }, getStack: function () { return stack; },
      getBlockPos: function () { return pos; }, getSide: function () { return P.tface; }, getHitPos: function () { return hit; },
      shouldCancelInteraction: function () { return !!P.crouching; } };
  };
  // FireworkStarItem.appendFireworkTooltip: shape, colours (named dye or "custom"), "Fade to" list, Trail, Flicker; all gray.
  // Returns [{text, rgb:0xAAAAAA}] with text as a translation key + args resolved through `tr(key, args)`.
  var SHAPES = ['small_ball', 'large_ball', 'star', 'creeper', 'burst'];
  BI.fireworkTooltip = function (ex, tr) {
    var out = [], G = 0xAAAAAA, dy = (NS.Recipes && NS.Recipes.dyes) || {};
    function col(c) {
      for (var k in dy) if ((dy[k].firework | 0) === (c | 0)) return tr('item.minecraft.firework_star.' + k);
      return tr('item.minecraft.firework_star.custom_color');
    }
    function list(a) { var r = []; for (var i = 0; i < a.length; i++) r.push(col(a[i])); return r.join(', '); }
    var ty = ex.Type | 0; if (ty < 0 || ty > 4) ty = 0;
    out.push({ text: tr('item.minecraft.firework_star.shape.' + SHAPES[ty]), rgb: G });
    if (ex.Colors && ex.Colors.length) out.push({ text: list(ex.Colors), rgb: G });
    if (ex.FadeColors && ex.FadeColors.length) out.push({ text: tr('item.minecraft.firework_star.fade_to') + ' ' + list(ex.FadeColors), rgb: G });
    if (ex.Trail) out.push({ text: tr('item.minecraft.firework_star.trail'), rgb: G });
    if (ex.Flicker) out.push({ text: tr('item.minecraft.firework_star.flicker'), rgb: G });
    return out;
  };
})(MCL);
