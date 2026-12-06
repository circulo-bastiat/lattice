// 15l3_jadehud.js — #13352 JADE-2: draws NS.Jade's lines as a vanilla tooltip box at the top centre.
// Switch: Settings.lookingAt (default OFF). OFF draws nothing and does not even ask the providers.
// Hidden while a GUI screen is open, while a boss bar is on screen (it sits at the same place) and in F1
// (the caller skips it when hideGui). The box is the vanilla tooltip (H.drawLinesTooltip) in the bitmap font.
(function (NS) {
  'use strict';
  var H = NS.Hud, J = NS.Jade;
  if (!H || !J) return;
  var LABEL = { harvest: 'Tool', canHarvest: 'Can harvest', growth: 'Growth', cook: 'Progress', fuel: 'Fuel', brew: 'Brewing',
    slots: 'Slots', record: 'Record', bees: 'Bees', honey: 'Honey', spawner: 'Spawns', item: 'Item', health: 'Health',
    armor: 'Armor', baby: 'Baby', breedCooldown: 'Breed cooldown', effect: 'Effect', jump: 'Jump height', speed: 'Speed (blocks/s)' };

  /** the {text, rgb} lines for a hit: the name white, the rest grey "Label: value". */
  H.lookingAtLines = function (hit, held) {
    var ls = J.lines(hit, held), out = [], i, l;
    for (i = 0; i < ls.length; i++) {
      l = ls[i];
      if (l.key === 'name') out.push({ text: l.text, rgb: 0xFFFFFF });
      else if (l.key === 'slot') out.push({ text: '  ' + l.text, rgb: 0xAAAAAA });
      else out.push({ text: (LABEL[l.key] || l.key) + ': ' + l.text, rgb: 0xAAAAAA });
    }
    return out;
  };

  /** what the overlay looks at: the crosshair's entity, else its block, else (fluid switch) the first fluid cell on the ray. */
  H.lookingAtHit = function () {
    var P = NS.Player, S = NS.Settings;
    if (!P) return null;
    if (P.targetEntity) return { kind: 'entity', e: P.targetEntity };
    if (P.hasTarget) return { kind: 'block', x: P.tx, y: P.ty, z: P.tz };
    if (S.lookingAtFluids && NS.Ray && P.lookVec) {
      var f = P.lookVec();
      var r = NS.Ray.cast(P.ex, P.ey + (P.eyeHeight || P.EYE), P.ez, f[0], f[1], f[2], P.reach, function (id) { return id !== 0; });
      if (r) return { kind: 'block', x: r.x, y: r.y, z: r.z };
    }
    return null;
  };

  H.lookingAtVisible = function () {
    var S = NS.Settings;
    if (!S || S.lookingAt !== true || S.hideGui || H.screen) return false;
    return !(H.bossBars && H.bossBars().length);
  };

  H.drawLookingAt = function (c) {
    if (!H.lookingAtVisible() || !NS.Gui || !NS.Gui.ready) return;
    var hit = H.lookingAtHit(); if (!hit) return;
    var P = NS.Player, I = NS.Inventory;
    var held = (I && P.inventory) ? I.getItem(P.inventory, P.slot) : null;
    var lines = H.lookingAtLines(hit, held);
    if (!lines.length) return;
    var s = H.scale, icon = null, st;
    if (hit.kind === 'block') { st = NS.World.getBlock(hit.x, hit.y, hit.z); }
    var at = { x: 0, y: 16, centre: true };
    H.drawLinesTooltip(c, lines, s, at);
    if (st && H.drawItem && NS.Items && NS.Items.names) {   // the target's item icon, left of the box
      var idx = NS.Items.names.indexOf(NS.Reg.names[NS.States.block[st]]);
      if (idx >= 0) {
        var ws = 0, i; for (i = 0; i < lines.length; i++) ws = Math.max(ws, NS.Gui.textWidth(lines[i].text));
        H.drawItem(c, { i: idx, n: 1 }, Math.round((H.w / s - ws) / 2 - 24) * s, 8 * s, 16 * s);
      }
    }
  };
})(MCL);
