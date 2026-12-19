// 02i_text.js — PLAN G12. Vanilla's text: the language table, the formatter, and components.
//
// ⚠ THIS IS A PARITY STAGE, NOT A CONVENIENCE. Up to here the game named a diamond sword by
// taking its registry id and swapping underscores for spaces — "diamond sword", lower case, in a
// GUI that has said "Diamond Sword" since 2011. Every string a player reads is on the parity side
// of the charter, and every one of them comes from `en_us.json` now (D-282).
//
// ── THE FORMATTER IS THE PART THAT IS EASY TO GET WRONG ──────────────────────────────────────
// ⚠⚠ `%s` AND `%N$s` INTERACT, AND NOT THE WAY YOU WOULD GUESS. Vanilla's `Language.getOrDefault`
// hands the template to a decomposer that keeps ONE sequential counter: a bare `%s` takes the next
// argument and advances it, while an indexed `%N$s` takes argument N-1 and **does not advance
// anything**. So in `"%s%2$s again %s"` with (a, b, c) the third placeholder is `b`, not `c` —
// the indexed one in the middle did not move the counter past it.
// ⚠ MOJANG SHIPS THE TEST VECTORS FOR THIS. `translation.test.complex` and its five siblings are
// in `en_us.json` for the sole purpose of Mojang's own unit tests, and `textcheck` evaluates all
// of them. The formatter here is graded against the game's fixtures, not against this project's
// reading of the rule — which is the same discipline as D-263's bytecode referee, for free.
//
// ── COMPONENTS ───────────────────────────────────────────────────────────────────────────────
// A component is a tree: a node with `text` (literal) or `translate` + `with` (translatable),
// an optional `extra` array of children, and a `style`. Style INHERITS down the tree and a child
// overrides only what it names — which is why a bold parent with a plain child still renders the
// child bold. `T.runs()` flattens a tree to the `[{text, style}]` list the HUD draws, resolving
// inheritance once, so nothing downstream has to know the tree exists.

