// MC-Lite — G26e: the Advancements screen. Port of AdvancementsScreen / AdvancementTab / AdvancementTabType /
// AdvancementWidget geometry (gui/screen/advancement). Layout is pure (no DOM) so advscreencheck can compare it with vanilla.
(function (NS) {
  'use strict';
  var AS = NS.AdvScreen = {};
  AS.W = 252; AS.H = 140;                       // window.png
  AS.PX = 9; AS.PY = 18; AS.PW = 234; AS.PH = 113;   // the pannable area
  // AdvancementTabType: u, v, width, height, tabCount - top, bottom, left, right
  AS.TYPES = [
    { name: 'ABOVE', u: 0, v: 0, w: 28, h: 32, n: 8 },
    { name: 'BELOW', u: 84, v: 0, w: 28, h: 32, n: 8 },
    { name: 'LEFT', u: 0, v: 64, w: 32, h: 28, n: 5 },
    { name: 'RIGHT', u: 96, v: 64, w: 32, h: 28, n: 5 }
  ];
  AS.tabX = function (t, i) { return t.name === 'LEFT' ? -t.w + 4 : t.name === 'RIGHT' ? 248 : (t.w + 4) * i; };
  AS.tabY = function (t, i) { return t.name === 'ABOVE' ? -t.h + 4 : t.name === 'BELOW' ? 136 : t.h * i; };
  /** AdvancementTab.create: the i-th root takes the first type with room; null past 26 tabs. */
  AS.tabType = function (i) {
    for (var k = 0; k < AS.TYPES.length; k++) { if (i < AS.TYPES[k].n) return { type: AS.TYPES[k], index: i }; i -= AS.TYPES[k].n; }
    return null;
  };
  /** AdvancementTabType.drawBackground's texture u/v for tab `index` of its type. */
  AS.tabUV = function (t, index, selected) {
    var u = t.u; if (index > 0) u += t.w; if (index === t.n - 1) u += t.w;
    return { u: u, v: selected ? t.v + t.h : t.v };
  };
  AS.isClickOnTab = function (t, index, wx, wy, mx, my) {
    var x = wx + AS.tabX(t, index), y = wy + AS.tabY(t, index);
    return mx > x && mx < x + t.w && my > y && my < y + t.h;
  };
  AS.origin = function (gw, gh) { return { x: Math.floor((gw - AS.W) / 2), y: Math.floor((gh - AS.H) / 2) }; };

  /** One tab per displayed root, widgets at floor(x*28), floor(y*27); the pan bounds as in addWidget. */
  AS.build = function (manager) {
    var tabs = [];
    (manager ? manager.roots : []).forEach(function (root) {
      if (!root.display) return;
      var tt = AS.tabType(tabs.length); if (!tt) return;
      var tab = { root: root, type: tt.type, index: tt.index, widgets: [], originX: 0, originY: 0, init: false,
                  minX: 1e9, minY: 1e9, maxX: -1e9, maxY: -1e9 };
      var walk = function (a) {
        if (!a.display) return;
        var w = { adv: a, x: Math.floor(a.display.x * 28), y: Math.floor(a.display.y * 27) };
        tab.widgets.push(w);
        tab.minX = Math.min(tab.minX, w.x); tab.maxX = Math.max(tab.maxX, w.x + 28);
        tab.minY = Math.min(tab.minY, w.y); tab.maxY = Math.max(tab.maxY, w.y + 27);
        a.children.forEach(walk);
      };
      walk(root);
      tabs.push(tab);
    });
    return { tabs: tabs, selected: tabs.length ? tabs[0] : null };
  };
  /** AdvancementTab.render's first-frame centring. */
  AS.initTab = function (tab) {
    if (tab.init) return;
    tab.originX = 117 - Math.floor((tab.maxX + tab.minX) / 2);
    tab.originY = 56 - Math.floor((tab.maxY + tab.minY) / 2);
    tab.init = true;
  };
  /** AdvancementTab.move */
  AS.move = function (tab, dx, dy) {
    if (tab.maxX - tab.minX > AS.PW) tab.originX = Math.min(0, Math.max(-(tab.maxX - AS.PW), tab.originX + dx));
    if (tab.maxY - tab.minY > AS.PH) tab.originY = Math.min(0, Math.max(-(tab.maxY - AS.PH), tab.originY + dy));
  };
  /** Screen position (inside the pan area) of each widget's 26x26 frame, for the selected tab. */
  AS.layout = function (st, gw, gh, progress) {
    var o = AS.origin(gw, gh), t = st.selected, out = { win: o, tabs: [], widgets: [] };
    st.tabs.forEach(function (tb) { out.tabs.push({ tab: tb, x: o.x + AS.tabX(tb.type, tb.index), y: o.y + AS.tabY(tb.type, tb.index), w: tb.type.w, h: tb.type.h, selected: tb === t }); });
    if (!t) return out;
    AS.initTab(t);
    var ox = Math.floor(t.originX), oy = Math.floor(t.originY);
    t.widgets.forEach(function (w) {
      var p = progress && progress(w.adv), hidden = w.adv.display.hidden && !(p && p.isDone());
      if (!hidden) out.widgets.push({ adv: w.adv, x: o.x + AS.PX + ox + w.x, y: o.y + AS.PY + oy + w.y });
    });
    return out;
  };
  AS.state = null;
  AS.open = function () { AS.state = AS.build(NS.Adv && NS.Adv.manager); };
  AS.selectAt = function (gw, gh, mx, my) {
    var o = AS.origin(gw, gh), st = AS.state; if (!st || st.tabs.length < 2) return false;
    for (var i = 0; i < st.tabs.length; i++) if (AS.isClickOnTab(st.tabs[i].type, st.tabs[i].index, o.x, o.y, mx, my)) { st.selected = st.tabs[i]; return true; }
    return false;
  };
  AS.progressOf = function (a) {
    var pl = NS.player || (NS.Main && NS.Main.player);
    return pl && pl.advancements ? pl.advancements.getProgress(a) : null;
  };
  var plain = function (x) { return x == null ? '' : typeof x === 'string' ? x : (NS.Text && NS.Text.plain ? NS.Text.plain(x) : String(x.text || x.translate || '')); };
  /** textures/gui/advancements/backgrounds/<name>.png -> the sheet key (missing -> stone). */
  AS.bgSheet = function (b) {
    var m = /([a-z_]+)(\.png)?$/.exec(plain(b)); var n = m ? m[1] : 'stone';
    return 'adv_bg_' + ({ adventure: 1, end: 1, husbandry: 1, nether: 1, stone: 1 }[n] ? n : 'stone');
  };
  // AdvancementWidget.wrapDescription: greedy wrap at width - offset, the first offset within 10 of the target wins
  AS.wrap = function (txt, width) {
    var g = NS.Gui, best = null, bd = 1e9, offs = [0, 10, -10, 25, -25];
    for (var k = 0; k < offs.length; k++) {
      var lim = width - offs[k], lines = [], cur = '';
      txt.split(' ').forEach(function (wd) { var n = cur ? cur + ' ' + wd : wd; if (cur && g.textWidth(n) > lim) { lines.push(cur); cur = wd; } else cur = n; });
      lines.push(cur);
      var mx = 0; lines.forEach(function (l) { mx = Math.max(mx, g.textWidth(l)); });
      var d = Math.abs(mx - width); if (d <= 10) return lines; if (d < bd) { bd = d; best = lines; }
    }
    return best;
  };
  AS.draw = function (c, w, h, s) {
    var g = NS.Gui; if (!AS.state) AS.open();
    var gw = w / s, gh = h / s, L = AS.layout(AS.state, gw, gh, AS.progressOf), o = L.win, st = AS.state, t = st.selected;
    var bl = function (sheet, r, x, y) { g.blit(c, sheet, r, x * s, y * s, s); };
    var fl = function (x0, y0, x1, y1, col) { c.fillStyle = col; c.fillRect(x0 * s, y0 * s, (x1 - x0) * s, (y1 - y0) * s); };
    g.dim(c, w, h);
    var ax = o.x + AS.PX, ay = o.y + AS.PY;
    // drawAdvancementTree
    if (!t) {
      fl(ax, ay, ax + AS.PW, ay + AS.PH, '#000');
      g.text(c, plain('No advancements'), (ax + 117) * s - g.textWidth('No advancements') * s / 2, (ay + 56 - 4) * s, s, 0xFFFFFF, false);
      g.text(c, ':(', (ax + 117) * s - g.textWidth(':(') * s / 2, (ay + 113 - 9) * s, s, 0xFFFFFF, false);
    } else {
      c.save(); c.beginPath(); c.rect(ax * s, ay * s, AS.PW * s, AS.PH * s); c.clip();
      fl(ax, ay, ax + AS.PW, ay + AS.PH, '#000');
      var ox = Math.floor(t.originX), oy = Math.floor(t.originY), tx = ox % 16, ty = oy % 16, bg = AS.bgSheet(t.root.display.background);
      for (var i = -1; i <= 15; i++) for (var j = -1; j <= 8; j++) bl(bg, [0, 0, 16, 16], ax + tx + 16 * i, ay + ty + 16 * j);
      var vis = function (wd) { var p = AS.progressOf(wd.adv); return !wd.adv.display.hidden || (p && p.isDone()); };
      var byAdv = new Map(); t.widgets.forEach(function (wd) { byAdv.set(wd.adv, wd); });
      var parentOf = function (a) { do { a = a.parent; } while (a && !a.display); return a ? byAdv.get(a) : null; };
      var hl = function (x0, x1, y, col) { fl(ax + Math.min(x0, x1), ay + y, ax + Math.max(x0, x1) + 1, ay + y + 1, col); };
      var vl = function (x, y0, y1, col) { fl(ax + x, ay + Math.min(y0, y1) + 1, ax + x + 1, ay + Math.max(y0, y1), col); };
      [true, false].forEach(function (shadow) {
        var col = shadow ? '#000' : '#fff';
        t.widgets.forEach(function (wd) {
          var pw = parentOf(wd.adv); if (!pw) return;
          var x4 = ox + pw.x + 13, x5 = ox + pw.x + 30, y6 = oy + pw.y + 13, x7 = ox + wd.x + 13, y8 = oy + wd.y + 13;
          if (shadow) { hl(x5, x4, y6 - 1, col); hl(x5 + 1, x4, y6, col); hl(x5, x4, y6 + 1, col); hl(x7, x5 - 1, y8 - 1, col); hl(x7, x5 - 1, y8, col); hl(x7, x5 - 1, y8 + 1, col); vl(x5 - 1, y8, y6, col); vl(x5 + 1, y8, y6, col); }
          else { hl(x5, x4, y6, col); hl(x7, x5, y8, col); vl(x5, y8, y6, col); }
        });
      });
      t.widgets.forEach(function (wd) {
        if (!vis(wd)) return;
        var p = AS.progressOf(wd.adv), done = p && p.getProgressBarPercentage() >= 1, d = wd.adv.display;
        bl('adv_widgets', [d.frame.textureV, 128 + (done ? 0 : 26), 26, 26], ax + ox + wd.x + 3, ay + oy + wd.y);
        if (d.icon && d.icon.item) g.drawItem(c, NS.Inventory.stack(d.icon.item, 1), (ax + ox + wd.x + 8) * s, (ay + oy + wd.y + 5) * s, 16 * s);
      });
      c.restore();
    }
    // drawWindow
    bl('adv_window', [0, 0, 252, 140], o.x, o.y);
    if (L.tabs.length > 1) {
      L.tabs.forEach(function (tb) { var uv = AS.tabUV(tb.tab.type, tb.tab.index, tb.selected); bl('adv_tabs', [uv.u, uv.v, tb.w, tb.h], tb.x, tb.y); });
      var ic = { ABOVE: [6, 9], BELOW: [6, 6], LEFT: [10, 5], RIGHT: [6, 5] };
      L.tabs.forEach(function (tb) {
        var d = tb.tab.root.display, off = ic[tb.tab.type.name];
        if (d.icon && d.icon.item) g.drawItem(c, NS.Inventory.stack(d.icon.item, 1), (tb.x + off[0]) * s, (tb.y + off[1]) * s, 16 * s);
      });
    }
    g.text(c, 'Advancements', (o.x + 8) * s, (o.y + 6) * s, s, 0x404040, false);
    // drawWidgetTooltip
    var I = NS.Input, mx = I ? I.mx / s : -1e9, my = I ? I.my / s : -1e9;
    if (t) {
      var px = mx - ax, py = my - ay, ox2 = Math.floor(t.originX), oy2 = Math.floor(t.originY);
      if (px > 0 && px < AS.PW && py > 0 && py < AS.PH) {
        for (var k = 0; k < t.widgets.length; k++) {
          var wd = t.widgets[k], p = AS.progressOf(wd.adv);
          if (!(!wd.adv.display.hidden || (p && p.isDone()))) continue;
          var x4 = ox2 + wd.x, y4 = oy2 + wd.y;
          if (px >= x4 && px <= x4 + 26 && py >= y4 && py <= y4 + 26) { AS.tooltip(c, s, wd, p, ox2, oy2, ax, ay, gw); break; }
        }
      }
    }
    if (L.tabs.length > 1) L.tabs.forEach(function (tb) {
      if (mx > tb.x && mx < tb.x + tb.w && my > tb.y && my < tb.y + tb.h) {
        var ttl = plain(tb.tab.root.display.title), bw = g.textWidth(ttl) + 8;
        var qx = mx + 12, qy = my - 12; if (qx + bw > gw) qx -= 28 + bw;
        fl(qx - 3, qy - 3, qx + bw - 4 + 3, qy + 8 + 3, '#100010'); g.text(c, ttl, qx * s, qy * s, s, 0xFFFFFF, true);
      }
    });
    return true;
  };
  /** AdvancementWidget.drawTooltip, in gui px. (wd, progress, tab origin, pan-area origin, screen width) */
  AS.tooltip = function (c, s, wd, p, ox, oy, ax, ay, gw) {
    var g = NS.Gui, d = wd.adv.display, title = plain(d.title), desc = plain(d.description);
    var nreq = wd.adv.requirements ? wd.adv.requirements.length : 0, cw = g.textWidth('0') * String(nreq).length * 2;
    var extra = nreq > 1 ? g.textWidth('  ') + cw + g.textWidth('/') : 0;
    var base = 29 + g.textWidth(title) + extra, lines = AS.wrap(desc, base), width = base;
    lines.forEach(function (l) { width = Math.max(width, g.textWidth(l)); });
    width += 8;
    var frac = p && p.getProgressBarFraction ? p.getProgressBarFraction() : null, fw = frac ? g.textWidth(frac) : 0;
    var right = ax + ox + wd.x + width + 26 >= gw * 1 ? true : false;
    var below = 113 - oy - wd.y - 26 <= 6 + lines.length * 9;
    var pct = p ? p.getProgressBarPercentage() : 0, a = Math.floor(pct * width), s1, s2, s3;
    if (pct >= 1) { a = width >> 1; s1 = s2 = s3 = 0; } else if (a < 2) { a = width >> 1; s1 = s2 = s3 = 1; }
    else if (a > width - 2) { a = width >> 1; s1 = s2 = 0; s3 = 1; } else { s1 = 0; s2 = s3 = 1; }
    var b = width - a, y0 = ay + oy + wd.y, x0 = right ? ax + ox + wd.x - width + 26 + 6 : ax + ox + wd.x, hh = 32 + lines.length * 9;
    var bl = function (r, x, y) { g.blit(c, 'adv_widgets', r, x * s, y * s, s); };
    if (lines.length) {
      var yy = below ? y0 + 26 - hh : y0, E = 10;
      var rep = function (x, y, rw, rh, u, v, uw, vh) { for (var i = 0; i < rw; i += uw) for (var j = 0; j < rh; j += vh) bl([u, v, Math.min(uw, rw - i), Math.min(vh, rh - j)], x + i, y + j); };
      bl([0, 52, E, E], x0, yy); rep(x0 + E, yy, width - 20, E, E, 52, 180, 26);
      bl([190, 52, E, E], x0 + width - E, yy);
      bl([0, 68, E, E], x0, yy + hh - E); rep(x0 + E, yy + hh - E, width - 20, E, E, 68, 180, 26);
      bl([190, 68, E, E], x0 + width - E, yy + hh - E);
      rep(x0, yy + E, E, hh - 20, 0, 62, 200, 26); rep(x0 + E, yy + E, width - 20, hh - 20, E, 62, 180, 26); rep(x0 + width - E, yy + E, E, hh - 20, 190, 62, 200, 26);
    }
    bl([0, s1 * 26, a, 26], x0, y0); bl([200 - b, s2 * 26, b, 26], x0 + a, y0);
    bl([d.frame.textureV, 128 + s3 * 26, 26, 26], ax + ox + wd.x + 3, y0);
    var ty = y0 + 9;
    if (right) { g.text(c, title, (x0 + 5) * s, ty * s, s, 0xFFFFFF, true); if (frac) g.text(c, frac, (ax + ox + wd.x - fw) * s, ty * s, s, 0xFFFFFF, true); }
    else { g.text(c, title, (ax + ox + wd.x + 32) * s, ty * s, s, 0xFFFFFF, true); if (frac) g.text(c, frac, (ax + ox + wd.x + width - fw - 5) * s, ty * s, s, 0xFFFFFF, true); }
    var col = d.frame.titleFormat === 'dark_purple' ? 0xAA00AA : 0x55FF55;   // the description's style colour wins over -5592406
    lines.forEach(function (l, i) { g.text(c, l, (x0 + 5) * s, (below ? y0 + 26 - hh + 7 + i * 9 : y0 + 9 + 17 + i * 9) * s, s, col, false); });
    if (d.icon && d.icon.item) g.drawItem(c, NS.Inventory.stack(d.icon.item, 1), (ax + ox + wd.x + 8) * s, (y0 + 5) * s, 16 * s);
  };
})(MCL);
