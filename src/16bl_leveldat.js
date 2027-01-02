// NS.LevelDat (#13574 slice): the 1.18.2 level.dat writer, a port of LevelProperties.updateProperties (.decomp) + WorldBorder.Properties.writeNbt.
// build(p) -> root compound {Data: {...}} with vanilla's keys, types and order; toBytes(p) -> gzip bytes (the file the real server opens).
// Needs 02n_nbt.js and 16bs_region.js (the GZIP stream version). WorldGenSettings.dimensions is written only when p.dimensions is given.
(function (NS) {
  'use strict';
  var N = NS.Nbt, L = NS.LevelDat = {};
  L.DATA_VERSION = 2975; L.VERSION_NAME = '1.18.2'; L.SERIES = 'main';
  function num(v, d) { return v === undefined || v === null ? d : v; }
  L.build = function (p) {
    p = p || {};
    var d = N.compound(), put = function (k, v) { N.put(d, k, v); };
    put('ServerBrands', N.list((p.serverBrands || ['vanilla']).map(N.string)));
    put('WasModded', N.byte(p.modded ? 1 : 0));
    var v = N.compound(); N.put(v, 'Name', N.string(L.VERSION_NAME)); N.put(v, 'Id', N.int(L.DATA_VERSION)); N.put(v, 'Snapshot', N.byte(0)); N.put(v, 'Series', N.string(L.SERIES));
    put('Version', v);
    put('DataVersion', N.int(L.DATA_VERSION));
    var g = N.compound(); N.put(g, 'bonus_chest', N.byte(p.bonusChest ? 1 : 0)); N.put(g, 'seed', N.long(num(p.seed, 0))); N.put(g, 'generate_features', N.byte(num(p.generateFeatures, 1) ? 1 : 0));
    if (p.dimensions) N.put(g, 'dimensions', p.dimensions);
    put('WorldGenSettings', g);
    put('GameType', N.int(num(p.gameType, 0)));
    put('SpawnX', N.int(num(p.spawnX, 0))); put('SpawnY', N.int(num(p.spawnY, 64))); put('SpawnZ', N.int(num(p.spawnZ, 0)));
    put('SpawnAngle', N.float(num(p.spawnAngle, 0)));
    put('Time', N.long(num(p.time, 0))); put('DayTime', N.long(num(p.dayTime, 0)));
    put('LastPlayed', N.long(num(p.lastPlayed, 0)));
    put('LevelName', N.string(num(p.levelName, 'World')));
    put('version', N.int(19133));
    put('clearWeatherTime', N.int(num(p.clearWeatherTime, 0))); put('rainTime', N.int(num(p.rainTime, 0))); put('raining', N.byte(p.raining ? 1 : 0));
    put('thunderTime', N.int(num(p.thunderTime, 0))); put('thundering', N.byte(p.thundering ? 1 : 0));
    put('hardcore', N.byte(p.hardcore ? 1 : 0)); put('allowCommands', N.byte(p.allowCommands ? 1 : 0)); put('initialized', N.byte(num(p.initialized, 1) ? 1 : 0));
    var b = p.border || {};
    put('BorderCenterX', N.double(num(b.centerX, 0))); put('BorderCenterZ', N.double(num(b.centerZ, 0))); put('BorderSize', N.double(num(b.size, 5.999997E7)));
    put('BorderSizeLerpTime', N.long(num(b.sizeLerpTime, 0))); put('BorderSafeZone', N.double(num(b.safeZone, 5))); put('BorderDamagePerBlock', N.double(num(b.damagePerBlock, 0.2)));
    put('BorderSizeLerpTarget', N.double(num(b.sizeLerpTarget, num(b.size, 5.999997E7)))); put('BorderWarningBlocks', N.double(num(b.warningBlocks, 5))); put('BorderWarningTime', N.double(num(b.warningTime, 15)));
    put('Difficulty', N.byte(num(p.difficulty, 2))); put('DifficultyLocked', N.byte(p.difficultyLocked ? 1 : 0));
    var gr = N.compound(); Object.keys(p.gameRules || {}).forEach(function (k) { N.put(gr, k, N.string(String(p.gameRules[k]))); });
    put('GameRules', gr);
    put('DragonFight', p.dragonFight || N.compound());
    if (p.player) put('Player', p.player);
    var dp = N.compound(); N.put(dp, 'Enabled', N.list([N.string('vanilla')])); N.put(dp, 'Disabled', N.list([]));
    put('DataPacks', dp);
    if (p.customBossEvents) put('CustomBossEvents', p.customBossEvents);
    put('ScheduledEvents', N.list([]));
    put('WanderingTraderSpawnDelay', N.int(num(p.wanderingTraderSpawnDelay, 0))); put('WanderingTraderSpawnChance', N.int(num(p.wanderingTraderSpawnChance, 25)));
    if (p.wanderingTraderId) put('WanderingTraderId', N.intArray(p.wanderingTraderId));
    var root = N.compound(); N.put(root, 'Data', d); return root;
  };
  L.toBytes = function (p) { return NS.RegionStore.ChunkStreamVersion.GZIP.wrap(N.write(L.build(p))); };
  L.fromBytes = function (u) { return N.get(N.read(NS.RegionStore.ChunkStreamVersion.GZIP.unwrap(u)), 'Data'); };

  // ---- #13812: Save payload (the JSON S.save writes) <-> level.dat params ----
  function dimEntry(type, gen) { var e = N.compound(); N.put(e, 'type', N.string('minecraft:' + type)); N.put(e, 'generator', gen); return e; }
  function noiseGen(seed, settings, bs) {
    var g = N.compound(), b = N.compound();
    N.put(g, 'type', N.string('minecraft:noise')); N.put(g, 'seed', N.long(seed)); N.put(g, 'settings', N.string('minecraft:' + settings));
    N.put(b, 'type', N.string(bs)); if (bs === 'minecraft:multi_noise') N.put(b, 'preset', N.string('minecraft:' + (settings === 'nether' ? 'nether' : 'overworld')));
    N.put(g, 'biome_source', b); return g;
  }
  /** WorldGenSettings.dimensions for the three vanilla dimensions of a default-type world (other world types: omitted, the server then regenerates its own). */
  L.dimensions = function (seed) {
    var d = N.compound();
    N.put(d, 'minecraft:overworld', dimEntry('overworld', noiseGen(seed, 'overworld', 'minecraft:multi_noise')));
    N.put(d, 'minecraft:the_nether', dimEntry('the_nether', noiseGen(seed, 'nether', 'minecraft:multi_noise')));
    N.put(d, 'minecraft:the_end', dimEntry('the_end', noiseGen(seed, 'end', 'minecraft:the_end')));
    return d;
  };
  // EnderDragonFight.toNbt's keys and types; Dragon is NbtHelper.fromUuid's int[4].
  function fightToNbt(f) {
    var c = N.compound();
    N.put(c, 'NeedsStateScanning', N.byte(f.NeedsStateScanning ? 1 : 0));
    var h = String(f.Dragon || '').replace(/-/g, '');
    if (/^[0-9a-f]{32}$/i.test(h)) N.put(c, 'Dragon', N.intArray([0, 8, 16, 24].map(function (i) { return parseInt(h.slice(i, i + 8), 16) | 0; })));
    N.put(c, 'DragonKilled', N.byte(f.DragonKilled ? 1 : 0)); N.put(c, 'PreviouslyKilled', N.byte(f.PreviouslyKilled ? 1 : 0));
    var p = f.ExitPortalLocation;
    if (p) { var q = N.compound(); ['X', 'Y', 'Z'].forEach(function (k) { N.put(q, k, N.int(p[k])); }); N.put(c, 'ExitPortalLocation', q); }
    N.put(c, 'Gateways', N.list((f.Gateways || []).map(N.int)));
    return c;
  }
  function fightFromNbt(c) {
    var o = {};
    if (!c || !c.value.size) return undefined;
    ['NeedsStateScanning', 'DragonKilled', 'PreviouslyKilled'].forEach(function (k) { if (c.value.has(k)) o[k] = !!gv(c, k); });
    var u = c.value.get('Dragon');
    if (u) o.Dragon = Array.from(u.value, function (x) { return (x >>> 0).toString(16).padStart(8, '0'); }).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
    var p = c.value.get('ExitPortalLocation');
    if (p) o.ExitPortalLocation = { X: gv(p, 'X'), Y: gv(p, 'Y'), Z: gv(p, 'Z') };
    var g = c.value.get('Gateways');
    if (g) o.Gateways = (g.value.items || g.value).map(function (t) { return t && t.value !== undefined ? t.value : t; });
    return o;
  }
  var GT = { survival: 0, creative: 1, adventure: 2, spectator: 3 };
  /** o: the parsed Save payload -> params for L.build. */
  L.fromSave = function (o) {
    o = o || {}; var sky = o.sky || {}, sp = o.spawn || {}, b = o.border || {}, pm = o.player && o.player.mode;
    var seed = BigInt.asIntN(64, BigInt(o.seed64 !== undefined ? o.seed64 : (o.seed | 0)));
    var p = {
      seed: seed, spawnX: sp.x | 0, spawnY: sp.y === undefined ? 64 : sp.y | 0, spawnZ: sp.z | 0, spawnAngle: +sp.angle || 0,
      dayTime: sky.t | 0, time: sky.t | 0, lastPlayed: o.t || 0, hardcore: !!o.hardcore, allowCommands: o.cheats !== false,
      generateFeatures: o.structures === false ? 0 : 1, bonusChest: !!o.bonusChest,
      gameType: typeof pm === 'number' ? pm & 3 : (GT[pm] || 0), difficulty: o.difficulty === undefined ? 2 : o.difficulty,
      raining: !!sky.r, thundering: !!sky.th, clearWeatherTime: sky.ct | 0, rainTime: sky.rt | 0, thunderTime: sky.tt | 0,
      gameRules: o.gameRules || {},
      border: { centerX: b.BorderCenterX, centerZ: b.BorderCenterZ, size: b.BorderSize, sizeLerpTime: b.BorderSizeLerpTime, safeZone: b.BorderSafeZone,
        damagePerBlock: b.BorderDamagePerBlock, sizeLerpTarget: b.BorderSizeLerpTarget, warningBlocks: b.BorderWarningBlocks, warningTime: b.BorderWarningTime }
    };
    if (o.dragonFight) p.dragonFight = fightToNbt(o.dragonFight);
    if (!o.worldType || o.worldType === 'default') p.dimensions = L.dimensions(seed);
    return p;
  };
  function gv(c, k) { var t = c.value.get(k); return t ? t.value : undefined; }
  /** Data compound (L.fromBytes) -> the fields of a Save payload it can set (seed64, spawn, sky time/weather, rules, border, difficulty). */
  L.toSave = function (D) {
    var g = D.value.get('WorldGenSettings'), o = { seed64: String(g ? gv(g, 'seed') : 0n) };
    o.seed = Number(BigInt.asIntN(32, BigInt(o.seed64)));
    o.spawn = { x: gv(D, 'SpawnX'), y: gv(D, 'SpawnY'), z: gv(D, 'SpawnZ'), angle: gv(D, 'SpawnAngle') };
    o.sky = { t: Number(gv(D, 'DayTime')), r: !!gv(D, 'raining'), th: !!gv(D, 'thundering'), ct: gv(D, 'clearWeatherTime'), rt: gv(D, 'rainTime'), tt: gv(D, 'thunderTime') };
    o.difficulty = gv(D, 'Difficulty'); o.hardcore = !!gv(D, 'hardcore') || undefined; o.cheats = !!gv(D, 'allowCommands');
    o.structures = gv(D, 'generate_features') === undefined && g ? !!gv(g, 'generate_features') : undefined;
    o.gameType = gv(D, 'GameType');
    o.dragonFight = fightFromNbt(D.value.get('DragonFight'));
    o.gameRules = {}; var gr = D.value.get('GameRules');
    if (gr) gr.value.forEach(function (t, k) { var s = t.value; o.gameRules[k] = s === 'true' ? true : s === 'false' ? false : /^-?\d+$/.test(s) ? +s : s; });
    o.border = { BorderCenterX: gv(D, 'BorderCenterX'), BorderCenterZ: gv(D, 'BorderCenterZ'), BorderSize: gv(D, 'BorderSize'), BorderSizeLerpTarget: gv(D, 'BorderSizeLerpTarget'),
      BorderSizeLerpTime: Number(gv(D, 'BorderSizeLerpTime')), BorderSafeZone: gv(D, 'BorderSafeZone'), BorderDamagePerBlock: gv(D, 'BorderDamagePerBlock'),
      BorderWarningBlocks: gv(D, 'BorderWarningBlocks'), BorderWarningTime: gv(D, 'BorderWarningTime') };
    return o;
  };
})(MCL);
