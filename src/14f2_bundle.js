// 14f2_bundle.js — #14603. BundleItem (.decomp/net/minecraft/item/BundleItem.java): onStackClicked, onClicked, use and
// their three sounds. A bundle stack keeps vanilla's `Items` list in `stack.t`: [{id, Count, tag, d}], newest first.
(function (NS) {
  var B = NS.Bundle = {};
  function I() { return NS.Inventory; }
  B.is = function (s) { return !!s && !I().isEmpty(s) && NS.Items.nameOf(s.i | 0) === 'bundle'; };
  var stackOf = function (e) { return I().stack(e.id, e.Count, e.d || 0, e.tag ? JSON.parse(JSON.stringify(e.tag)) : null); };
  var entries = function (b) { return (b && b.t && b.t.Items) || []; };
  /** Item.canBeNested: false only for shulker boxes (BlockItem override). */
  B.canNest = function (s) { return !/(^|_)shulker_box$/.test(NS.Items.nameOf(s.i | 0)); };
  /** getItemOccupancy: a bundle is 4 + its own; a hive with bees is 64; else 64 / max stack size. */
  B.itemOccupancy = function (s) {
    var nm = NS.Items.nameOf(s.i | 0);
    if (nm === 'bundle') return 4 + B.occupancy(s);
    var bt = (nm === 'beehive' || nm === 'bee_nest') && s.t && s.t.BlockEntityTag;
    if (bt && bt.Bees && bt.Bees.length) return 64;
    return (64 / I().maxStackSize(s)) | 0;
  };
  B.occupancy = function (b) {
    return entries(b).reduce(function (a, e) { var s = stackOf(e); return a + (I().isEmpty(s) ? 0 : B.itemOccupancy(s) * e.Count); }, 0);
  };
  var entryOf = function (s, n) {
    var e = { id: NS.Items.nameOf(s.i | 0), Count: n };
    if (s.d) e.d = s.d;
    if (s.t) e.tag = JSON.parse(JSON.stringify(s.t));
    return e;
  };
  /** addToBundle: returns how many went in (the caller shrinks the source). */
  B.add = function (bundle, s) {
    if (I().isEmpty(s) || !B.canNest(s)) return 0;
    var n = Math.min(s.n, ((64 - B.occupancy(bundle)) / B.itemOccupancy(s)) | 0);
    if (n <= 0) return 0;
    var t = bundle.t || (bundle.t = {}), list = t.Items || (t.Items = []), at = -1;
    if (NS.Items.nameOf(s.i | 0) !== 'bundle') {
      for (var i = 0; i < list.length; i++) if (I().isSameItemSameTags(stackOf(list[i]), s)) { at = i; break; }
    }
    if (at >= 0) { var m = list.splice(at, 1)[0]; m.Count += n; list.unshift(m); }
    else list.unshift(entryOf(s, n));
    return n;
  };
  function clear(bundle) {
    delete bundle.t.Items;
    if (!Object.keys(bundle.t).length) delete bundle.t;
  }
  B.removeFirst = function (bundle) {
    var list = entries(bundle);
    if (!list.length) return null;
    var e = list.shift();
    if (!list.length) clear(bundle);
    return stackOf(e);
  };
  /** play*Sound: Entity.playSound on the player, volume 0.8, pitch 0.8 + nextFloat * 0.4. */
  B.sound = function (ev, p) {
    if (!NS.Sound || !NS.Sound.entitySound) return;
    var P = p && p.x !== undefined ? p : NS.Player || {};
    NS.Sound.entitySound(ev, P.x, P.y, P.z, 0.8, 0.8 + Math.random() * 0.4, 'player');
  };
  /** ScreenHandler.tryItemClickBehaviourOverride, right click only: true when a bundle took the click. */
  B.click = function (m, sl, player) {
    var M = NS.Menu, carried = M.getCarried(m), there = M.slotGet(sl), got;
    if (B.is(carried)) {                                   // onStackClicked
      if (I().isEmpty(there)) {
        B.sound('item.bundle.remove_one', player);                     // vanilla plays it even for an empty bundle
        got = B.removeFirst(carried);
        if (got) { var rest = M.safeInsert(sl, got, got.n); if (rest && !I().isEmpty(rest)) B.add(carried, rest); }
      } else if (B.canNest(there)) {
        var max = ((64 - B.occupancy(carried)) / B.itemOccupancy(there)) | 0;
        got = max > 0 ? M.tryRemove(sl, there.n, max, player) : null;
        if (got) { if (sl.onTakeFn) sl.onTakeFn(player, got); if (B.add(carried, got) > 0) B.sound('item.bundle.insert', player); }
      }
      M.setCarried(m, carried);
      return true;
    }
    if (B.is(there) && M.slotMayPickup(sl, player) && M.slotMayPlace(sl, there)) {   // onClicked (canTakePartial)
      if (I().isEmpty(carried)) {
        got = B.removeFirst(there);
        if (got) { B.sound('item.bundle.remove_one', player); M.setCarried(m, got); }
      } else {
        var k = B.add(there, carried);
        if (k > 0) { B.sound('item.bundle.insert', player); carried.n -= k; M.setCarried(m, carried.n > 0 ? carried : null); }
      }
      return true;
    }
    return false;
  };
  /** BundleItem.use: throw out everything (dropItem(stack, true)). False when there is nothing to drop. */
  B.use = function (P, stack) {
    if (!B.is(stack) || !entries(stack).length) return false;
    var EL = NS.EntityList;
    entries(stack).forEach(function (e) {
      var s = stackOf(e);
      if (I().isEmpty(s) || !EL || !EL.dropStack) return;
      var r = Math.random() * 0.5, a = Math.random() * Math.PI * 2;   // PlayerEntity.dropItem(throwRandomly)
      EL.dropStack(P.x, P.y + (P.eyeHeight || P.EYE || 1.62) - 0.3, P.z, s.i, s.n, {
        vx: -Math.sin(a) * r, vy: 0.2, vz: Math.cos(a) * r, pickupDelay: P.DROP_PICKUP_DELAY, tag: s.t || undefined });
    });
    clear(stack);
    B.sound('item.bundle.drop_contents', P);
    return true;
  };
})(MCL);
