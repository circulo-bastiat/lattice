// NS.ChunkSerializer (#13574 slice 2): the "sections[].block_states" / "biomes" half of ChunkSerializer.serialize (.decomp 1.18.2).
// PalettedContainer.write: palette = BiMapPalette first-appearance order over the YZX-ordered cells; bits = PaletteProvider.getBits
// (blocks: 0 for one entry, else max(4, ceilLog2 n); biomes: ceilLog2 n); data = PackedIntegerArray (64/bits per long, no straddling,
// lowest index in the low bits), omitted when bits == 0. A block state is {Name, Properties?}; Properties is absent for property-less blocks.
(function (NS) {
  'use strict';
  var N = NS.Nbt, CS = NS.ChunkSerializer = {};
  function ceilLog2(n) { return n <= 1 ? 0 : 32 - Math.clz32(n - 1); }
  CS.ceilLog2 = ceilLog2;
  /** stateTag(state) -> {Name:'minecraft:x', Properties:{prop:'value'...}} for a registry real state. */
  CS.stateTag = function (state) {
    var R = NS.Reg, SR = NS.States, b = SR.block[state], t = N.compound();
    N.put(t, 'Name', N.string('minecraft:' + R.names[b]));
    if (R.propFirst[b + 1] > R.propFirst[b]) {
      var p = N.compound();
      for (var k = R.propFirst[b]; k < R.propFirst[b + 1]; k++) {
        var pid = R.propId[k];
        N.put(p, R.propNames[pid], N.string(R.valueNames[SR.propValue(state, pid)]));
      }
      N.put(t, 'Properties', p);
    }
    return t;
  };
  /** pack(indices, bits) -> BigInt[] exactly as PackedIntegerArray(bits, size, int[]) lays them out. */
  CS.pack = function (idx, bits) {
    var per = Math.floor(64 / bits), n = Math.ceil(idx.length / per), out = [], mask = (1n << BigInt(bits)) - 1n;
    for (var w = 0; w < n; w++) {
      var v = 0n;
      for (var j = 0; j < per && w * per + j < idx.length; j++) v |= (BigInt(idx[w * per + j]) & mask) << BigInt(j * bits);
      out.push(v);
    }
    return out;
  };
  function container(cells, entryTag, minBits) {
    var map = new Map(), order = [], idx = new Array(cells.length), i;
    for (i = 0; i < cells.length; i++) {
      var v = cells[i], id = map.get(v);
      if (id === undefined) { id = order.length; map.set(v, id); order.push(v); }
      idx[i] = id;
    }
    var c = N.compound(), bits = ceilLog2(order.length);
    N.put(c, 'palette', N.list(order.map(entryTag)));
    if (bits !== 0) N.put(c, 'data', N.longArray(CS.pack(idx, Math.max(minBits, bits))));
    return c;
  }
  /** blockStates(cells[4096] real states, YZX order) -> the section's block_states compound. */
  CS.blockStates = function (cells) { return container(cells, CS.stateTag, 4); };
  /** biomes(cells[64] ids, (y<<4|z<<2|x) order, names[id]) -> the section's biomes compound. */
  CS.biomes = function (cells, names) { return container(cells, function (b) { return N.string(names[b]); }, 1); };
  /** section(y, blockCells, biomeCells, biomeNames) -> one entry of the "sections" list (Y byte, block_states, biomes). */
  CS.section = function (y, blocks, biomeCells, biomeNames) {
    var s = N.compound();
    N.put(s, 'block_states', CS.blockStates(blocks)); N.put(s, 'biomes', CS.biomes(biomeCells, biomeNames)); N.put(s, 'Y', N.byte(y));
    return s;
  };
  // ---- chunk(): the top-level compound of ChunkSerializer.serialize for a LevelChunk (Status "full"; no entities/Lights/CarvingMasks, which are
  // PROTOCHUNK-only). Key order is vanilla's put order. Heightmap values are the stored "y + 1 - minY" ints, index x + z*16, 9 bits (ceilLog2(384+1)).
  // PostProcessing is one (empty) ShortList per section; structures is {starts:{}, References:{}} unless given.
  var HM_ORDER = ['WORLD_SURFACE_WG', 'WORLD_SURFACE', 'OCEAN_FLOOR_WG', 'OCEAN_FLOOR', 'MOTION_BLOCKING', 'MOTION_BLOCKING_NO_LEAVES'];
  var HM_FULL = { WORLD_SURFACE: 1, OCEAN_FLOOR: 1, MOTION_BLOCKING: 1, MOTION_BLOCKING_NO_LEAVES: 1 };   // ChunkStatus.POST_CARVER_HEIGHTMAPS
  CS.DATA_VERSION = 2975;
  CS.scheduledTick = function (t) {   // Tick.toNbt: i, x, y, z, t, p
    var c = N.compound();
    N.put(c, 'i', N.string(t.id)); N.put(c, 'x', N.int(t.x)); N.put(c, 'y', N.int(t.y)); N.put(c, 'z', N.int(t.z));
    N.put(c, 't', N.int(t.t | 0)); N.put(c, 'p', N.int(t.p | 0));
    return c;
  };
  // ---- block entities: BlockEntity.createNbtWithIdentifyingData = writeNbt fields, then id, x, y, z (.decomp BlockEntity 91-96).
  // Items: Inventories.writeNbt = list of {Slot byte, id, Count byte, tag?} for non-empty slots (always present, even when empty).
  function mc(n) { return n.indexOf(':') < 0 ? 'minecraft:' + n : n; }
  /** itemStack(j, slot) j = Inventory.stackToJSON record {n,c?,d?,t?} -> {Slot?, id, Count, tag?} (damage is tag.Damage int). */
  CS.itemStack = function (j, slot) {
    var c = N.compound();
    if (slot !== undefined) N.put(c, 'Slot', N.byte(slot));
    N.put(c, 'id', N.string(mc(j.n))); N.put(c, 'Count', N.byte(j.c === undefined ? 1 : j.c));
    if (j.t || j.d) { var t = j.t ? N.fromJs(j.t) : N.compound(); if (j.d) N.put(t, 'Damage', N.int(j.d)); N.put(c, 'tag', t); }
    return c;
  };
  CS.items = function (c, arr) {
    var l = [];
    (arr || []).forEach(function (j, i) { if (j) l.push(CS.itemStack(j, i)); });
    N.put(c, 'Items', N.list(l));
  };
  var SIGN_KEYS = ['Text1', 'Text2', 'Text3', 'Text4'];
  var FURNACES = { furnace: 1, blast_furnace: 1, smoker: 1 };
  var ITEMS = { chest: 1, trapped_chest: 1, barrel: 1, shulker_box: 1, hopper: 1, dropper: 1, dispenser: 1 };
  /** blockEntity(rec) rec = BE.serializeAll record {x,y,z,type,items?,...fields} -> the block_entities list entry (chest/barrel/hopper/dropper/dispenser/shulker, furnaces, signs). */
  CS.blockEntity = function (rec) {
    var c = N.compound(), ty = rec.type;
    if (FURNACES[ty]) {
      N.put(c, 'BurnTime', N.short(rec.burnTime | 0)); N.put(c, 'CookTime', N.short(rec.cookTime | 0)); N.put(c, 'CookTimeTotal', N.short(rec.cookTimeTotal | 0));
      CS.items(c, rec.items);
      var ru = N.compound(), u = rec.recipesUsed || {};
      Object.keys(u).forEach(function (k) { N.put(ru, mc(k), N.int(typeof u[k] === 'object' ? u[k].n : u[k])); });
      N.put(c, 'RecipesUsed', ru);
    } else if (ITEMS[ty]) {
      CS.items(c, rec.items);
    } else if (ty === 'sign') {
      for (var i = 0; i < 4; i++) N.put(c, SIGN_KEYS[i], N.string(JSON.stringify({ text: (rec.lines && rec.lines[i]) || '' })));
      N.put(c, 'Color', N.string(rec.color || 'black')); N.put(c, 'GlowingText', N.byte(rec.glowing ? 1 : 0));
    }
    N.put(c, 'id', N.string(mc(ty))); N.put(c, 'x', N.int(rec.x)); N.put(c, 'y', N.int(rec.y)); N.put(c, 'z', N.int(rec.z));
    return c;
  };
  // ---- entities: Entity.saveSelfNbt = "id" then Entity.writeNbt, whose writeCustomDataToNbt chain runs Living -> Mob -> (Passive -> Animal -> Tameable -> Wolf |
  // Passive -> Merchant -> Villager), each class appending its own keys (.decomp Entity/LivingEntity/MobEntity/PassiveEntity/AnimalEntity/TameableEntity/WolfEntity/
  // MerchantEntity/VillagerEntity). UUIDs are 4-int arrays (NbtHelper.fromUuid). Brain is "{memories:{}}" for a mob with no memories.
  function uuidTag(u) {
    var h = String(u).replace(/-/g, ''); if (h.length !== 32) throw new Error('bad uuid ' + u);
    var a = []; for (var i = 0; i < 4; i++) a.push(parseInt(h.substr(i * 8, 8), 16) | 0);
    return N.intArray(a);
  }
  CS.uuid = uuidTag;
  function dlist(a, f) { return N.list(a.map(function (v) { return f(v); })); }
  function stackOrEmpty(j) { return j ? CS.itemStack(j) : CS.itemStack({ n: 'air', c: 0 }); }
  /** offers(list) = TradeOfferList.toNbt {Recipes:[{buy, sell, buyB, uses, maxUses, rewardExp, xp, priceMultiplier, specialPrice, demand}]} (empty slots are air x0). */
  CS.offers = function (list) {
    var rs = list.map(function (o) {
      var c = N.compound();
      N.put(c, 'buy', stackOrEmpty(o.buy)); N.put(c, 'sell', stackOrEmpty(o.sell)); N.put(c, 'buyB', stackOrEmpty(o.buyB));
      N.put(c, 'uses', N.int(o.uses | 0)); N.put(c, 'maxUses', N.int(o.maxUses === undefined ? 4 : o.maxUses));
      N.put(c, 'rewardExp', N.byte(o.rewardExp === false ? 0 : 1)); N.put(c, 'xp', N.int(o.xp === undefined ? 1 : o.xp));
      N.put(c, 'priceMultiplier', N.float(o.priceMultiplier || 0)); N.put(c, 'specialPrice', N.int(o.specialPrice | 0)); N.put(c, 'demand', N.int(o.demand | 0));
      return c;
    });
    var c = N.compound(); N.put(c, 'Recipes', N.list(rs)); return c;
  };
  var PASSIVE = { wolf: 1, villager: 1 }, TAMEABLE = { wolf: 1 }, MERCHANT = { villager: 1 };
  /** entity(rec) rec = {type, pos:[x,y,z], uuid, health, attributes:[{name,base}], age, owner?, sitting?, collarColor?, angerTime?, villagerData?, offers?, ...} */
  CS.entity = function (r) {
    var c = N.compound(), ty = r.type, i, p = r.pos, m = r.motion || [0, 0, 0], ro = r.rotation || [0, 0];
    N.put(c, 'id', N.string(mc(ty)));
    N.put(c, 'Pos', dlist(p, N.double)); N.put(c, 'Motion', dlist(m, N.double)); N.put(c, 'Rotation', dlist(ro, N.float));
    N.put(c, 'FallDistance', N.float(r.fallDistance || 0)); N.put(c, 'Fire', N.short(r.fire === undefined ? -1 : r.fire)); N.put(c, 'Air', N.short(r.air === undefined ? 300 : r.air));
    N.put(c, 'OnGround', N.byte(r.onGround ? 1 : 0)); N.put(c, 'Invulnerable', N.byte(r.invulnerable ? 1 : 0)); N.put(c, 'PortalCooldown', N.int(r.portalCooldown | 0));
    N.put(c, 'UUID', uuidTag(r.uuid));
    if (r.customName) N.put(c, 'CustomName', N.string(JSON.stringify({ text: r.customName })));
    if (r.customNameVisible) N.put(c, 'CustomNameVisible', N.byte(1));
    if (r.silent) N.put(c, 'Silent', N.byte(1));
    if (r.noGravity) N.put(c, 'NoGravity', N.byte(1));
    if (r.glowing) N.put(c, 'Glowing', N.byte(1));
    if (r.ticksFrozen > 0) N.put(c, 'TicksFrozen', N.int(r.ticksFrozen));
    if (r.tags && r.tags.length) N.put(c, 'Tags', N.list(r.tags.map(N.string)));
    // LivingEntity
    N.put(c, 'Health', N.float(r.health)); N.put(c, 'HurtTime', N.short(r.hurtTime | 0)); N.put(c, 'HurtByTimestamp', N.int(r.hurtByTimestamp | 0));
    N.put(c, 'DeathTime', N.short(r.deathTime | 0)); N.put(c, 'AbsorptionAmount', N.float(r.absorption || 0));
    N.put(c, 'Attributes', N.list((r.attributes || []).map(function (a) { var t = N.compound(); N.put(t, 'Name', N.string(mc(a.name))); N.put(t, 'Base', N.double(a.base)); return t; })));
    if (r.activeEffects && r.activeEffects.length) N.put(c, 'ActiveEffects', N.list(r.activeEffects));
    N.put(c, 'FallFlying', N.byte(r.fallFlying ? 1 : 0));
    var br = N.compound(); N.put(br, 'memories', N.compound()); N.put(c, 'Brain', br);
    // MobEntity
    N.put(c, 'CanPickUpLoot', N.byte(r.canPickUpLoot ? 1 : 0)); N.put(c, 'PersistenceRequired', N.byte(r.persistent ? 1 : 0));
    function slots(a, n) { var l = []; for (var k = 0; k < n; k++) l.push(a && a[k] ? CS.itemStack(a[k]) : N.compound()); return N.list(l); }
    N.put(c, 'ArmorItems', slots(r.armorItems, 4)); N.put(c, 'HandItems', slots(r.handItems, 2));
    N.put(c, 'ArmorDropChances', N.list([0, 1, 2, 3].map(function (k) { return N.float(r.armorDropChances ? r.armorDropChances[k] : 0.085); })));
    N.put(c, 'HandDropChances', N.list([0, 1].map(function (k) { return N.float(r.handDropChances ? r.handDropChances[k] : 0.085); })));
    N.put(c, 'LeftHanded', N.byte(r.leftHanded ? 1 : 0));
    if (r.noAi) N.put(c, 'NoAI', N.byte(1));
    if (PASSIVE[ty]) {
      N.put(c, 'Age', N.int(r.age | 0)); N.put(c, 'ForcedAge', N.int(r.forcedAge | 0));
      if (MERCHANT[ty]) {
        if (r.offers && r.offers.length) N.put(c, 'Offers', CS.offers(r.offers));
        N.put(c, 'Inventory', slots(null, 0)); if (r.inventory) { var inv = []; r.inventory.forEach(function (j) { if (j) inv.push(CS.itemStack(j)); }); N.put(c, 'Inventory', N.list(inv)); }
      }
    }
    if (TAMEABLE[ty]) {
      N.put(c, 'InLove', N.int(r.inLove | 0)); if (r.loveCause) N.put(c, 'LoveCause', uuidTag(r.loveCause));
      if (r.owner) N.put(c, 'Owner', uuidTag(r.owner));
      N.put(c, 'Sitting', N.byte(r.sitting ? 1 : 0));
      N.put(c, 'CollarColor', N.byte(r.collarColor === undefined ? 14 : r.collarColor));
      N.put(c, 'AngerTime', N.int(r.angerTime | 0)); if (r.angryAt) N.put(c, 'AngryAt', uuidTag(r.angryAt));
    }
    if (MERCHANT[ty]) {
      var vd = r.villagerData || {}, d = N.compound();
      N.put(d, 'type', N.string(mc(vd.type || 'plains'))); N.put(d, 'profession', N.string(mc(vd.profession || 'none'))); N.put(d, 'level', N.int(vd.level || 1));
      N.put(c, 'VillagerData', d); N.put(c, 'FoodLevel', N.byte(r.foodLevel | 0));
      N.put(c, 'Gossips', N.list(r.gossips || [])); N.put(c, 'Xp', N.int(r.xp | 0));
      N.put(c, 'LastRestock', N.long(r.lastRestock || 0)); N.put(c, 'LastGossipDecay', N.long(r.lastGossipDecay || 0)); N.put(c, 'RestocksToday', N.int(r.restocksToday | 0));
      if (r.natural) N.put(c, 'AssignProfessionWhenSpawned', N.byte(1));
    }
    return c;
  };
  CS.chunk = function (o) {
    var c = N.compound(), minSec = o.minSection === undefined ? -4 : o.minSection, nsec = o.sectionCount || 24, i;
    N.put(c, 'DataVersion', N.int(CS.DATA_VERSION)); N.put(c, 'xPos', N.int(o.x)); N.put(c, 'yPos', N.int(minSec)); N.put(c, 'zPos', N.int(o.z));
    N.put(c, 'LastUpdate', N.long(o.time || 0)); N.put(c, 'InhabitedTime', N.long(o.inhabited || 0));
    N.put(c, 'Status', N.string('full'));
    N.put(c, 'sections', N.list(o.sections || []));
    if (o.isLightOn) N.put(c, 'isLightOn', N.byte(1));
    N.put(c, 'block_entities', N.list(o.blockEntities || []));
    N.put(c, 'block_ticks', N.list((o.blockTicks || []).map(CS.scheduledTick)));
    N.put(c, 'fluid_ticks', N.list((o.fluidTicks || []).map(CS.scheduledTick)));
    var pp = []; for (i = 0; i < nsec; i++) pp.push(N.list([]));
    N.put(c, 'PostProcessing', N.list(pp));
    var hm = N.compound(), h = o.heightmaps || {};
    HM_ORDER.forEach(function (k) { if (HM_FULL[k] && h[k]) N.put(hm, k, N.longArray(CS.pack(h[k], 9))); });
    N.put(c, 'Heightmaps', hm);
    var st = N.compound(); N.put(st, 'starts', N.compound()); N.put(st, 'References', N.compound());
    N.put(c, 'structures', st);
    return c;
  };
})(MCL);
