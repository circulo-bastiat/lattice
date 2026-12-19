// 15mc_createworld.js — #11230. CreateWorldScreen + MoreOptionsDialog (1.18.2), over the title's 'create' view.
// Facts: .decomp/net/minecraft/client/gui/screen/world/CreateWorldScreen.java (init(): name field cx-100,60,200,20; buttons 150x20 at
// cx-155 / cx+5, rows y=100 (Game Mode | Difficulty), 151 (Allow Cheats | Data Packs), 185 (Game Rules | More World Options...),
// Create/Cancel at height-28; render(): title y=20, labels y=47/85, mode description y=122/134, cheats info y=172) and
// MoreOptionsDialog.java (seed field 60; Generate Structures | World Type at 100, Bonus Chest 151, Customize 120, Done in the 185 slot).
// tweakDefaultsTo: Hardcore turns cheats off + inactive, bonus chest off, difficulty HARD + inactive; creative turns cheats on until the user
// touches the cheats button (tweakedCheats). The seed field IS Hud.titleSeed (what titlecheck/selectworldcheck type into).
// Sub-screens: Game Rules = NS.GameRules (#11246), Data Packs = NS.PackScreen (#11247), both over the Options stack with titleView 'options'.
// Lang strings (selectWorld.*, generator.*, difficulty names) are the 1.18.2 en_us values typed here (the jar lang file is not in the tree).
// #11327: Single Biome = params.fixedBiome (Climate.fixedBiome); Customize cycles the biome list. #13009: the Bonus Chest block is CW.placeBonusChest (BonusChestFeature). CustomizeBuffetLevelScreen = CW.drawBuffet (list + search box). #13009 Import Settings = CW.parseImport/importText (GeneratorOptions.CODEC subset: seed, generate_features, bonus_chest, dimensions.minecraft:overworld) behind a hidden file input.
(function (NS) {
  'use strict';
  var CW = NS.CreateWorld = {};
  var H = function () { return NS.Hud; };
  var T = {
    title: 'Create New World', enterName: 'World Name', saved: 'Will be saved in:', gameMode: 'Game Mode', difficulty: 'Difficulty',
    cheats: 'Allow Cheats', cheatsInfo: 'Commands like /gamemode, /experience', dataPacks: 'Data Packs', gameRules: 'Game Rules',
    more: 'More World Options...', done: 'Done', create: 'Create New World', cancel: 'Cancel', enterSeed: 'Seed for the World Generator',
    seedInfo: 'Leave blank for a random seed', structures: 'Generate Structures', structuresInfo: 'Whether structures like Villages and Strongholds will be generated in the world',
    mapType: 'World Type', bonus: 'Bonus Chest', customize: 'Customize', importSettings: 'Import Settings', on: 'ON', off: 'OFF',
    amplifiedInfo: 'Note: Just for fun! Requires a beefy computer.'
  };
  CW.T = T;
  CW.MODES = ['survival', 'hardcore', 'creative'];
  CW.MODE_NAMES = { survival: 'Survival', hardcore: 'Hardcore', creative: 'Creative' };
  CW.MODE_LINES = {
    survival: ['Search for resources, crafting, gain', 'levels, health and hunger'],
    hardcore: ['Same as Survival Mode, locked at', 'hardest difficulty, and one life only'],
    creative: ['Unlimited resources, free flying and', 'destroy blocks instantly']
  };
  CW.DIFFS = ['peaceful', 'easy', 'normal', 'hard'];
  CW.DIFF_NAMES = { peaceful: 'Peaceful', easy: 'Easy', normal: 'Normal', hard: 'Hard' };
  CW.TYPE_NAMES = { 'default': 'Default', large_biomes: 'Large Biomes', amplified: 'AMPLIFIED', flat: 'Superflat', debug: 'Debug Mode', single_biome: 'Single Biome' };
  // #11326: vanilla's GeneratorType.DEBUG is only offered while Shift is held (MoreOptionsDialog)
  CW.types = function () {
    var C = NS.Column, shift = !!(NS.Input && NS.Input.shift);
    return ((shift && C && C.ALL_WORLD_TYPES) || (C && C.WORLD_TYPES) || ['default', 'large_biomes', 'amplified']).concat(['single_biome']);
  };
  // #11327 CustomizeBuffetLevelScreen's list: every overworld biome the registry has, sorted by name; the search box filters it.
  // Vanilla's buffet default is minecraft:plains (WorldPresets / CreateWorldScreen.getBiomeKey fallback).
  CW.buffetBiomes = function (filter) {
    var B = NS.Biomes, out = [], f = (filter || '').toLowerCase();
    if (!B || !B.names) return out;
    for (var i = 0; i < B.names.length; i++) {
      var n = B.names[i];
      if (/^minecraft:(nether_wastes|soul_sand_valley|crimson_forest|warped_forest|basalt_deltas|the_end|small_end_islands|end_midlands|end_highlands|end_barrens|the_void)$/.test(n)) continue;
      if (!f || n.slice(10).replace(/_/g, ' ').indexOf(f) >= 0) out.push(n);
    }
    return out.sort();
  };

  CW.SCALES = [3000, 6000, 12000, 24000, 60000];
  CW.st = null;
  /** Fresh screen state (a new CreateWorldScreen): Survival, Normal, cheats off, structures on, Default type, bonus chest off. */
  CW.open = function () {
    var h = H();
    var name = (NS.Worlds && NS.Worlds.pendingName) || (NS.SelectWorld ? NS.SelectWorld.uniqueName('New World') : 'New World');
    CW.st = { name: name, mode: 'survival', difficulty: 'normal', cheats: false, tweakedCheats: false, structures: true, bonus: false,
      type: 'default', more: false, focus: 'name', sub: false };
    var GR = NS.GameRules;   // a new world starts from the jar defaults
    if (GR) GR.registry().forEach(function (c) { c.rules.forEach(function (r) { if (GR.get(r.name) !== r.def) GR.set(r.name, r.def); }); });
    if (NS.PackScreen) NS.PackScreen.org = null;
    h.titleSeed = ''; h.titleSeedFocus = false; h.titleView = 'create';
  };
  CW.hardcore = function () { return CW.st.mode === 'hardcore'; };
  /** CreateWorldScreen.tweakDefaultsTo(mode). */
  CW.setMode = function (m) {
    var s = CW.st;
    if (!s.tweakedCheats) s.cheats = (m === 'creative');
    if (m === 'hardcore') { s.cheats = false; s.bonus = false; }
    s.mode = m;
  };
  CW.effDifficulty = function () { return CW.hardcore() ? 'hard' : CW.st.difficulty; };
  CW.effCheats = function () { return CW.st.cheats && !CW.hardcore(); };
  CW.effBonus = function () { return CW.st.bonus && !CW.hardcore(); };
  CW.folder = function () {
    var n = CW.st.name.trim() || 'World';
    return n;
  };
  function cycle(list, cur, back) { var i = list.indexOf(cur); return list[(i + (back ? list.length - 1 : 1)) % list.length]; }
  function back() { return !!(NS.Input && NS.Input.shift); }

  CW.layout = function (gw, gh) {
    var cx = Math.floor(gw / 2), L = cx - 155, R = cx + 5, s = CW.st, hc = CW.hardcore(), B = [];
    function b(id, label, x, y, active, w) { B.push({ id: id, label: label, x: x, y: y, w: w || 150, active: active !== false }); }
    var onoff = function (v) { return v ? T.on : T.off; };
    var tight = gh - 28 < 232;
    function climate(cy) {
      var earth = NS.Save.climate === 'earth';
      b('vanilla', 'Vanilla', L, cy, earth, 73);
      b('earth', 'Earth', L + 77, cy, !earth, 73);
      if (earth) CW.SCALES.forEach(function (v, i) {
        b('scale:' + v, v >= 1000 ? (v / 1000) + 'k' : String(v), R + i * 30, cy, NS.Save.worldScale !== v, 30);
      });
    }
    if (!s.more) {
      b('mode', T.gameMode + ': ' + CW.MODE_NAMES[s.mode], L, 100);
      b('difficulty', T.difficulty + ': ' + CW.DIFF_NAMES[CW.effDifficulty()], R, 100, !hc);
      b('cheats', T.cheats + ': ' + onoff(CW.effCheats()), L, 151, !hc);
      b('datapacks', T.dataPacks, R, 151);
      b('rules', T.gameRules, L, 185);
      b('more', T.more, R, 185);
      // MC-Lite's own climate model (D-182; not in vanilla): one row under the six vanilla buttons, above Create/Cancel.
      // #11262: only when it fits (Create/Cancel sit at gh-28); in a short window the row moves to More World Options.
      if (!tight) climate(210);
    } else {
      b('structures', T.structures + ': ' + onoff(s.structures), L, 100);
      b('type', T.mapType + ': ' + CW.TYPE_NAMES[s.type], R, 100);
      b('bonus', T.bonus + ': ' + onoff(CW.effBonus()), L, 151, !hc);
      if (s.type === 'single_biome') b('customize', T.customize, R, 120);
      if (s.type === 'flat') b('customize', T.customize, R, 120);   // MoreOptionsDialog.customizeTypeButton (flat only)
      b('import', T.importSettings, L, 185, s.type !== 'debug');
      b('moredone', T.done, R, 185);
      if (tight) climate(124);
    }
    b('create', T.create, L, gh - 28, s.name.trim().length > 0);
    b('cancel', T.cancel, R, gh - 28);
    return { buttons: B, field: { x: cx - 100, y: 60, w: 200, h: 20 }, cx: cx };
  };

  CW.press = function (id) {
    var s = CW.st, h = H(), t;
    if (id === 'mode') CW.setMode(cycle(CW.MODES, s.mode, back()));
    else if (id === 'difficulty') s.difficulty = cycle(CW.DIFFS, s.difficulty, back());
    else if (id === 'cheats') { s.tweakedCheats = true; s.cheats = !CW.effCheats(); }
    else if (id === 'datapacks') { s.sub = true; h.titleView = 'options'; NS.Options.stack.length = 0; NS.Options.screen = null; NS.PackScreen.open('data'); }
    else if (id === 'rules') { s.sub = true; NS.GameRules.open(); }
    else if (id === 'more' || id === 'moredone') { s.more = !s.more; s.focus = s.more ? 'seed' : 'name'; }
    else if (id === 'structures') s.structures = !s.structures;
    else if (id === 'type') s.type = cycle(CW.types(), s.type, back());
    else if (id === 'customize' && s.type === 'single_biome') s.buffet = { filter: '', sel: s.biome || 'minecraft:plains', scroll: 0 };
    else if (id === 'buffetdone') { if (s.buffet.sel) s.biome = s.buffet.sel; s.buffet = null; }
    else if (id === 'buffetcancel') s.buffet = null;
    else if (id === 'customize' && s.type === 'flat') { NS.FlatCustomize.open(s.flatPreset); s.flat = true; }
    else if (id === 'bonus') s.bonus = !CW.effBonus();
    else if (id === 'import') CW.pickImport();
    else if (id === 'vanilla') NS.Save.climate = 'vanilla';
    else if (id === 'earth') NS.Save.climate = 'earth';
    else if (id.indexOf('scale:') === 0) NS.Save.worldScale = +id.slice(6);
    else if (id === 'create') CW.create();
    else if (id === 'cancel') CW.cancel();
  };
  /** Cancel / Escape: More options closes first (close()), else the Select World list. */
  CW.cancel = function () {
    var h = H();
    if (CW.st && CW.st.flat) { NS.FlatCustomize.key('Escape'); return; }
    if (CW.st && CW.st.buffet) { CW.st.buffet = null; return; }
    if (CW.st && CW.st.more) { CW.st.more = false; CW.st.focus = 'name'; return; }
    if (NS.Worlds) NS.Worlds.pendingName = null;
    if (NS.SelectWorld) { h.titleView = 'worlds'; NS.SelectWorld.refresh(); } else h.titleView = 'main';
  };
  /** Options/Packs/Rules sub-screens end in H.titleBack: come back here instead of the title. */
  CW.back = function () {
    if (!CW.st || !CW.st.sub) return false;
    CW.st.sub = false; H().titleView = 'create'; return true;
  };
  /**
   * #13009 MoreOptionsDialog Import Settings: GeneratorOptions.CODEC.parse over the picked JSON (seed long, generate_features default true,
   * bonus_chest default false, dimensions required). Reads the overworld generator: noise (settings amplified / large_biomes / overworld),
   * flat, debug; a noise generator with a fixed biome source = Single Biome. Returns {ok, error} or {ok, seed, structures, bonus, type, biome}.
   * Error text is "Failed to parse file: ..." as vanilla's toast body.
   */
  CW.parseImport = function (text) {
    var j, fail = function (m) { return { ok: false, error: 'Failed to parse file: ' + m }; };
    try { j = JSON.parse(text); } catch (e) { return fail(e.message); }
    if (!j || typeof j !== 'object' || Array.isArray(j)) return fail('Not a JSON object');
    if (typeof j.seed !== 'number' && typeof j.seed !== 'string') return fail('No key seed in MapLike[' + Object.keys(j).join(',') + ']');
    if (!j.dimensions || typeof j.dimensions !== 'object') return fail('No key dimensions in MapLike[' + Object.keys(j).join(',') + ']');
    var seed = String(j.seed);
    if (!/^-?\d+$/.test(seed)) return fail('Not a valid long: ' + seed);
    var ow = j.dimensions['minecraft:overworld'] || j.dimensions.overworld;
    if (!ow || !ow.generator) return fail('Missing overworld dimension generator');
    var g = ow.generator, gt = String(g.type || '').replace(/^minecraft:/, ''), type, biome;
    if (gt === 'noise') {
      var st = g.settings, sid = String(typeof st === 'string' ? st : '').replace(/^minecraft:/, '');
      type = sid === 'amplified' ? 'amplified' : sid === 'large_biomes' ? 'large_biomes' : 'default';
      var bs = g.biome_source;
      if (bs && String(bs.type).replace(/^minecraft:/, '') === 'fixed') { type = 'single_biome'; biome = bs.biome; }
    } else if (gt === 'flat') type = 'flat';
    else if (gt === 'debug') type = 'debug';
    else return fail('Unknown generator type: ' + g.type);
    if (type === 'single_biome' && (typeof biome !== 'string' || CW.buffetBiomes('').indexOf(biome.indexOf(':') < 0 ? 'minecraft:' + biome : biome) < 0)) return fail('Unknown biome: ' + biome);
    return { ok: true, seed: seed, structures: j.generate_features !== false, bonus: j.bonus_chest === true, type: type,
      biome: biome && (biome.indexOf(':') < 0 ? 'minecraft:' + biome : biome) };
  };
  /** importOptions(): the seed field, World Type, structures and bonus chest take the file's values. Returns the parse result (error -> CW.st.toast). */
  CW.importText = function (text) {
    var r = CW.parseImport(text), s = CW.st;
    if (!r.ok) { if (s) s.toast = { title: 'Failed to import world settings', body: r.error, t: Date.now() }; return r; }
    H().titleSeed = r.seed; s.structures = r.structures; s.bonus = r.bonus; s.type = r.type;
    if (r.biome) s.biome = r.biome;
    s.toast = null; return r;
  };
  /** The file picker (tinyfd_openFileDialog): a hidden <input type=file>, which works from file://. */
  CW.pickImport = function () {
    if (typeof document === 'undefined') return;
    var i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.style.display = 'none';
    i.onchange = function () {
      var f = i.files && i.files[0]; if (!f) return;
      var rd = new FileReader(); rd.onload = function () { CW.importText(String(rd.result)); }; rd.readAsText(f);
    };
    document.body.appendChild(i); i.click(); setTimeout(function () { if (i.parentNode) i.parentNode.removeChild(i); }, 60000);
  };
  /** The settings the engine reads, written where it reads them. Returns the options handed to Main.play. */
  CW.apply = function () {
    var s = CW.st, S = NS.Save, D = NS.Diff, hc = CW.hardcore();
    S.cheats = CW.effCheats();
    S.structures = !!s.structures;
    S.bonusChest = CW.effBonus();
    S.worldType = s.type === 'single_biome' ? 'default' : s.type;
    S.fixedBiome = s.type === 'single_biome' ? (s.biome || 'minecraft:plains') : undefined;   // #11327
    S.flatPreset = s.type === 'flat' ? (s.flatPreset || '') : '';
    S.newMode = hc ? 0 : (s.mode === 'creative' ? 1 : 0); S.newModeSet = true;   // #14138: Survival is a CHOICE, not 'no choice' (0 used to fall through to the player's creative default)
    if (D) { D.hardcore = false; D.set(CW.effDifficulty()); if (hc) D.setHardcore(true); }
    if (NS.Worlds) NS.Worlds.pendingName = s.name.trim();
    return { seed: H().titleSeed };
  };
  /**
   * #13009 BonusChestFeature.generate over the spawn chunk (.decomp, read verbatim): both axes' 16 coordinates shuffled, the first column whose
   * top (MOTION_BLOCKING +1) is air / non-colliding gets a chest with loot chests/spawn_bonus_chest, then a torch on each of the 4 sides that can hold one.
   * `rnd` is a () -> [0,1) source. Returns [x,y,z] of the chest or null. Called once, from Main.finishBoot, on a brand-new world with Save.bonusChest.
   */
  CW.placeBonusChest = function (spawnX, spawnZ, rnd) {
    var W = NS.World, R = NS.Reg; rnd = rnd || Math.random;
    if (!W || !R || !R.id['chest']) return null;
    function shuf(a) { for (var i = a.length - 1; i > 0; i--) { var j = (rnd() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    var sx = (spawnX >> 4) << 4, sz = (spawnZ >> 4) << 4, xs = [], zs = [], i, j;
    for (i = 0; i < 16; i++) { xs.push(sx + i); zs.push(sz + i); }
    shuf(xs); shuf(zs);
    var chest = R.realFirst[R.id['chest']] + R.defaultState[R.id['chest']];
    var tb = R.id['torch'], torch = tb ? R.realFirst[tb] + R.defaultState[tb] : 0;
    for (i = 0; i < 16; i++) for (j = 0; j < 16; j++) {
      var x = xs[i], z = zs[j], y = W.heightAt(x, z) + 1;
      if (y <= (NS.CFG ? NS.CFG.WORLD_MIN_Y : -64)) continue;
      var cur = W.getBlock(x, y, z);
      if (cur !== 0 && NS.Physics && NS.Physics.solidAt(x, y, z)) continue;
      W.setBlock(x, y, z, chest, true);
      var be = NS.BlockEntities && NS.BlockEntities.create && (NS.BlockEntities.get(x, y, z) || NS.BlockEntities.create(x, y, z, 'chest'));
      if (be) { be.lootTable = 'minecraft:chests/spawn_bonus_chest'; be.lootTableSeed = (rnd() * 4294967296) | 0; }
      var D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var d = 0; torch && d < 4; d++) {
        var tx = x + D[d][0], tz = z + D[d][1];
        if (W.getBlock(tx, y, tz) === 0 && NS.Physics && NS.Physics.solidAt(tx, y - 1, tz)) W.setBlock(tx, y, tz, torch, true);
      }
      return [x, y, z];
    }
    return null;
  };
  CW.create = function () {
    var s = CW.st; if (!s || !s.name.trim().length) return false;
    var o = CW.apply();
    if (NS.Main && NS.Main.play) NS.Main.play(o);
    return true;
  };

  CW.key = function (key) {
    var s = CW.st, h = H();
    if (s.flat) return NS.FlatCustomize.key(key);
    if (s.buffet) {   // CustomizeBuffetLevelScreen: the search box filters the biome list as you type
      var bf = s.buffet;
      if (key === 'Escape') s.buffet = null;
      else if (key === 'Enter') CW.press('buffetdone');
      else if (key === 'Backspace') bf.filter = bf.filter.slice(0, -1);
      else if (key === 'ArrowDown' || key === 'ArrowUp') { var l = CW.buffetBiomes(bf.filter), i = l.indexOf(bf.sel); if (l.length) bf.sel = l[Math.max(0, Math.min(l.length - 1, i + (key === 'ArrowDown' ? 1 : -1)))]; }
      else if (key.length === 1 && bf.filter.length < 32) { bf.filter += key; var l2 = CW.buffetBiomes(bf.filter); if (l2.indexOf(bf.sel) < 0) bf.sel = l2[0] || null; }
      return true;
    }
    if (key === 'Escape') { CW.cancel(); return true; }
    if (key === 'Enter') { CW.create(); return true; }
    if (s.focus === 'seed') {
      if (key === 'Backspace') h.titleSeed = h.titleSeed.slice(0, -1);
      else if (key.length === 1 && h.titleSeed.length < 32) h.titleSeed += key;
    } else {
      if (key === 'Backspace') s.name = s.name.slice(0, -1);
      else if (key.length === 1 && s.name.length < 32) s.name += key;
    }
    return true;
  };

  /** CustomizeBuffetLevelScreen: title y=8, subtitle y=28, 16px biome rows from y=40 to gh-37, Done/Cancel at gh-28; plus the search field. */
  CW.drawBuffet = function (c, w, hh, s, gw, gh, mx, my) {
    var g = NS.Gui, O = NS.Options, h = H(), bf = CW.st.buffet, cx = Math.floor(gw / 2);
    NS.Progress.drawBackground(c, w, hh, s);
    function ctext(str, y, col) { g.text(c, str, (cx - g.textWidth(str) / 2) * s, y * s, s, col, true); }
    ctext('Customize Buffet World', 8, 0xFFFFFF); ctext('Select a biome', 28, 0xA0A0A0);
    var f = { x: cx - 100, y: 40, w: 200, h: 16 };
    c.fillStyle = '#000'; c.fillRect(f.x * s, f.y * s, f.w * s, f.h * s);
    c.strokeStyle = '#fff'; c.lineWidth = 1; c.strokeRect(f.x * s + .5, f.y * s + .5, f.w * s - 1, f.h * s - 1);
    var blink = (Date.now() / 500 | 0) % 2 === 0;
    if (bf.filter) g.text(c, bf.filter + (blink ? '_' : ''), (f.x + 4) * s, (f.y + 4) * s, s, 0xE0E0E0, true);
    else g.text(c, (blink ? '_' : '') + 'Search', (f.x + 4) * s, (f.y + 4) * s, s, 0x808080, true);
    var list = CW.buffetBiomes(bf.filter), top = 60, rows = Math.max(1, Math.floor((gh - 37 - top) / 16));
    var si = list.indexOf(bf.sel); if (si >= 0) { if (si < bf.scroll) bf.scroll = si; if (si >= bf.scroll + rows) bf.scroll = si - rows + 1; }
    bf.scroll = Math.max(0, Math.min(bf.scroll, Math.max(0, list.length - rows)));
    list.slice(bf.scroll, bf.scroll + rows).forEach(function (n, k) {
      var y = top + k * 16, x = cx - 110;
      var name = n.slice(10).replace(/_/g, ' ').replace(/\b\w/g, function (m) { return m.toUpperCase(); });
      if (n === bf.sel) { c.fillStyle = '#808080'; c.fillRect(x * s, (y - 2) * s, 220 * s, 16 * s); c.fillStyle = '#000'; c.fillRect((x + 1) * s, (y - 1) * s, 218 * s, 14 * s); }
      g.text(c, name, (cx - g.textWidth(name) / 2) * s, (y + 2) * s, s, 0xFFFFFF, true);
      h.hit.push({ x: x * s, y: (y - 2) * s, w: 220 * s, h: 16 * s, fn: function () { bf.sel = n; }, label: name, id: 'biome:' + n });
    });
    [['buffetdone', 'Done', cx - 155, !!bf.sel], ['buffetcancel', 'Cancel', cx + 5, true]].forEach(function (b) {
      var hov = b[3] && mx >= b[2] * s && mx < (b[2] + 150) * s && my >= (gh - 28) * s && my < (gh - 8) * s;
      O.drawButton(c, b[2], gh - 28, 150, b[1], !b[3] ? 'disabled' : hov ? 'hover' : 'normal', s, 0, 0);
      h.hit.push({ x: b[2] * s, y: (gh - 28) * s, w: 150 * s, h: 20 * s, fn: b[3] ? function () { CW.press(b[0]); } : function () {}, label: b[1], id: b[0], disabled: !b[3] });
    });
  };
  CW.draw = function (c, w, hh, s) {
    var g = NS.Gui, O = NS.Options, h = H(), st = CW.st; if (!st) CW.open(), st = CW.st;
    if (st.flat) return NS.FlatCustomize.draw(c, w, hh, s);
    var gw = w / s, gh = hh / s, I = NS.Input, mx = I ? I.mx : -1e9, my = I ? I.my : -1e9;
    if (st.buffet) return CW.drawBuffet(c, w, hh, s, gw, gh, mx, my);
    NS.Progress.drawBackground(c, w, hh, s);
    var L = CW.layout(gw, gh), cx = L.cx;
    function ctext(str, y, col) { g.text(c, str, (cx - g.textWidth(str) / 2) * s, y * s, s, col, true); }
    function ltext(str, x, y, col) { g.text(c, str, x * s, y * s, s, col, true); }
    function field(f, text, ph, focus) {
      c.fillStyle = '#000'; c.fillRect(f.x * s, f.y * s, f.w * s, f.h * s);
      c.strokeStyle = focus ? '#fff' : '#a0a0a0'; c.lineWidth = 1; c.strokeRect(f.x * s + .5, f.y * s + .5, f.w * s - 1, f.h * s - 1);
      var blink = focus && (Date.now() / 500 | 0) % 2 === 0;
      if (text) g.text(c, text + (blink ? '_' : ''), (f.x + 4) * s, (f.y + 6) * s, s, 0xE0E0E0, true);
      else g.text(c, (blink ? '_' : '') + ph, (f.x + 4) * s, (f.y + 6) * s, s, 0x808080, true);
    }
    var GREY = 0xA0A0A0;
    ctext(T.title, 20, 0xFFFFFF);
    if (st.more) {
      ltext(T.enterSeed, cx - 100, 47, GREY); ltext(T.seedInfo, cx - 100, 85, GREY);
      field(L.field, h.titleSeed, '', st.focus === 'seed');
      h.hit.push({ x: L.field.x * s, y: L.field.y * s, w: L.field.w * s, h: L.field.h * s, fn: function () { st.focus = 'seed'; }, label: 'seed', id: 'seed' });
    } else {
      ltext(T.enterName, cx - 100, 47, GREY); ltext(T.saved + ' ' + CW.folder(), cx - 100, 85, GREY);
      field(L.field, st.name, '', st.focus === 'name');
      h.hit.push({ x: L.field.x * s, y: L.field.y * s, w: L.field.w * s, h: L.field.h * s, fn: function () { st.focus = 'name'; }, label: 'name', id: 'name' });
      var ln = CW.MODE_LINES[st.mode];
      ltext(ln[0], cx - 150, 122, GREY); ltext(ln[1], cx - 150, 134, GREY);
      ltext(T.cheatsInfo, cx - 150, 172, GREY);
    }
    if (st.toast && Date.now() - st.toast.t < 8000) {   // SystemToast (WARNING): title + message, top right
      var tw = 160, tx = w / s - tw - 4;
      c.fillStyle = '#1e1e1e'; c.fillRect(tx * s, 4 * s, tw * s, 32 * s); c.strokeStyle = '#a0a0a0'; c.strokeRect(tx * s + .5, 4 * s + .5, tw * s - 1, 32 * s - 1);
      g.text(c, st.toast.title.slice(0, 26), (tx + 6) * s, 10 * s, s, 0xFFFF55, true); g.text(c, st.toast.body.slice(0, 26), (tx + 6) * s, 22 * s, s, 0xFFFFFF, true);
    }
    L.buttons.forEach(function (b) {
      var hov = b.active && mx >= b.x * s && mx < (b.x + b.w) * s && my >= b.y * s && my < (b.y + 20) * s;
      O.drawButton(c, b.x, b.y, b.w, b.label, !b.active ? 'disabled' : hov ? 'hover' : 'normal', s, 0, 0);
      h.hit.push({ x: b.x * s, y: b.y * s, w: b.w * s, h: 20 * s, fn: b.active ? function () { CW.press(b.id); } : function () {}, label: b.label, id: b.id, disabled: !b.active });
    });
  };
})(MCL);
