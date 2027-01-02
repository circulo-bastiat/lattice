// 07pr_mapstate.js — #14174: the live map store behind a held filled_map (MapState + FilledMapItem.inventoryTick / onCraft,
// .decomp/net/minecraft/item/FilledMapItem.java, item/map/MapState.java). Pixels come from MC.updateColors (07pq).
// The stack tag carries {map: id, scale, x, z, dimension, locked}; a cartographer's map carries {target} and no `map`.
(function (NS) {
  'use strict';
  var MS = NS.MapState = { maps: {}, next: 0, trackers: {} };
  MS.nextId = function () { return MS.next++; };
  MS.reset = function () { MS.maps = {}; MS.next = 0; MS.trackers = {}; };

  function create(tag, x, z) {
    var scale = Math.max(0, Math.min(4, tag.scale | 0)), t = tag.target;
    var c = NS.MapContent.center(t ? t.x : tag.x !== undefined ? tag.x : x, t ? t.z : tag.z !== undefined ? tag.z : z, scale);
    var st = { scale: scale, x: c.x, z: c.z, dimension: tag.dimension || 'overworld', locked: !!tag.locked,
      colors: new Uint8Array(16384) };
    var pre = t && NS.MapContent.colorsFor(tag);   // the cartographer's sketch (fillExplorationMap)
    if (pre) st.colors.set(pre);
    return st;
  }

  /** The state for a filled_map stack, made on first sight. Applies the cartography table's pending
   *  `map_to_lock` / `map_scale_direction` as a NEW map (FilledMapItem.onCraft). Returns {id, state} or null. */
  MS.of = function (stack, x, z) {
    var tag = stack && stack.t;
    if (!tag) return null;
    var id = tag.map;
    if (id !== undefined && id >= MS.next) MS.next = id + 1;
    var st = id !== undefined ? MS.maps[id] : null;
    if (!st) {
      if (id === undefined) id = MS.nextId();
      st = MS.maps[id] = create(tag, x, z);
      if (tag.map === undefined) stack.t = tag = Object.assign({}, tag, { map: id });
    }
    // the crafting table's mapextending recipe only raises tag.scale: that is a zoom too
    var zoom = tag.map_scale_direction || (tag.scale !== undefined && (tag.scale | 0) > st.scale ? (tag.scale | 0) - st.scale : 0);
    if (tag.map_to_lock || zoom) {
      var nt = Object.assign({}, tag), ns;
      delete nt.map_to_lock; delete nt.map_scale_direction;
      if (tag.map_to_lock) ns = { scale: st.scale, x: st.x, z: st.z, dimension: st.dimension, locked: true, colors: st.colors.slice() };
      else ns = create({ scale: st.scale + zoom, x: st.x, z: st.z, dimension: st.dimension }, x, z);
      if (tag.map_to_lock && st.ic) ns.ic = JSON.parse(JSON.stringify(st.ic));   // MapState.copy keeps the markers
      id = MS.nextId(); st = MS.maps[id] = ns;
      nt.map = id; nt.scale = ns.scale; nt.x = ns.x; nt.z = ns.z; nt.locked = ns.locked;
      stack.t = nt;
    }
    return { id: id, state: st };
  };

  /** MapState's icon bookkeeping (banners, frames) for a stored state, made on first use. */
  MS.icons = function (st) { return st.ic || (st.ic = NS.MapMarkers.newIconState(st.scale, st.x, st.z, false)); };

  /** MapBannerMarker.fromWorldBlock: the banner at (x,y,z) as {pos, color, name}, or null. */
  MS.bannerAt = function (x, y, z) {
    var n = String(NS.States.name(NS.World.getBlock(x, y, z)) || '').replace(/^minecraft:/, ''), m = /^(\w+?)(_wall)?_banner$/.exec(n);
    if (!m) return null;
    var BE = NS.BlockEntities, e = BE && BE.ready ? BE.get(x, y, z) : null;
    return { pos: { x: x, y: y, z: z }, color: m[1], name: e && e.customName != null ? NS.MapMarkers.nameFromJson(e.customName) : null };
  };

  /** FilledMapItem.useOnBlock on a banner: toggles its marker. False is vanilla's FAIL (outside the map, 256 icons). */
  MS.useOnBanner = function (stack, P, x, y, z) {
    var m = MS.of(stack, Math.floor(P.x), Math.floor(P.z));
    return !!m && NS.MapMarkers.addBanner(MS.icons(m.state), MS.bannerAt(x, y, z), x, z);
  };

  /** MapState.update's frame branch for every item frame holding a map (EntityTrackerEntry: every 10 ticks). */
  MS.scanFrames = function (list) {
    (list || []).forEach(function (e) {
      if (!e || e.removed || (e.type !== 'item_frame' && e.type !== 'glow_item_frame') || !e.item || !e.item.t || !e.attachmentPos) return;
      var st = MS.maps[e.item.t.map];
      if (st) NS.MapMarkers.updateFrame(MS.icons(st), { pos: e.attachmentPos, facing: e.facing < 4 ? e.facing : -1, id: e.id });
    });
  };
  /** ItemFrameEntity.removeFromFrame: the map left its frame. */
  MS.frameRemoved = function (e) {
    var st = e && e.item && e.item.t && MS.maps[e.item.t.map];
    if (st && e.attachmentPos) NS.MapMarkers.removeFrame(MS.icons(st), e.attachmentPos, e.id);
  };

  /** Every icon but the player's: the stored banners and frames, and the explorer map's destination (its Decorations tag). */
  MS.iconList = function (st, tag) {
    var MM = NS.MapMarkers, out = st.ic ? Object.keys(st.ic.icons).map(function (k) { return st.ic.icons[k]; }) : [];
    if (tag && tag.target && tag.decorationType >= 0) {
      var d = MM.placeIcon(tag.decorationType, st.scale, st.x, st.z, tag.target.x, tag.target.z, 180, true);
      if (d) out.push(d);
    }
    return out;
  };

  var frameClock = 0;
  /** FilledMapItem.inventoryTick over the two hands: an unlocked map in its own dimension rescans. */
  MS.tick = function (P, env) {
    if (frameClock++ % 10 === 0 && NS.EntityList) MS.scanFrames(NS.EntityList.list);
    var inv = P.inventory, Iv = NS.Inventory, It = NS.Items;
    if (!inv || !inv.slots) return;
    var id = It.of('filled_map'), dim = (NS.Dim && NS.Dim.cur) || 'overworld', done = {};
    [P.slot, Iv.OFFHAND].forEach(function (slot) {
      var s = inv.slots[slot];
      if (!s || s.i !== id) return;
      var m = MS.of(s, Math.floor(P.x), Math.floor(P.z));
      if (!m || done[m.id] || m.state.locked || m.state.dimension.replace('the_', '') !== String(dim).replace('the_', '')) return;
      done[m.id] = 1;
      var st = m.state;
      // MapState.removeBanner: a broken/changed banner loses its marker (only where the chunk is loaded)
      if (st.ic) Object.keys(st.ic.banners).forEach(function (k) {
        var p = st.ic.banners[k].pos;
        if (NS.World.heightAt(p.x, p.z) >= (NS.CFG ? NS.CFG.WORLD_MIN_Y : -64)) NS.MapMarkers.removeBanner(st.ic, function (q) { return MS.bannerAt(q.x, q.y, q.z); }, p.x, p.z);
      });
      var tr = MS.trackers[m.id] || (MS.trackers[m.id] = { n: 0 });
      var view = { scale: st.scale, centerX: st.x, centerZ: st.z, colors: st.colors };
      NS.MapContent.updateColors(env || NS.MapContent.worldEnv(NS.World, NS.States, NS.Reg, /nether/.test(dim)), view, tr, P.x, P.z);
    });
  };

  /** The player's arrow (MapState.update): engine yaw 0 faces north, vanilla yaw 0 south. */
  MS.playerIcon = function (st, P) {
    return NS.MapMarkers.placeIcon(0, st.scale, st.x, st.z, P.x, P.z, ((P.yaw || 0) * 180 / Math.PI + 180) % 360, false);
  };

  MS.toJSON = function () {
    var ids = Object.keys(MS.maps);
    if (!ids.length) return undefined;
    var o = { next: MS.next, maps: {} };
    ids.forEach(function (k) {
      var st = MS.maps[k], s = '', i;
      for (i = 0; i < 16384; i += 4096) s += String.fromCharCode.apply(null, st.colors.subarray(i, i + 4096));
      o.maps[k] = { scale: st.scale, x: st.x, z: st.z, dimension: st.dimension, locked: st.locked, colors: btoa(s) };
      if (st.ic) o.maps[k].ic = JSON.parse(JSON.stringify(st.ic));
    });
    return o;
  };
  MS.fromJSON = function (o) {
    MS.reset();
    if (!o || !o.maps) return;
    MS.next = o.next | 0;
    Object.keys(o.maps).forEach(function (k) {
      var r = o.maps[k], s = atob(r.colors), u = new Uint8Array(16384);
      for (var i = 0; i < s.length && i < 16384; i++) u[i] = s.charCodeAt(i);
      MS.maps[k] = { scale: r.scale | 0, x: r.x | 0, z: r.z | 0, dimension: r.dimension, locked: !!r.locked, colors: u };
      if (r.ic) MS.maps[k].ic = JSON.parse(JSON.stringify(r.ic));
    });
  };
})(MCL);
