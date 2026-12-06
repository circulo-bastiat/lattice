// 15l2_jade.js — #13351 JADE-1: the overlay's PROVIDERS. Pure functions over engine state, no rendering, no DOM.
//
// Given what the crosshair targets (the same hit the game mines/attacks with) a provider returns
// plain `{ key, text }` lines. Every number is READ from the engine's own field (a furnace's
// `cookTime`, a mob's `health`), never recomputed, so the overlay cannot disagree with the game.
// Behaviour is our own description of vanilla; no mod code is used (Jade is CC BY-NC-SA).
//
//   Jade.blockLines(x, y, z, heldItem)   -> lines for the block at x,y,z
//   Jade.entityLines(e)                  -> lines for one entity
//   Jade.lines(hit, heldItem)            -> hit = { kind: 'block', x, y, z } | { kind: 'entity', e }
(function (NS) {
  'use strict';
  var J = NS.Jade = {};
  var CROPS = { wheat: 7, carrots: 7, potatoes: 7, beetroots: 3, nether_wart: 3, cocoa: 2, sweet_berry_bush: 3,
                melon_stem: 7, pumpkin_stem: 7, sapling: 1, torchflower_crop: 1 };

  function L(out, key, text) { out.push({ key: key, text: String(text) }); }
  function pct(n, d) { return d > 0 ? Math.floor(n * 100 / d) : 0; }
  function prop(state, name) {
    var R = NS.Reg, id = R.PROP[name];
    if (id === undefined) return null;
    var v = NS.States.propValue(state, id);
    return v < 0 ? null : R.valueNames[v];
  }
  function stackName(s) { return s && s.i != null ? NS.Text.itemName(NS.Items.nameOf(s.i)) : ''; }
  function stackLine(s) { return s.n + 'x ' + stackName(s); }
  function T(k) { return NS.Text.has(k) ? NS.Text.translate(k) : k; }

  J.TIER_TAGS = [['needs_diamond_tool', 'diamond'], ['needs_iron_tool', 'iron'], ['needs_stone_tool', 'stone']];
  J.TOOL_TAGS = [['mineable/pickaxe', 'pickaxe'], ['mineable/axe', 'axe'], ['mineable/shovel', 'shovel'], ['mineable/hoe', 'hoe']];

  /** harvest tool, minimum tier and whether the held item harvests it (vanilla `isCorrectToolForDrops`). */
  J.harvest = function (state, heldItem) {
    var b = NS.States.block[state], tool = null, tier = 'any', i, Tg = NS.Tags;
    for (i = 0; i < J.TOOL_TAGS.length; i++) if (Tg.blockIn(J.TOOL_TAGS[i][0], b)) { tool = J.TOOL_TAGS[i][1]; break; }
    for (i = 0; i < J.TIER_TAGS.length; i++) if (Tg.blockIn(J.TIER_TAGS[i][0], b)) { tier = J.TIER_TAGS[i][1]; break; }
    return { tool: tool, tier: tier, needsTool: NS.Reg.needsTool(b), can: NS.Mining.canHarvest(b, heldItem) };
  };

  J.blockLines = function (x, y, z, heldItem) {
    var out = [], W = NS.World, st = W.getBlock(x, y, z);
    if (!st) return out;
    var R = NS.Reg, name = R.names[NS.States.block[st]];
    L(out, 'name', NS.Text.blockName(name));
    var h = J.harvest(st, heldItem);
    if (h.needsTool || h.tool) {
      L(out, 'harvest', (h.tool || 'tool') + ' ' + h.tier);
      L(out, 'canHarvest', h.can ? 'yes' : 'no');
    }
    if (CROPS[name] !== undefined) {
      var a = prop(st, 'age'); if (a === null) a = prop(st, 'stage');
      if (a !== null) { var mx = CROPS[name]; L(out, 'growth', +a >= mx ? 'mature' : pct(+a, mx) + '%'); }
    }
    var e = NS.BlockEntities.get(x, y, z);
    if (!e) return out;
    var I = NS.Inventory;
    switch (e.type) {
      case 'furnace': case 'smoker': case 'blast_furnace':
        L(out, 'cook', pct(e.cookTime, e.cookTimeTotal) + '%');
        L(out, 'fuel', e.burnTime);
        break;
      case 'brewing_stand':
        L(out, 'brew', e.brewTime > 0 ? pct(NS.BlockEntities.BREW_TIME - e.brewTime, NS.BlockEntities.BREW_TIME) + '%' : '0%');
        L(out, 'fuel', e.fuel);
        break;
      case 'chest': case 'trapped_chest': case 'barrel': case 'hopper': case 'shulker_box': case 'dispenser': case 'dropper':
        var used = 0, items = e.items || [];
        for (var i = 0; i < items.length; i++) if (items[i] && !I.isEmpty(items[i])) { used++; L(out, 'slot', i + ':' + stackLine(items[i])); }
        L(out, 'slots', used + '/' + items.length);
        break;
      case 'jukebox': if (e.record) L(out, 'record', e.record); break;
      case 'beehive': case 'bee_nest': L(out, 'bees', (e.bees || []).length); L(out, 'honey', e.honeyLevel); break;
      case 'mob_spawner': if (e.entity) L(out, 'spawner', NS.Text.template('entity.minecraft.' + String(e.entity).replace(/^minecraft:/, ''))); break;
    }
    return out;
  };

  /** the wiki's jump-height fit for a horse's jumpStrength attribute, in blocks */
  J.jumpHeight = function (j) { return -0.1817584952 * j * j * j + 3.689713992 * j * j + 2.128599134 * j - 0.343930367; };
  J.speedBlocksPerSec = function (a) { return a * 43.17; };

  J.entityLines = function (e) {
    var out = [], bare = NS.Entities.bare(e.type);
    if (bare === 'item_frame' || bare === 'glow_item_frame') {
      L(out, 'name', NS.Text.template('entity.minecraft.' + bare));
      if (e.item) L(out, 'item', stackName(e.item));
      return out;
    }
    L(out, 'name', e.customName ? e.customName : NS.Text.template('entity.minecraft.' + bare));
    if (e.health !== undefined) {
      var mh = e.maxHealth !== undefined ? e.maxHealth : NS.Entities.maxHealth(bare);
      L(out, 'health', e.health + '/' + mh);
      var arm = NS.Equip && NS.Equip.armorOf ? NS.Equip.armorOf(e).armor : 0;
      if (arm > 0) L(out, 'armor', arm);
    }
    if (e.growAge !== undefined) {
      if (e.growAge < 0) L(out, 'baby', pct(-e.growAge, 24000) + '% to grow');   // 24000 = AgeableMob baby age
      else if (e.growAge > 0) L(out, 'breedCooldown', e.growAge);
    }
    if (e.effects) for (var k in e.effects) if (e.effects[k] && e.effects[k].duration > 0)
      L(out, 'effect', k + ' ' + (e.effects[k].amplifier + 1) + ' ' + e.effects[k].duration);
    if (e.jumpStrengthAttr !== undefined) L(out, 'jump', J.jumpHeight(e.jumpStrengthAttr).toFixed(2));
    if (e.movementSpeedAttr !== undefined) L(out, 'speed', J.speedBlocksPerSec(e.movementSpeedAttr).toFixed(2));
    return out;
  };

  J.lines = function (hit, heldItem) {
    if (!hit) return [];
    return hit.kind === 'entity' ? J.entityLines(hit.e) : J.blockLines(hit.x, hit.y, hit.z, heldItem);
  };
})(MCL);
