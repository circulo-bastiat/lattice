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
})(MCL);
