// 07pn_mapmarkers.js — #11737 (AUDIT-MAP net/minecraft/item). Ports, from .decomp 1.18.2:
//   MapIcon / MapIcon.Type (item/map/MapIcon.java: 27 types, id = ordinal, alwaysRender, tint, count-limit flag),
//   MapBannerMarker (getKey, getIconType by DyeColor, getNbt/fromNbt), MapFrameMarker (getKey, toNbt/fromNbt),
//   ToolMaterial (ToolMaterials.java: mining level, durability, speed, attack bonus, enchantability) and
//   ArmorMaterial (ArmorMaterials.java: base durability multiplier, protection per slot, toughness, knockback resistance).
// Loaded after 07pm_mapcontent.js; 07p_trade.js reads NS.MapMarkers.typeId for the cartographer's map decoration.
(function (NS) {
  'use strict';
  var MM = NS.MapMarkers = {};

  // MapIcon.Type, in enum order: [name, alwaysRender, tintColor(-1 none), countLimited]
  MM.TYPES = [['player', 0, -1, 1], ['frame', 1, -1, 1], ['red_marker', 0, -1, 1], ['blue_marker', 0, -1, 1],
    ['target_x', 1, -1, 0], ['target_point', 1, -1, 0], ['player_off_map', 0, -1, 1], ['player_off_limits', 0, -1, 1],
    ['mansion', 1, 5393476, 0], ['monument', 1, 3830373, 0],
    ['banner_white', 1, -1, 1], ['banner_orange', 1, -1, 1], ['banner_magenta', 1, -1, 1], ['banner_light_blue', 1, -1, 1],
    ['banner_yellow', 1, -1, 1], ['banner_lime', 1, -1, 1], ['banner_pink', 1, -1, 1], ['banner_gray', 1, -1, 1],
    ['banner_light_gray', 1, -1, 1], ['banner_cyan', 1, -1, 1], ['banner_purple', 1, -1, 1], ['banner_blue', 1, -1, 1],
    ['banner_brown', 1, -1, 1], ['banner_green', 1, -1, 1], ['banner_red', 1, -1, 1], ['banner_black', 1, -1, 1],
    ['red_x', 1, -1, 0]];
  /** MapIcon.Type.getId by name (-1 unknown). */
  MM.typeId = function (name) { for (var i = 0; i < MM.TYPES.length; i++) if (MM.TYPES[i][0] === name) return i; return -1; };
  /** MapIcon.Type.byId: clamps to the table like MathHelper.clamp. */
  MM.byId = function (id) { id = id < 0 ? 0 : id > MM.TYPES.length - 1 ? MM.TYPES.length - 1 : id | 0; var t = MM.TYPES[id]; return { id: id, name: t[0], alwaysRender: !!t[1], tint: t[2], hasTint: t[2] >= 0, countLimited: !!t[3] }; };

  // MapIcon: type, x, z, rotation (&15), text. equals/hashCode per MapIcon.java.
  MM.icon = function (type, x, z, rot, text) { return { type: type, x: x | 0, z: z | 0, rotation: rot & 15, text: text == null ? null : text }; };
  MM.iconEquals = function (a, b) { return a.type === b.type && a.rotation === b.rotation && a.x === b.x && a.z === b.z && a.text === b.text; };

  // DyeColor order (white..black), as the 16 banner icon types follow it.
  MM.DYES = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
  /** MapBannerMarker.getKey */
  MM.bannerKey = function (p) { return 'banner-' + p.x + ',' + p.y + ',' + p.z; };
  /** MapBannerMarker.getIconType: unknown colour -> BANNER_BLACK (the switch default). */
  MM.bannerIconType = function (color) { var i = MM.DYES.indexOf(color); return i < 0 ? MM.typeId('banner_black') : MM.typeId('banner_white') + i; };
  /** MapBannerMarker.getNbt / fromNbt (Pos as X/Y/Z, Color name, optional Name; default colour white). */
  MM.bannerNbt = function (m) { var o = { Pos: { X: m.pos.x, Y: m.pos.y, Z: m.pos.z }, Color: m.color }; if (m.name != null) o.Name = JSON.stringify({ text: m.name }); return o; };   // Text.Serializer.toJson of a literal: {"text":".."} (real server: map_N.dat banners[].Name)
  MM.bannerFromNbt = function (n) { var c = MM.DYES.indexOf(n.Color) >= 0 ? n.Color : 'white'; return { pos: { x: n.Pos.X, y: n.Pos.Y, z: n.Pos.Z }, color: c, name: n.Name != null ? MM.nameFromJson(n.Name) : null }; };
  /** Text.Serializer.fromJson of the stored Name -> its plain string (a non-JSON string is taken as is). */
  MM.nameFromJson = function (s) { try { var j = JSON.parse(s); if (typeof j === 'string') return j; if (j && typeof j.text === 'string') return j.text; } catch (e) { /* plain */ } return s; };
  /** MapFrameMarker.getKey / toNbt / fromNbt */
  MM.frameKey = function (p) { return 'frame-' + p.x + ',' + p.y + ',' + p.z; };
  MM.frameNbt = function (m) { return { Pos: { X: m.pos.x, Y: m.pos.y, Z: m.pos.z }, Rotation: m.rotation | 0, EntityId: m.entityId | 0 }; };
  MM.frameFromNbt = function (n) { return { pos: { x: n.Pos.X, y: n.Pos.Y, z: n.Pos.Z }, rotation: n.Rotation | 0, entityId: n.EntityId | 0 }; };

  /** MapState.addIcon placement (x,z world coords, rot degrees): returns {type,x,z,rotation} or null when the icon is removed.
   *  scale 0..4, centre (cx,cz); unlimited = MapState.unlimitedTracking. Player only gets the off-map/off-limits fallbacks. */
  MM.placeIcon = function (type, scale, cx, cz, x, z, rot, unlimited) {
    var f = Math.fround, sc = 1 << scale, dx = f(f(x - cx) / sc), dz = f(f(z - cz) / sc);
    var bx = ((Math.trunc(f(dx * 2) + 0.5)) << 24) >> 24, bz = ((Math.trunc(f(dz * 2) + 0.5)) << 24) >> 24, r;
    if (dx >= -63 && dz >= -63 && dx <= 63 && dz <= 63) {
      rot += rot < 0 ? -8 : 8; r = (Math.trunc(rot * 16 / 360) << 24) >> 24;
    } else {
      if (type !== 0) return null;
      if (Math.abs(dx) < 320 && Math.abs(dz) < 320) type = 6; else if (!unlimited) return null; else type = 7;
      r = 0;
      if (dx <= -63) bx = -128; if (dz <= -63) bz = -128; if (dx >= 63) bx = 127; if (dz >= 63) bz = 127;
    }
    return { type: type, x: bx, z: bz, rotation: r & 15 };
  };

  // Icon bookkeeping of MapState (icons map by key, countLimited counter field_33992, banners map).
  MM.newIconState = function (scale, cx, cz, unlimited) { return { scale: scale, cx: cx, cz: cz, unlimited: !!unlimited, icons: {}, banners: {}, count: 0 }; };
  MM.removeIcon = function (st, key) { var o = st.icons[key]; if (o) { delete st.icons[key]; if (MM.byId(o.type).countLimited) st.count--; } };
  /** MapState.addIcon(type, key, x, z, rot, text): placement, then replace/remove under key with the counter kept. */
  MM.addIcon = function (st, type, key, x, z, rot, text) {
    var p = MM.placeIcon(type, st.scale, st.cx, st.cz, x, z, rot, st.unlimited);
    if (!p) { MM.removeIcon(st, key); return; }
    var n = MM.icon(p.type, p.x, p.z, p.rotation, text), old = st.icons[key];
    st.icons[key] = n;
    if (!old || !MM.iconEquals(n, old)) {
      if (old && MM.byId(old.type).countLimited) st.count--;
      if (MM.byId(n.type).countLimited) st.count++;
    }
  };
  MM.bannerEquals = function (a, b) { return !!a && !!b && a.pos.x === b.pos.x && a.pos.y === b.pos.y && a.pos.z === b.pos.z && a.color === b.color && a.name === b.name; };
  /** MapState.addBanner: m = marker found in the world at the block (null if no banner there). Toggles; false when outside, no banner or 256 limited icons. */
  MM.addBanner = function (st, m, bx, bz) {
    var x = bx + 0.5, z = bz + 0.5, sc = 1 << st.scale, dx = (x - st.cx) / sc, dz = (z - st.cz) / sc;
    if (!(dx >= -63 && dz >= -63 && dx <= 63 && dz <= 63)) return false;
    if (!m) return false;
    var k = MM.bannerKey(m.pos);
    if (MM.bannerEquals(st.banners[k], m)) { delete st.banners[k]; MM.removeIcon(st, k); return true; }
    if (st.count >= 256) return false;
    st.banners[k] = m;
    MM.addIcon(st, MM.bannerIconType(m.color), k, x, z, 180, m.name);
    return true;
  };
  /** MapState.removeBanner(world, x, z): lookup(pos) gives the banner now at pos or null. */
  MM.removeBanner = function (st, lookup, x, z) {
    Object.keys(st.banners).forEach(function (k) { var b = st.banners[k]; if (b.pos.x === x && b.pos.z === z && !MM.bannerEquals(b, lookup(b.pos))) { delete st.banners[k]; MM.removeIcon(st, k); } });
  };

  /** MapState.update frame branch: frame = {pos, facing (0..3 = horizontal index), id}. Needs st.frames. */
  MM.updateFrame = function (st, frame) {
    st.frames = st.frames || {};
    var k = MM.frameKey(frame.pos), o = st.frames[k];
    if (o && frame.id !== o.entityId && st.frames[MM.frameKey(o.pos)]) MM.removeIcon(st, 'frame-' + o.entityId);
    MM.addIcon(st, MM.typeId('frame'), 'frame-' + frame.id, frame.pos.x, frame.pos.z, frame.facing * 90, null);
    st.frames[k] = { pos: frame.pos, rotation: frame.facing * 90, entityId: frame.id };
  };
  /** MapState.removeFrame(pos, entityId) */
  MM.removeFrame = function (st, pos, id) { st.frames = st.frames || {}; MM.removeIcon(st, 'frame-' + id); delete st.frames[MM.frameKey(pos)]; };

  /** MapState.of(x, z, scale, ...): centre snapped to the scale grid (128*2^scale), offset 64. */
  MM.stateOf = function (x, z, scale) {
    var s = 128 * (1 << scale), gx = Math.floor((x + 64) / s), gz = Math.floor((z + 64) / s);
    return { cx: gx * s + (s >> 1) - 64, cz: gz * s + (s >> 1) - 64, scale: scale, locked: false };
  };
  /** MapState.zoomOut(n): scale clamped 0..4, centre re-snapped, pixels and icons dropped (new state). */
  MM.zoomOut = function (st, n) { var sc = Math.max(0, Math.min(4, st.scale + n)); return MM.stateOf(st.cx, st.cz, sc); };
  /** MapState.copy(): same centre/scale/pixels/icons, always locked. */
  MM.lockedCopy = function (st) { var o = {}; for (var k in st) o[k] = st[k]; o.locked = true; if (st.colors) o.colors = st.colors.slice(); return o; };

  // ToolMaterials: [miningLevel, durability, speed, attackBonus, enchantability]
  MM.TOOL = { wood: [0, 59, 2, 0, 15], stone: [1, 131, 4, 1, 5], iron: [2, 250, 6, 2, 14], diamond: [3, 1561, 8, 3, 10], gold: [0, 32, 12, 0, 22], netherite: [4, 2031, 9, 4, 15] };
  MM.toolMaterial = function (n) { var r = MM.TOOL[n]; return r && { miningLevel: r[0], durability: r[1], miningSpeed: r[2], attackDamage: r[3], enchantability: r[4] }; };
  // ArmorMaterials: [durabilityMultiplier, [boots,leggings,chest,helmet protection], enchantability, toughness, knockbackResistance]
  MM.ARMOR = { leather: [5, [1, 2, 3, 1], 15, 0, 0], chainmail: [15, [1, 4, 5, 2], 12, 0, 0], iron: [15, [2, 5, 6, 2], 9, 0, 0], gold: [7, [1, 3, 5, 2], 25, 0, 0],
    diamond: [33, [3, 6, 8, 3], 10, 2, 0], turtle: [25, [2, 5, 6, 2], 9, 0, 0], netherite: [37, [3, 6, 8, 3], 15, 3, 0.1] };
  MM.BASE_DURABILITY = [13, 15, 16, 11];   // ArmorMaterials.BASE_DURABILITY by EquipmentSlot entity slot id (feet, legs, chest, head)
  /** ArmorMaterial.getDurability(slot) / getProtectionAmount(slot); slot 0 feet .. 3 head. */
  MM.armorDurability = function (n, slot) { return MM.BASE_DURABILITY[slot] * MM.ARMOR[n][0]; };
  MM.armorProtection = function (n, slot) { return MM.ARMOR[n][1][slot]; };
})(MCL);