(function (NS) {
  'use strict';

  var T = NS.Text = {
    ready: false,
    map: null,          // key -> template
    overrides: null,    // block name -> the key that names it, when it is not its own (D-282)
    keys: 0
  };

  // ── the sixteen colours, and the formatting codes ─────────────────────────────────────────
  // ⚠ THE RGB IS VANILLA'S `ChatFormatting`, not a guess at what "dark aqua" looks like. The
  // legacy `§` codes index the same table, which is why they are one list and not two.
  T.COLORS = {
    black: { code: '0', rgb: 0x000000 },
    dark_blue: { code: '1', rgb: 0x0000AA },
    dark_green: { code: '2', rgb: 0x00AA00 },
    dark_aqua: { code: '3', rgb: 0x00AAAA },
    dark_red: { code: '4', rgb: 0xAA0000 },
    dark_purple: { code: '5', rgb: 0xAA00AA },
    gold: { code: '6', rgb: 0xFFAA00 },
    gray: { code: '7', rgb: 0xAAAAAA },
    dark_gray: { code: '8', rgb: 0x555555 },
    blue: { code: '9', rgb: 0x5555FF },
    green: { code: 'a', rgb: 0x55FF55 },
    aqua: { code: 'b', rgb: 0x55FFFF },
    red: { code: 'c', rgb: 0xFF5555 },
    light_purple: { code: 'd', rgb: 0xFF55FF },
    yellow: { code: 'e', rgb: 0xFFFF55 },
    white: { code: 'f', rgb: 0xFFFFFF }
  };
  var CODE_TO_COLOR = Object.create(null);
  for (var cn in T.COLORS) CODE_TO_COLOR[T.COLORS[cn].code] = cn;
  // k l m n o are obfuscated, bold, strikethrough, underline, italic; r resets everything.
  T.STYLE_CODES = { k: 'obfuscated', l: 'bold', m: 'strikethrough', n: 'underlined', o: 'italic' };

  /** A colour as 0xRRGGBB, from a name or a `#rrggbb` literal. -1 when it is neither. */
  T.colorOf = function (name) {
    if (typeof name !== 'string') return -1;
    // TextColor.parse: `#` + any Integer.parseInt(.., 16) value ("#fff" is 0x000FFF); the draw masks to 24 bits
    var c = T.TextColor.parse(name);
    return c ? (c.rgb & 0xFFFFFF) : -1;
  };

  // ── the language table ────────────────────────────────────────────────────────────────────
  T.init = function (data) {
    if (!data || !data.lang) { T.ready = false; return T; }
    var bytes = NS.Z.unpack(data.lang, data.langBytes);
    var CH = 8192, parts = [];
    for (var i = 0; i < bytes.length; i += CH) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CH, bytes.length))));
    }
    // ⚠ the blob is UTF-8 and the loop above read it as bytes, so it is decoded here rather than
    // char by char: `en_us.json` carries real non-ASCII (the em dashes in the credits, "Ō" in a
    // music disc's author) and `String.fromCharCode` over raw bytes would mangle every one.
    var json = (typeof TextDecoder !== 'undefined')
      ? new TextDecoder('utf-8').decode(bytes)
      : decodeURIComponent(escape(parts.join('')));
    T.map = JSON.parse(json);
    T.keys = 0;
    for (var k in T.map) T.keys++;
    T.overrides = (data.langOverrides && JSON.parse(data.langOverrides)) || Object.create(null);
    T.ready = true;
    // #13811: extra jar languages (sparse overlays over en_us); a stored choice is applied by Options.
    var ex = data.langExtra || [];
    for (var e = 0; e < ex.length; e++) {
      var eb = NS.Z.unpack(ex[e].b64, ex[e].rawBytes);
      var ej = (typeof TextDecoder !== 'undefined') ? new TextDecoder('utf-8').decode(eb) : decodeURIComponent(escape(String.fromCharCode.apply(null, eb)));
      T.addLanguage(ex[e].code, ex[e].name, ex[e].region, JSON.parse(ej));
    }
    if (NS.Settings && NS.Settings.language) T.setLanguage(NS.Settings.language);   // the saved choice
    return T;
  };

  /** The raw template for a key, or the key itself — which is exactly what vanilla renders. */
  T.template = function (key) {
    if (!T.map) return key;
    var ov = T.overlay, v;
    if (ov) { v = ov[key]; if (typeof v === 'string') return v; }   // selected language, then en_us (vanilla's ClientLanguage fallback)
    v = T.map[key];
    return (typeof v === 'string') ? v : key;
  };
  T.has = function (key) { return !!(T.map && typeof T.map[key] === 'string'); };

  // ── language selection (#13811) ───────────────────────────────────────────────────────────
  // en_us is always loaded and is the fallback; a registered language is a sparse overlay of
  // key -> template. Nothing but en_us is embedded yet: the 1.18.2 client jar has no other lang
  // file (they live in the asset index), so a real second language is added with addLanguage().
  T.languages = { en_us: { name: 'English', region: 'US', map: null } };
  T.code = 'en_us';
  T.overlay = null;
  T.addLanguage = function (code, name, region, map) { T.languages[code] = { name: name, region: region, map: map }; return T; };
  T.setLanguage = function (code) {
    var l = T.languages[code];
    if (!l) return false;
    T.code = code; T.overlay = l.map || null;
    return true;
  };

  /** A hard-coded English UI label rendered in the selected language (#13571): exact en_us value -> its key(s) -> overlay.
   *  Only when every key sharing that English value translates identically, so an ambiguous label stays English. */
  T.localizeLabel = function (en) {
    var ov = T.overlay;
    if (!ov || !T.map || typeof en !== 'string') return en;
    if (!T._rev || T._revMap !== T.map) {
      T._revMap = T.map; T._rev = Object.create(null);
      for (var k in T.map) { var v = T.map[k]; if (typeof v === 'string') (T._rev[v] || (T._rev[v] = [])).push(k); }
    }
    var ks = T._rev[en]; if (!ks) return en;
    var out = null;
    for (var i = 0; i < ks.length; i++) {
      var t = ov[ks[i]]; if (typeof t !== 'string') t = en;
      if (out === null) out = t; else if (out !== t) return en;
    }
    return out === null ? en : out;
  };

  /**
   * `Language.getOrDefault(key)` with `%s`/`%N$s` substitution — vanilla's `decomposeTemplate`.
   *
   * ⚠ ONE SEQUENTIAL COUNTER, AND THE INDEXED FORM DOES NOT ADVANCE IT. See this file's header;
   * `textcheck` runs Mojang's own `translation.test.*` fixtures through this function.
   * ⚠ `%%` IS A LITERAL PERCENT and is consumed before anything else looks at it, so `"%%s"` is
   * the two characters `%s` and takes no argument at all.
   * ⚠ A MALFORMED TEMPLATE IS LEFT ALONE. `"hi %"` and `"hi %  s"` render as themselves; vanilla
   * throws and the caller falls back to the raw string, which comes to the same picture.
   */
  T.format = function (template, args) {
    if (typeof template !== 'string') return '';
    if (template.indexOf('%') < 0) return template;
    var out = '', i = 0, next = 0, n = template.length;
    args = args || [];
    while (i < n) {
      var ch = template.charAt(i);
      if (ch !== '%') { out += ch; i++; continue; }
      if (i + 1 >= n) { out += '%'; i++; continue; }          // a trailing % is literal
      var c1 = template.charAt(i + 1);
      if (c1 === '%') { out += '%'; i += 2; continue; }        // %% -> %
      if (c1 === 's') { out += argAt(args, next++); i += 2; continue; }
      // %N$s — digits, a dollar, an s. Anything else is not a placeholder and stays as it is.
      var j = i + 1, digits = '';
      while (j < n && template.charAt(j) >= '0' && template.charAt(j) <= '9') { digits += template.charAt(j); j++; }
      if (digits && j + 1 < n && template.charAt(j) === '$' && template.charAt(j + 1) === 's') {
        out += argAt(args, parseInt(digits, 10) - 1);          // 1-based, and it does NOT advance `next`
        i = j + 2;
        continue;
      }
      out += '%'; i++;                                         // not a placeholder after all
    }
    return out;
  };

  function argAt(args, idx) {
    if (idx < 0 || idx >= args.length) return '';
    var a = args[idx];
    if (a === null || a === undefined) return '';
    return (typeof a === 'object') ? T.plain(a) : String(a);
  }

  /** `translate(key, ...)` — the template for `key`, formatted. The one call most code wants. */
  T.translate = function (key, args) { return T.format(T.template(key), args); };

  // ── names ─────────────────────────────────────────────────────────────────────────────────
  /**
   * A block's display name.
   * ⚠ THE 18 OVERRIDES ARE VANILLA'S OWN RULE, NOT A FALLBACK CHAIN (D-282). A wall banner has no
   * string of its own — `WallBannerBlock.getDescriptionId()` returns the standing banner's — and
   * the two item frames are entities, named by their item. `pack-lang` derives the table and
   * asserts it is exactly those eighteen, so this is one lookup with a table beside it rather
   * than three lookups in a row (D-280).
   */
  T.blockName = function (name) {
    if (!name) return '';
    var bare = String(name).replace(/^minecraft:/, '');
    var over = T.overrides && T.overrides[bare];
    return T.template(over || ('block.minecraft.' + bare));
  };

  /**
   * An item's display name. ⚠ A BLOCK ITEM IS NAMED BY ITS BLOCK KEY — `item.minecraft.stone`
   * does not exist and never has — so this asks for the item key and takes the block key when
   * there is none. That is two named cases, not an open-ended search.
   */
  T.itemName = function (name) {
    if (!name) return '';
    var bare = String(name).replace(/^minecraft:/, '');
    if (T.has('item.minecraft.' + bare)) return T.template('item.minecraft.' + bare);
    return T.blockName(bare);
  };

  // ── components ────────────────────────────────────────────────────────────────────────────
  /** A literal. */
  T.literal = function (text, style) {
    var c = { text: String(text) };
    if (style) c.style = style;
    return c;
  };
  /** A translatable node. `args` are components or plain values, as vanilla's `with` is. */
  T.translatable = function (key, args, style) {
    var c = { translate: key };
    if (args && args.length) c.with = args.slice();
    if (style) c.style = style;
    return c;
  };
  /**
   * ⚠ THE STYLE KEYS THIS ENGINE UNDERSTANDS, and the ONLY place they are listed. Vanilla's JSON
   * puts them at the TOP LEVEL of a node — `{"text":"hi","color":"red","bold":true}` — while this
   * engine keeps them under `.style`, so `fromJson` lifts them and `toJson` would put them back.
   */
  T.JSON_STYLE = ['color', 'bold', 'italic', 'underlined', 'strikethrough', 'obfuscated'];

  /**
   * ⚠ WHAT A COMPONENT CAN BE IN VANILLA AND IS NOT HERE. Named, because a `/tellraw` that
   * silently renders `{"selector":"@p"}` as nothing is indistinguishable from a broken command.
   * `score` and `nbt` need a scoreboard and an NBT store, neither of which exists yet; `clickEvent` is parsed below and run by Chat.handleClick.
   * (`hoverEvent` is parsed below and drawn by the open chat screen.)
   */
  T.JSON_OWED = [];

  /**
   * `Component.Serializer.fromJson` — a JSON value to a component tree.
   *
   * ⚠⚠ **AN ARRAY IS NOT A LIST OF SIBLINGS: ITS FIRST ELEMENT IS THE PARENT.** Vanilla folds
   * `["a", "b", "c"]` into `"a"` with `b` and `c` as its `extra`, which means the FIRST element's
   * style is inherited by the rest. Building a bare container instead gives a line where the
   * first word's colour mysteriously fails to reach the others.
   *
   * ⚠ AND A BARE STRING IS A COMPONENT. `/tellraw @s "hello"` is legal and common.
   *
   * Throws `{ json: true, why: <string> }` on anything it cannot read, so the caller can raise
   * the game's own `argument.component.invalid` with the reason in it.
   */
  // JsonPrimitive.getAsBoolean: a boolean as is, anything else Boolean.parseBoolean(getAsString) ("false" is false, "1" is false)
  function jsonBool(x) { return typeof x === 'boolean' ? x : String(x).toLowerCase() === 'true'; }
  T.fromJson = function (v) {
    var bad = function (why) { var e = new Error(why); e.json = true; e.why = why; throw e; };
    var one = function (node) {
      if (node === null || node === undefined) bad("Don't know how to turn null into a Component");
      if (typeof node === 'string') return T.literal(node);
      if (typeof node === 'number' || typeof node === 'boolean') return T.literal(String(node));
      if (Object.prototype.toString.call(node) === '[object Array]') {
        // Text.Serializer.deserialize: an array folds into its first element; an empty one is null (and a null
        // sibling is skipped here where vanilla appends it silently)
        var head = null;
        for (var a = 0; a < node.length; a++) { var el = one(node[a]); if (head === null) head = el; else if (el !== null) T.append(head, el); }
        return head;
      }
      if (typeof node !== 'object') bad('not an object');
      var out = null;
      if (typeof node.text === 'string') out = T.literal(node.text);
      else if (typeof node.translate === 'string') {
        var args = [];
        if (node['with'] && node['with'].length) {
          for (var w = 0; w < node['with'].length; w++) {
            var a2 = node['with'][w];
            args.push(typeof a2 === 'object' ? one(a2) : a2);
          }
        }
        out = T.translatable(node.translate, args);
      } else if (typeof node.keybind === 'string') {
        out = { keybind: node.keybind };
      } else if (typeof node.nbt === 'string') {
        // NbtText: exactly one of block|entity|storage names the source (Texts.parse)
        var src = typeof node.block === 'string' ? 'block' : typeof node.entity === 'string' ? 'entity'
                : typeof node.storage === 'string' ? 'storage' : null;
        if (!src) bad('Don\'t know how to turn ' + JSON.stringify(node) + ' into a Component');
        out = { nbt: node.nbt, source: src, target: node[src], interpret: node.interpret === true };
        if (node.separator !== undefined) out.separator = one(node.separator);
      } else if (typeof node.selector === 'string') {
        // SelectorText: parsed now so a bad selector is an argument error; evaluated by T.resolve
        var SC = NS.Commands, BR = NS.Brig;
        if (SC && SC.arg && BR) {
          try { SC.arg.entity(false).parse(new BR.Reader(node.selector)); } catch (se) { bad(String((se && (se.message || se.key)) || se)); }
        }
        out = { selector: node.selector };
        if (node.separator !== undefined) out.separator = one(node.separator);
      } else if (node.score !== undefined) {
        // ScoreText.parse: both strings are required; the value is looked up at send time (T.resolveScores)
        if (!node.score || typeof node.score.name !== 'string' || typeof node.score.objective !== 'string') bad('A score component needs a least a name and an objective');
        out = { text: '', score: { name: node.score.name, objective: node.score.objective } };
      } else {
        for (var o = 0; o < T.JSON_OWED.length; o++) {
          if (node[T.JSON_OWED[o]] !== undefined) bad(T.JSON_OWED[o] + ' is not supported');
        }
        bad("Don't know how to turn " + JSON.stringify(node) + ' into a Component');
      }
      var style = null;
      for (var k = 0; k < T.JSON_STYLE.length; k++) {
        var key = T.JSON_STYLE[k];
        if (node[key] === undefined) continue;
        if (!style) style = {};
        style[key] = key === 'color' ? String(node[key]) : jsonBool(node[key]);
      }
      if (node.hoverEvent !== undefined) {
        if (!style) style = {};
        style.hoverEvent = T.parseHover(node.hoverEvent, bad, one);
      }
      if (node.clickEvent !== undefined) {
        if (!style) style = {};
        var ce = T.parseClick(node.clickEvent, bad); if (ce) style.clickEvent = ce;
      }
      if (style) out.style = style;
      if (node.extra !== undefined) {
        if (Object.prototype.toString.call(node.extra) !== '[object Array]') {
          // JsonHelper.getType: StringUtils.abbreviateMiddle(String.valueOf(element), "...", 10)
          var ex = JSON.stringify(node.extra);
          if (ex.length > 10) ex = ex.substring(0, 4) + '...' + ex.substring(ex.length - 3);
          bad('Expected extra to be a JsonArray, was ' + (node.extra === null ? 'null (json)' : typeof node.extra === 'object' ? 'an object (' + ex + ')'
            : typeof node.extra === 'string' ? ex : (typeof node.extra === 'number' ? 'a number (' : 'a boolean (') + ex + ')'));
        }
        if (!node.extra.length) bad('Unexpected empty array of components');
        for (var e2 = 0; e2 < node.extra.length; e2++) { var xe = one(node.extra[e2]); if (xe !== null) T.append(out, xe); }
      }
      return out;
    };
    return one(v);
  };

  /** ClickEvent.Action names, 1.18.2 (all five are user-usable; twitch/file ones are not). */
  T.CLICK_ACTIONS = ['open_url', 'open_file', 'run_command', 'suggest_command', 'change_page', 'copy_to_clipboard'];
  T.parseClick = function (c, bad) {
    if (!c || typeof c !== 'object') bad('clickEvent is not an object');
    if (T.CLICK_ACTIONS.indexOf(c.action) < 0) bad('unknown clickEvent action ' + c.action);
    if (typeof c.value !== 'string') bad('clickEvent has no value');
    if (c.action === 'open_file') return null; // ClickEvent.Action.isUserDefinable is false: Style.Serializer drops it
    return { action: c.action, value: c.value };
  };

  /**
   * `KeyBinding.getLocalizedName` — the display name of the key a binding is bound to NOW (never
   * cached: the Controls screen rebinds). Unbound -> `key.keyboard.unknown`; an id nobody
   * registered renders as itself, as vanilla's `KeybindText` does. A key with no lang entry is
   * its glyph upper-cased (`key.keyboard.e` -> `E`); `key.mouse.N` is `Button N+1`.
   */
  T.keybindName = function (id) {
    var I = NS.Input, b = I && I.BINDINGS;
    if (!b || !Object.prototype.hasOwnProperty.call(b, id)) return id;
    var k = b[id] || 'key.keyboard.unknown';
    if (T.has(k)) return T.translate(k);
    var m = /^key\.mouse\.(\d+)$/.exec(k);
    if (m) return T.translate('key.mouse', [String(+m[1] + 1)]);
    return k.replace(/^key\.keyboard\./, '').toUpperCase();
  };

  /**
   * `Texts.parse` for a selector node: every `{selector}` in the tree becomes the matched entities'
   * names (custom name or type name, team-coloured) joined by `separator` (default `, ` in gray,
   * Texts.join). No match is empty. Returns a new tree; `source` is the command source.
   */
  T.resolve = function (c, source) {
    if (c === null || typeof c !== 'object') return c;
    if (Array.isArray(c)) return c.map(function (x) { return T.resolve(x, source); });
    var out;
    if (typeof c.selector === 'string') {
      var sel = NS.Commands.arg.entity(false).parse(new NS.Brig.Reader(c.selector));
      var sep = c.separator !== undefined ? T.resolve(c.separator, source) : T.literal(', ', { color: 'gray' });
      var SB = NS.Scoreboard;
      out = T.literal('');
      NS.Commands.resolve(sel, source).forEach(function (t, i) {
        var e = t.e || {}, nm = t.kind === 'player' ? t.name
          : (e.customName != null ? String(e.customName) : T.template('entity.minecraft.' + String(e.type)));
        var team = SB ? SB.teamOf(SB.holderOf(e, t.name)) : null;
        var node = T.literal(nm, team && team.color && team.color !== 'reset' ? { color: team.color } : null);
        if (i) T.append(out, sep);
        T.append(out, node);
      });
    } else out = Object.assign({}, c);
    if (c.extra) out.extra = c.extra.map(function (x) { return T.resolve(x, source); });
    if (c.with) out['with'] = c['with'].map(function (x) { return T.resolve(x, source); });
    return out;
  };

  /**
   * `ScoreText.resolve` over a whole tree: every `score` node becomes a literal holding the number
   * `lookup(name, objective)` returns, or '' when it returns null (a missing score renders as empty).
   * Returns a copy; the parsed tree is left alone.
   */
  T.resolveScores = function (node, lookup) {
    if (!node || typeof node !== 'object') return node;
    var out = {}, k;
    for (k in node) out[k] = node[k];
    if (node.score) { var v = lookup(node.score.name, node.score.objective); out.text = v === null || v === undefined ? '' : String(v); delete out.score; }
    if (node.extra) out.extra = node.extra.map(function (x) { return T.resolveScores(x, lookup); });
    if (node['with']) out['with'] = node['with'].map(function (x) { return T.resolveScores(x, lookup); });
    return out;
  };

  /**
   * `HoverEvent.deserialize`: `{action, contents}` (1.18.2 also reads the legacy `value`).
   * show_text -> a component; show_item -> {id, Count, tag}; show_entity -> {type, id, name?}.
   */
  T.parseHover = function (h, bad, one) {
    if (!h || typeof h !== 'object') bad('hoverEvent is not an object');
    var act = h.action, c = h.contents !== undefined ? h.contents : h.value;
    if (act === 'show_text') {
      if (c === undefined) bad('hoverEvent show_text has no contents');
      return { action: act, value: one(c) };
    }
    if (act === 'show_item') {
      if (typeof c === 'string') c = { id: c };
      if (!c || typeof c.id !== 'string') bad('hoverEvent show_item has no id');
      return { action: act, value: { id: c.id, Count: c.count !== undefined ? c.count | 0 : (c.Count !== undefined ? c.Count | 0 : 1), tag: c.tag } };
    }
    if (act === 'show_entity') {
      if (!c || typeof c.type !== 'string' || typeof c.id !== 'string') bad('hoverEvent show_entity needs type and id');
      return { action: act, value: { type: c.type, id: c.id, name: c.name !== undefined ? one(c.name) : null } };
    }
    return bad('unknown hoverEvent action ' + act);
  };

  /**
   * The tooltip lines for a hover event, as [{text, rgb}]. `itemLines(value)` supplies the item
   * stack tooltip (the HUD's, so it is the same lines the inventory draws).
   * show_entity is `EntityContent.getTooltip`: the name, `gui.entity_tooltip.type`, the UUID.
   */
  T.hoverLines = function (ev, itemLines) {
    if (!ev) return [];
    var out = [], i;
    if (ev.action === 'show_text') {
      var runs = T.runs(ev.value, null), text = '';
      var col = 0xFFFFFF;
      for (i = 0; i < runs.length; i++) {
        if (runs[i].style && runs[i].style.color !== undefined && T.colorOf(runs[i].style.color) >= 0) col = T.colorOf(runs[i].style.color);
        var parts = runs[i].text.split('\n');
        for (var p = 0; p < parts.length; p++) {
          if (p > 0) { out.push({ text: text, rgb: col }); text = ''; }
          text += parts[p];
        }
      }
      out.push({ text: text, rgb: col });
    } else if (ev.action === 'show_item') {
      out = itemLines ? itemLines(ev.value) : [];
    } else if (ev.action === 'show_entity') {
      var v = ev.value;
      if (v.name) out.push({ text: T.plain(v.name), rgb: 0xFFFFFF });
      out.push({ text: T.translate('gui.entity_tooltip.type', [T.template('entity.' + v.type.replace(/^minecraft:/, 'minecraft.'))]), rgb: 0xFFFFFF });
      out.push({ text: v.id, rgb: 0xFFFFFF });
    }
    return out;
  };

  /** Append a child. Returns the parent, so trees read left to right. */
  T.append = function (parent, child) {
    if (!parent.extra) parent.extra = [];
    parent.extra.push(child);
    return parent;
  };

  var STYLE_KEYS = ['color', 'bold', 'italic', 'underlined', 'strikethrough', 'obfuscated', 'hoverEvent', 'clickEvent'];

  /**
   * ⚠ STYLE INHERITS AND A CHILD OVERRIDES ONLY WHAT IT NAMES. `undefined` is not `false`: a
   * child that says nothing about `bold` inside a bold parent is bold, and a child that says
   * `bold: false` is not. Collapsing the two is the commonest component bug there is, and it
   * shows up as a whole death message going bold because one name in it was.
   */
  T.mergeStyle = function (parent, child) {
    if (!child) return parent || null;
    var out = {}, k, i;
    if (parent) for (i = 0; i < STYLE_KEYS.length; i++) { k = STYLE_KEYS[i]; if (parent[k] !== undefined) out[k] = parent[k]; }
    for (i = 0; i < STYLE_KEYS.length; i++) { k = STYLE_KEYS[i]; if (child[k] !== undefined) out[k] = child[k]; }
    return out;
  };

  /**
   * Flatten a component tree to `[{text, style}]`, style resolved.
   * ⚠ THE ORDER IS VANILLA'S: a node's own content comes before its `extra`, and a translatable
   * node's arguments are visited in the order the TEMPLATE puts them, not the order they were
   * given — which is why the substitution happens here rather than by string concatenation.
   */
  T.runs = function (component, inherited) {
    var out = [];
    visit(component, inherited || null, out);
    return out;
  };

  function visit(c, inherited, out) {
    if (c === null || c === undefined) return;
    if (typeof c === 'string' || typeof c === 'number' || typeof c === 'boolean') {
      if (String(c)) out.push({ text: String(c), style: inherited || null });
      return;
    }
    if (Array.isArray(c)) { for (var a = 0; a < c.length; a++) visit(c[a], inherited, out); return; }
    var style = T.mergeStyle(inherited, c.style);
    if (typeof c.text === 'string') {
      // legacy § codes inside a literal become style changes, as vanilla's own chat does
      pushLegacy(c.text, style, out);
    } else if (typeof c.translate === 'string') {
      var tpl = T.template(c.translate);
      var args = c.with || [];
      // ⚠ the template is walked HERE so an argument that is itself a component keeps its style
      // instead of being flattened to text first.
      walkTemplate(tpl, args, style, out);
    }
    else if (typeof c.keybind === 'string') out.push({ text: T.keybindName(c.keybind), style: style });
    else if (typeof c.nbt === 'string') visitNbt(c, style, out);
    if (c.extra) for (var i = 0; i < c.extra.length; i++) visit(c.extra[i], style, out);
  }

  /**
   * `T.nbtResolve(node)` is set by the command layer (it owns selectors, block entities and storage)
   * and returns the matched values as `{snbt, str}`: the SNBT form, and the string itself when the
   * value was a string. Unset or no match renders nothing, as vanilla's empty stream does.
   */
  T.nbtResolve = null;
  function visitNbt(c, style, out) {
    var res = T.nbtResolve ? T.nbtResolve(c) : [];
    var sep = c.separator || T.literal(', ');
    for (var i = 0; i < res.length; i++) {
      if (i > 0) visit(sep, style, out);
      if (c.interpret) {
        var comp = null;
        try { comp = T.fromJson(JSON.parse(res[i].str !== undefined ? res[i].str : res[i].snbt)); } catch (e) { comp = null; }
        if (comp) visit(comp, style, out);
      } else visit(T.literal(res[i].snbt), style, out);
    }
  }

  /** The same scan as `T.format`, but emitting runs so component arguments survive. */
  function walkTemplate(tpl, args, style, out) {
    var i = 0, next = 0, n = tpl.length, lit = '';
    while (i < n) {
      var ch = tpl.charAt(i);
      if (ch !== '%') { lit += ch; i++; continue; }
      if (i + 1 >= n) { lit += '%'; i++; continue; }
      var c1 = tpl.charAt(i + 1);
      if (c1 === '%') { lit += '%'; i += 2; continue; }
      var idx = -1, adv = 0;
      if (c1 === 's') { idx = next++; adv = 2; }
      else {
        var j = i + 1, digits = '';
        while (j < n && tpl.charAt(j) >= '0' && tpl.charAt(j) <= '9') { digits += tpl.charAt(j); j++; }
        if (digits && j + 1 < n && tpl.charAt(j) === '$' && tpl.charAt(j + 1) === 's') {
          idx = parseInt(digits, 10) - 1; adv = (j + 2) - i;
        } else { lit += '%'; i++; continue; }
      }
      if (lit) { pushLegacy(lit, style, out); lit = ''; }
      visit(args[idx], style, out);
      i += adv;
    }
    if (lit) pushLegacy(lit, style, out);
  }

  /**
   * ⚠ `§` CODES ARE A SECOND STYLE SYSTEM AND BOTH ARE LIVE. A literal carrying `§cred§r` must
   * come out as two runs, because that is how every sign, book and server message written before
   * components still reads. `§r` resets to the INHERITED style, not to nothing.
   */
  function pushLegacy(text, style, out) {
    if (text.indexOf('§') < 0) { if (text) out.push({ text: text, style: style || null }); return; }
    var cur = style, buf = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch === '§' && i + 1 < text.length) {
        var code = text.charAt(i + 1).toLowerCase();
        var known = (code === 'r') || !!CODE_TO_COLOR[code] || !!T.STYLE_CODES[code];
        if (known) {
          if (buf) { out.push({ text: buf, style: cur || null }); buf = ''; }
          if (code === 'r') cur = style;
          else if (CODE_TO_COLOR[code]) {
            // ⚠ a COLOUR code clears the decorations, which is vanilla's `§` behaviour and is why
            // `§lbold §ered` is not bold: the colour reset it.
            cur = T.mergeStyle(null, { color: CODE_TO_COLOR[code] });
          } else {
            var add = {}; add[T.STYLE_CODES[code]] = true;
            cur = T.mergeStyle(cur, add);
          }
          i++;
          continue;
        }
      }
      buf += ch;
    }
    if (buf) out.push({ text: buf, style: cur || null });
  }

  /** The whole tree as one string, styles discarded — for logs, checks and window titles. */
  T.plain = function (component) {
    var runs = T.runs(component, null), s = '';
    for (var i = 0; i < runs.length; i++) s += runs[i].text;
    return s;
  };

  // ── death messages ────────────────────────────────────────────────────────────────────────
  /**
   * ⚠ THE KEY IS THE DAMAGE SOURCE'S, and G5's ten sources are named exactly as vanilla names
   * them so the mapping is the identity. `death.attack.<id>` with the victim's name; the
   * `.player` variant when a killer is known, which is the shape vanilla uses for every source.
   * `textcheck` asserts every one of G5's sources resolves to a real key IN BOTH DIRECTIONS —
   * `pack-lang` refuses to build without the ten keys, and the check refuses a source with no key.
   */
  /**
   * EntityDamageSource.getDeathMessage: the `.item` variant needs a NON-EMPTY main-hand stack that
   * `hasCustomName`; its argument is `toHoverableText()`, the name in square brackets. Returns the
   * name component or null (no stack, or no custom name — a plain "Iron Sword" is not named).
   */
  T.heldItemName = function (stack) {
    if (!stack || !(stack.n > 0 || stack.n === undefined)) return null;
    var nm = stack.nbt && stack.nbt.name;
    if (!nm && stack.t && stack.t.display && stack.t.display.Name) { try { nm = JSON.parse(stack.t.display.Name).text; } catch (x) { nm = null; } }
    if (nm == null || nm === '') return null;
    return T.translatable('chat.square_brackets', [T.literal(String(nm), { italic: true })]);
  };

  T.ENTITY_SOURCE_CAUSES = { sting: 1, fireworks: 1, mob: 1, player: 1, arrow: 1, trident: 1, fireball: 1, witherSkull: 1, thrown: 1, indirectMagic: 1, thorns: 1 };
  T.deathMessage = function (victim, cause, killer, heldName) {
    var base = 'death.attack.' + (cause || 'generic');
    if (killer && heldName && T.has(base + '.item')) return T.translatable(base + '.item', [victim, killer, heldName]);
    // DamageSource.badRespawnPoint: "%s was killed by [Intentional Game Design]" (lang has it as .message + .link).
    if (cause === 'badRespawnPoint' && !T.has(base)) return victim + ' was killed by [Intentional Game Design]';
    // EntityDamageSource/ProjectileDamageSource.getDeathMessage never adds `.player`: its two-argument key is `base` itself
    // (sting, fireworks: "%1$s was stung to death" ignores the attacker). Only the plain DamageSource + primeAdversary path
    // (inFire, lava, explosion -> `explosion.player`, ...) uses `.player`. (#13614)
    if (killer && !T.ENTITY_SOURCE_CAUSES[cause]) {
      var withKiller = base + '.player';
      if (T.has(withKiller)) return T.translatable(withKiller, [victim, killer]);
    }
    if (!T.has(base)) base = 'death.attack.generic';
    // #647 -- `death.attack.fireball` ("%1$s was fireballed by %2$s") takes the attacker itself
    // (no `.player` variant); an unused %2 in any other template is ignored.
    return T.translatable(base, killer ? [victim, killer] : [victim]);
  };
  /**
   * LivingEntity.getDisplayName for a death message: the custom name, else the translated
   * `entity.minecraft.<type>` (the player keeps its name). Never the raw registry id.
   */
  T.entityDisplayName = function (e, fallback) {
    if (!e) return fallback || null;
    var n = e.customName || e.name;
    if (n) return String(n);
    var k = 'entity.minecraft.' + e.type;
    return e.type && T.ready && T.has(k) ? T.plain(T.translatable(k, [])) : (e.type || fallback || null);
  };
  /**
   * The lang-key id vanilla's DamageSource would carry for a combat `src` tag: a projectile is
   * `arrow`, a fireball `fireball`, an explosion `explosion`, a melee blow `mob` (`player` from the player).
   */
  T.deathCauseOf = function (src, killer, player) {
    var s = src && src.source;
    if (s === 'projectile') return killer ? 'arrow' : 'generic';
    if (s === 'fireball' || s === 'explosion' || s === 'witherSkull' || s === 'sting') return s;
    if (killer) return killer === player ? 'player' : 'mob';
    return s || 'generic';
  };
  // ── net/minecraft/text: TextColor, CharacterVisitor, OrderedText, StringVisitable, MutableText, BaseText,
  // ParsableText, TranslationException (#11761). Java Optional is `{v}` / null here; Style is the plain object above.
  /** TextColor: BY_NAME is the 16 ChatFormatting colours; fromRgb has no name (toString is #%06X). */
  var TC = T.TextColor = {};
  function hex6(n) { var h = (n >>> 0).toString(16).toUpperCase(); while (h.length < 6) h = '0' + h; return '#' + h; }
  function mkColor(rgb, name) {
    return { rgb: rgb, name: name || null, getRgb: function () { return this.rgb; },
      getName: function () { return this.name !== null ? this.name : hex6(this.rgb); },
      toString: function () { return this.getName(); },
      equals: function (o) { return !!o && o.rgb === this.rgb; } };
  }
  var BY_NAME = Object.create(null);
  for (var bn in T.COLORS) BY_NAME[bn] = mkColor(T.COLORS[bn].rgb, bn);
  TC.fromFormatting = function (name) { return BY_NAME[name] || null; };
  TC.fromRgb = function (rgb) { return mkColor(rgb | 0, null); };
  TC.parse = function (s) {
    if (s.charAt(0) === '#') {   // Integer.parseInt(.., 16): optional sign, hex digits only, must fit an int
      if (!/^[+-]?[0-9a-fA-F]+$/.test(s.slice(1))) return null;
      var v = parseInt(s.slice(1), 16);
      if (v > 0x7FFFFFFF || v < -0x80000000) return null;
      return TC.fromRgb(v);
    }
    return BY_NAME[s] || null;
  };

  /** OrderedText: a function(visitor) -> bool; visitor(index, style, codePoint) -> bool (CharacterVisitor). */
  var OT = T.OrderedText = {};
  OT.EMPTY = function () { return true; };
  OT.empty = function () { return OT.EMPTY; };
  OT.of = function (o) { return o; };
  OT.styled = function (cp, style) { return function (v) { return v(0, style, cp); }; };
  function cps(str) { var a = [], i = 0; while (i < str.length) { var c = str.codePointAt(i); a.push(c); i += c > 0xFFFF ? 2 : 1; } return a; }
  OT.map = function (v, f) { return function (i, st, c) { return v(i, st, f(c)); }; };
  OT.styledForwardsVisitedString = function (str, style, f) {
    if (!str.length) return OT.EMPTY;
    return function (v) {
      if (f) v = OT.map(v, f);
      var a = cps(str), idx = 0;
      for (var k = 0; k < a.length; k++) { if (!v(idx, style, a[k])) return false; idx += a[k] > 0xFFFF ? 2 : 1; }
      return true;
    };
  };
  OT.styledBackwardsVisitedString = function (str, style, f) {
    if (!str.length) return OT.EMPTY;
    return function (v) {
      if (f) v = OT.map(v, f);
      var a = cps(str), idx = str.length;
      for (var k = a.length - 1; k >= 0; k--) { idx -= a[k] > 0xFFFF ? 2 : 1; if (!v(idx, style, a[k])) return false; }
      return true;
    };
  };
  OT.concat = function (list) {
    if (!Array.isArray(list)) list = Array.prototype.slice.call(arguments);
    if (list.length === 0) return OT.EMPTY;
    if (list.length === 1) return list[0];
    list = list.slice();
    return function (v) { for (var i = 0; i < list.length; i++) if (!list[i](v)) return false; return true; };
  };

  /** StringVisitable: { visit(visitor) , visitStyled(visitor, style) }; results are `{v}` (present) or null (empty). */
  var SV = T.StringVisitable = {};
  SV.TERMINATE_VISIT = { v: true };
  SV.EMPTY = { visit: function () { return null; }, visitStyled: function () { return null; } };
  SV.plain = function (s) { return { visit: function (v) { return v(s); }, visitStyled: function (v, st) { return v(st, s); } }; };
  SV.styled = function (s, own) {
    return { visit: function (v) { return v(s); }, visitStyled: function (v, st) { return v(T.mergeStyle(st, own), s); } };
  };
  SV.concat = function (list) {
    if (!Array.isArray(list)) list = Array.prototype.slice.call(arguments);
    return {
      visit: function (v) { for (var i = 0; i < list.length; i++) { var r = list[i].visit(v); if (r) return r; } return null; },
      visitStyled: function (v, st) { for (var i = 0; i < list.length; i++) { var r = list[i].visitStyled(v, st); if (r) return r; } return null; }
    };
  };
  SV.getString = function (sv) { var s = ''; sv.visit(function (x) { s += x; return null; }); return s; };

  /** BaseText + MutableText: a literal node with siblings and a style; the setters return the node. */
  T.BaseText = function (text) {
    var n = { text: text || '', siblings: [], style: {} };
    n.asString = function () { return this.text; };
    n.getSiblings = function () { return this.siblings; };
    n.getStyle = function () { return this.style; };
    n.setStyle = function (s) { this.style = s; return this; };
    n.append = function (o) { this.siblings.push(typeof o === 'string' ? T.BaseText(o) : o); return this; };
    n.styled = function (fn) { this.style = fn(this.style); return this; };
    n.fillStyle = function (s) { this.style = T.mergeStyle(this.style, s); return this; };   // Style.withParent(this.style)
    n.formatted = function (names) {
      if (!Array.isArray(names)) names = Array.prototype.slice.call(arguments);
      var st = {}, k; for (k in this.style) st[k] = this.style[k];
      for (var i = 0; i < names.length; i++) {
        var f = names[i];
        if (T.COLORS[f]) st.color = f; else if (f === 'reset') st = {}; else if (T.STYLE_CODES[T.styleCodeOf(f)]) st[f] = true;
      }
      this.style = st; return this;
    };
    n.shallowCopy = function () { var c = T.BaseText(this.text); c.siblings = this.siblings.slice(); c.style = this.style; return c; };
    n.asOrderedText = function () {
      var self = this;
      return function (v) {
        var all = [OT.styledForwardsVisitedString(self.text, self.style)];
        for (var i = 0; i < self.siblings.length; i++) {
          var sib = self.siblings[i], ss = T.mergeStyle(self.style, sib.style);
          all.push(OT.styledForwardsVisitedString(sib.text || '', ss));
        }
        return OT.concat(all)(v);
      };
    };
    return n;
  };
  T.styleCodeOf = function (name) { for (var c in T.STYLE_CODES) if (T.STYLE_CODES[c] === name) return c; return ''; };

  /** ParsableText: any object with parse(source, entity, depth); T.parseText applies it, else returns the text. */
  T.parseText = function (text, source, entity, depth) { return text && typeof text.parse === 'function' ? text.parse(source, entity, depth) : text; };

  /** TranslationException: the three vanilla messages. */
  T.TranslationException = function (text, what) {
    var key = text && text.translate !== undefined ? text.translate : String(text), msg;
    if (typeof what === 'number') msg = 'Invalid index ' + what + ' requested for ' + key;
    else if (what instanceof Error) msg = 'Error while parsing: ' + key;
    else msg = 'Error parsing: ' + key + ': ' + what;
    var e = new Error(msg); e.name = 'TranslationException'; if (what instanceof Error) e.cause = what; return e;
  };
})(MCL);
