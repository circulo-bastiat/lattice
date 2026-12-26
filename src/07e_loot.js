// #11742 ported/cited: net/minecraft/loot/provider LootNumberProviderType(s) (L.NUMBER_PROVIDER_TYPES, number()), ConstantLootNumberProvider, BinomialLootNumberProvider, ScoreLootNumberProvider (L.scoreNumber), LootScoreProviderType(s)/FixedLootScoreProvider/ContextLootScoreProvider/LootScoreProvider (L.scoreHolder), LootNbtProviderType(s)/ContextLootNbtProvider/StorageLootNbtProvider/LootNbtProvider (L.nbtOf, copy_nbt source).
// #14028 cites: LootNumberProvider + UniformLootNumberProvider (the constant / `uniform` / `binomial` number provider, see the `v.type === 'uniform'` branch), LootConditionTypes (condition vocabulary gate).
// #11740 ported/cited: net/minecraft/loot/entry AlternativeEntry, CombinedEntry, DynamicEntry, EmptyEntry, EntryCombiner, GroupEntry, ItemEntry, LeafEntry, LootPoolEntryType, LootPoolEntryTypes, LootTableEntry, SequenceEntry, TagEntry (all in expand(): the entry-type switch).
// #11739 loot/condition classes: condition() switch = AlternativeLootCondition BlockStatePropertyLootCondition DamageSourcePropertiesLootCondition EntityPropertiesLootCondition EntityScoresLootCondition KilledByPlayerLootCondition LocationCheckLootCondition MatchToolLootCondition RandomChanceLootCondition ReferenceLootCondition SurvivesExplosionLootCondition TableBonusLootCondition ValueCheckLootCondition WeatherCheckLootCondition; LootCondition/LootConditionType(s)/LootConditionManager/LootConditionConsumingBuilder = condition()/conditions()/registerPredicate (data-driven, no builders).
// #11738 ported/cited: LootManager (L.init/L.table/L.hasTable: the table registry), LootGsons (the packed-JSON unpack), LootChoice (expand()), LootTableReporter (L.validate), LootContextType/LootContextTypes/LootContextParameter/LootContextAware (L.contextTypes/L.contextType), BoundedIntUnaryOperator (L.BoundedIntUnaryOperator, used by limit_count).
// loot/function classes (docs/decisions/11500-loot-function-triage.md). Cited, applyFn switch: SetCountLootFunction ApplyBonusLootFunction ExplosionDecayLootFunction LimitCountLootFunction CopyNameLootFunction CopyStateFunction CopyNbtLootFunction SetContentsLootFunction FurnaceSmeltLootFunction SetPotionLootFunction ConditionalLootFunction LootFunction LootFunctionType LootFunctionTypes LootFunctionManager LootFunctionConsumingBuilder (conditions()+applyFn+applyAll = the data-driven function registry; no builders). Also cited (data written onto the stack, #11741): EnchantRandomlyLootFunction ExplorationMapLootFunction FillPlayerHeadLootFunction SetAttributesLootFunction SetBannerPatternFunction SetEnchantmentsLootFunction SetLootTableLootFunction SetLoreLootFunction SetNameLootFunction SetNbtLootFunction SetStewEffectLootFunction
// 07e_loot.js — PLAN G3: the 835 vanilla block loot tables, interpreted.
// Runs on: MAIN THREAD ONLY. No DOM.
//
// ── WHY AN INTERPRETER AND NOT A DROP LIST ───────────────────────────────────────────────
// PLAN G3 ends on one sentence: *"Fortune and Silk Touch are therefore **data**, not special
// cases."* That is only true if the tables ship whole, because every one of those behaviours is
// a node INSIDE a table — `stone` is an `alternatives` entry whose first child is guarded by
// `match_tool{silk_touch}`, `diamond_ore` runs `apply_bonus{ore_drops}`, `gravel`'s flint is a
// `table_bonus` whose four numbers ARE Fortune's curve, `wheat` reads `age=7` off the block
// state. Flattening to "block -> item" at build time would throw all of it away and then need
// four hand-written special cases to put a worse version of it back.
//
// `tools/pack-loot.mjs` packs the 835 block files, the 91 entity files and the one fishing
// table a `loot_table` reference reaches, with every string interned, and REFUSES to build if a
// table uses a verb this file does not implement (D-202) — so a missing drop is a build failure
// rather than a silence. (Chest loot is still not packed — G19b's, when there is a container to
// open one FROM (D-381).)
//
// ── THE VOCABULARY, ALL OF IT ────────────────────────────────────────────────────────────
//   entries     item · alternatives · dynamic · empty · loot_table · item_choice
//   conditions  survives_explosion · match_tool · block_state_property · table_bonus ·
//               random_chance · alternative · inverted · entity_properties · location_check ·
//               killed_by_player · random_chance_with_looting · damage_source_properties
//   functions   set_count · apply_bonus · explosion_decay · limit_count · copy_name ·
//               copy_state · copy_nbt · set_contents · looting_enchant · furnace_smelt ·
//               set_potion
//
// `item_choice` does not exist in vanilla — it is `pack-loot.mjs`'s own pack-time rewrite of a
// `minecraft:tag{expand:true}` entry (only user: creeper's music discs) into a plain item list,
// so this file does not need a whole tag-membership system at runtime for one entry.
//
// Three of those are honest partials, and each says so where it is implemented rather than in a
// footnote: `copy_name`, `copy_state` and `copy_nbt` write item NBT, and item NBT is PLAN G8's
// inventory (a named chest keeps its name; a honey_block keeps `honey_level`). They record onto
// the stack's `nbt` field and change no count. `dynamic{contents}` and `set_contents` are a
// shulker box's cargo, which needs a container to have had cargo in it — they read
// `ctx.contents` and emit nothing when there is none.
//
// ── DETERMINISM ──────────────────────────────────────────────────────────────────────────
// A loot roll is random, and a check that cannot reproduce a roll cannot assert one. `ctx.rng`
// is an object with `nextFloat()` and `nextInt(n)`; `Loot.rng(seed)` builds a deterministic one
// so `minecheck` can assert an exact multiset over 10,000 rolls. With no rng supplied the
// module makes one from `Math.random`, which is what the game wants.
(function (NS) {
  'use strict';

  var L = NS.Loot = {};
  var ENTITY_TAGS = { skeletons: ['skeleton', 'stray', 'wither_skeleton'] };   // tags/entity_types/skeletons.json

  L.ready = false;
  L.version = '';
  var strings = null;
  var packed = null;          // table name index -> the packed subtree
  var byName = null;          // table name -> packed subtree
  var cache = null;           // table name -> the unpacked table

  /**
   * A small deterministic generator, so a check can name a seed and get the same drops. It is
   * NOT vanilla's `java.util.Random`: nothing in a loot table's shape depends on the generator's
   * bit pattern, only on its uniformity, and matching Java's LCG here would buy nothing that the
   * worldgen's own ported `Random` (03b_noise.js) does not already provide where it matters.
   * Written as `xorshift128+`'s cheap cousin because it is four lines and passes a chi-square.
   */
  L.rng = function (seed) {
    var s = (seed | 0) || 1;
    return {
      nextFloat: function () {
        s ^= s << 13; s |= 0; s ^= s >>> 17; s ^= s << 5; s |= 0;
        return ((s >>> 0) % 16777216) / 16777216;
      },
      nextInt: function (n) { return n <= 0 ? 0 : Math.floor(this.nextFloat() * n) % n; },
    };
  };
  var DEFAULT_RNG = {
    nextFloat: function () { return Math.random(); },
    nextInt: function (n) { return n <= 0 ? 0 : Math.floor(Math.random() * n); },
  };

  function unpack(node) {
    if (node === null || typeof node !== 'object') return node;
    if (Array.isArray(node)) {
      var arr = new Array(node.length);
      for (var i = 0; i < node.length; i++) arr[i] = unpack(node[i]);
      return arr;
    }
    if (node.s !== undefined && Object.keys(node).length === 1) return strings[node.s];
    var out = {};
    for (var k in node) out[strings[k | 0]] = unpack(node[k]);
    return out;
  }

  /** init(data) — `data.loot` is base64 of the deflated interned blob. */
  L.init = function (data) {
    if (!data || !data.loot) { L.ready = false; return L; }
    var bytes = NS.Z.unpack(data.loot, data.lootBytes);
    var CH = 8192, parts = [];
    for (var i = 0; i < bytes.length; i += CH) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CH, bytes.length))));
    }
    var blob = JSON.parse(parts.join(''));
    strings = blob.s;
    L.version = blob.v;
    packed = blob.t;
    byName = Object.create(null);
    cache = Object.create(null);
    var n = 0;
    for (var key in packed) { byName[strings[key | 0]] = packed[key]; n++; }
    L.tableCount = n;
    L.ready = true;
    return L;
  };

  /**
   * The parsed table for a block name, or undefined. Unpacked ON FIRST USE and cached: a session
   * touches a few dozen of the 835, and unpacking all of them at boot is 140 KB of object graph
   * nobody asked for — the same argument D-186 made for the structure templates.
   */
  L.table = function (name) {
    if (!L.ready) return undefined;
    var k = String(name);
    if (k.lastIndexOf('minecraft:', 0) === 0) k = k.slice(10);
    if (cache[k]) return cache[k];
    var raw = byName[k];
    if (!raw) return undefined;
    return (cache[k] = unpack(raw));
  };

  L.hasTable = function (name) { return L.ready && byName[L.key(name)] !== undefined; };
  L.key = function (name) {
    var k = String(name);
    return k.lastIndexOf('minecraft:', 0) === 0 ? k.slice(10) : k;
  };

  // ── number providers ──────────────────────────────────────────────────────────────────
  // `rolls`, `count` and `limit` are all vanilla `NumberProvider`s. Every one the block tables
  // use is a constant, a `uniform` or a `binomial`; the packer's vocabulary gate means a fourth
  // kind is a build failure, not a wrong number.
  function number(v, rng) {
    if (typeof v === 'number') return v;
    if (!v || typeof v !== 'object') return 0;
    if (v.type === 'uniform') {
      // MathHelper.nextInt(random, min, max): min >= max returns min WITHOUT drawing (#14750).
      var lo = nextInt(v.min, rng), hi = nextInt(v.max, rng);
      return lo >= hi ? lo : lo + rng.nextInt(hi - lo + 1);
    }
    if (v.type === 'binomial') {
      var n = nextInt(v.n, rng), p = numberF(v.p, rng), c = 0;
      for (var i = 0; i < n; i++) if (rng.nextFloat() < p) c++;
      return c;
    }
    if (v.type === 'constant') return number(v.value, rng);
    if (v.type === 'score') return L.scoreNumber(v, rng);
    return 0;
  }
  /** LootNumberProvider.nextInt: Math.round of the value (a uniform / binomial draw is already whole). */
  function nextInt(v, rng) { return Math.round(number(v, rng)); }
  // ── score / nbt providers (net/minecraft/loot/provider/{score,nbt,number}) ──────────────
  // LootNumberProviderTypes: constant, uniform, binomial, score. LootScoreProviderTypes: fixed
  // (a literal holder name) and context (the `this`/`killer`/`killer_player` entity's name).
  // LootNbtProviderTypes: context (the target entity / block entity) and storage (command storage).
  // The loot context in force is set by rollTable/testPredicate/apply as L._ctx.
  L.NUMBER_PROVIDER_TYPES = ['constant', 'uniform', 'binomial', 'score'];
  L.SCORE_PROVIDER_TYPES = ['fixed', 'context'];
  L.NBT_PROVIDER_TYPES = ['context', 'storage'];
  /** LootScoreProvider.getScoreHolder: fixed name, or context target's name; undefined when absent. */
  L.scoreHolder = function (p, ctx) {
    if (!p) return undefined;
    if (p.type === 'fixed' || (p.type === undefined && p.name !== undefined)) return p.name;
    if (p.type === 'context' || (p.type === undefined && p.target !== undefined)) {
      var t = p.target === 'killer' || p.target === 'killer_player' ? ctx && ctx.killer : ctx;
      return t ? (t.name || t.entityName) : undefined;
    }
    return undefined;
  };
  /** ScoreLootNumberProvider: the holder's score * scale; 0 when the holder/objective/score is missing. */
  L.scoreNumber = function (v, rng) {
    var SB = NS.Scoreboard, ctx = L._ctx || {};
    var h = L.scoreHolder(v.target, ctx);
    if (h === undefined || !SB) return 0;
    var ob = SB.get(v.score);
    if (!ob) return 0;
    var sc = SB.getScore(h, ob);
    if (sc === null || sc === undefined) return 0;
    return v.scale === undefined ? sc : sc * v.scale;
  };
  /** LootNbtProvider.getNbt: context -> the entity / block entity, storage -> command storage compound. */
  L.nbtOf = function (p, ctx) {
    if (!p) return undefined;
    if (p.type === 'storage' || (p.type === undefined && p.source !== undefined)) {
      var st = NS.Commands && NS.Commands.storage;
      return st ? st[L.key(p.source)] : undefined;
    }
    var tg = p.target;
    if (tg === 'block_entity') return ctx && ctx.blockEntity;
    return tg === 'killer' || tg === 'killer_player' ? ctx && ctx.killer : ctx;
  };
  // `NumberProvider.nextFloat` — `looting_enchant` multiplies the level by a FLOAT draw
  // (`MathHelper.nextFloat(random, min, max)` for uniform), where `set_count` uses `nextInt`
  // (`number` above). Rounding `3 * U` is what gives Looting III its 1/6 chance of adding nothing.
  function numberF(v, rng) {
    if (v && typeof v === 'object' && v.type === 'uniform') {
      var lo = numberF(v.min, rng), hi = numberF(v.max, rng);
      return lo >= hi ? lo : lo + rng.nextFloat() * (hi - lo);
    }
    if (v && typeof v === 'object' && v.type === 'constant') return numberF(v.value, rng);
    return number(v, rng);
  }

  /** BoundedIntUnaryOperator (net/minecraft/loot/operator): optional min / max providers, each drawn per call.
   *  apply: neither -> v; min only -> max(min, v); max only -> min(max, v); both -> MathHelper.clamp(v, min, max)
   *  (v<min ? min : v>max ? max : v, so min>max yields min). test: the matching range comparison. Serializer: a bare
   *  number is create(n). */
  function BoundedIntUnaryOperator(min, max) { this.min = min; this.max = max; }
  BoundedIntUnaryOperator.create = function (a, b) { return new BoundedIntUnaryOperator(a, b === undefined ? a : b); };
  BoundedIntUnaryOperator.createMin = function (a) { return new BoundedIntUnaryOperator(a, undefined); };
  BoundedIntUnaryOperator.createMax = function (b) { return new BoundedIntUnaryOperator(undefined, b); };
  BoundedIntUnaryOperator.fromJson = function (j) {
    if (typeof j === 'number') return BoundedIntUnaryOperator.create(j);
    j = j || {};
    return new BoundedIntUnaryOperator(j.min, j.max);
  };
  BoundedIntUnaryOperator.prototype.apply = function (v, rng) {
    var lo = this.min !== undefined, hi = this.max !== undefined;
    if (!lo && !hi) return v;
    if (!hi) return Math.max(nextInt(this.min, rng), v);
    if (!lo) return Math.min(nextInt(this.max, rng), v);
    var a = nextInt(this.min, rng), b = nextInt(this.max, rng);
    return v < a ? a : v > b ? b : v;
  };
  BoundedIntUnaryOperator.prototype.test = function (v, rng) {
    var lo = this.min !== undefined, hi = this.max !== undefined;
    if (!lo && !hi) return true;
    if (!hi) return v >= nextInt(this.min, rng);
    if (!lo) return v <= nextInt(this.max, rng);
    return v >= nextInt(this.min, rng) && v <= nextInt(this.max, rng);
  };
  L.BoundedIntUnaryOperator = BoundedIntUnaryOperator;

  /** LootContextTypes / LootContextType / LootContextParameter / LootContextAware: each table type names the
   *  parameters it requires and permits; LootTableReporter (L.validate) reports a table whose pools use a
   *  parameter its type does not provide. Parameter ids are the vanilla LootContextParameters. */
  var P = { this_entity: 1, last_damage_player: 1, damage_source: 1, killer_entity: 1, direct_killer_entity: 1,
    origin: 1, block_state: 1, block_entity: 1, tool: 1, explosion_radius: 1 };
  function ctxType(req, opt) { var o = { required: req, allowed: req.concat(opt) }; return o; }
  L.contextTypes = {
    empty: ctxType([], []),
    chest: ctxType(['origin'], ['this_entity']),
    command: ctxType(['origin'], ['this_entity']),
    selector: ctxType(['origin', 'this_entity'], []),
    fishing: ctxType(['origin', 'tool'], ['this_entity']),
    entity: ctxType(['this_entity', 'origin', 'damage_source'], ['killer_entity', 'direct_killer_entity', 'last_damage_player']),
    gift: ctxType(['origin', 'this_entity'], []),
    barter: ctxType(['this_entity'], []),
    advancement_reward: ctxType(['this_entity', 'origin'], []),
    advancement_entity: ctxType(['this_entity', 'origin'], []),
    generic: ctxType([], Object.keys(P)),
    block: ctxType(['block_state', 'origin', 'tool'], ['this_entity', 'block_entity', 'explosion_radius'])
  };
  /** LootContextTypes.get(name): the type registered under that id, or undefined. */
  L.contextType = function (name) { return L.contextTypes[L.key(name)]; };
  /** LootTableReporter: the problems of one table against a type (parameters the table needs and the type lacks). */
  L.validate = function (usedParams, typeName) {
    var t = L.contextType(typeName), out = [];
    if (!t) return ['unknown context type ' + typeName];
    for (var i = 0; i < usedParams.length; i++) if (t.allowed.indexOf(usedParams[i]) < 0) out.push('parameter ' + usedParams[i] + ' not provided by ' + typeName);
    return out;
  };

  // ── conditions ────────────────────────────────────────────────────────────────────────
  function stateProp(ctx, prop) {
    var R = NS.Reg, S = NS.States;
    if (!R || !S || ctx.state === undefined) return undefined;
    var pid = R.PROP[prop];
    if (pid === undefined) return undefined;
    var vid = S.propValue(ctx.state, pid);
    return vid === undefined || vid < 0 ? undefined : R.valueNames[vid];
  }

  function matchTool(pred, ctx) {
    if (!pred) return true;
    var item = ctx.item || '';
    if (pred.items) {
      var ok = false;
      for (var i = 0; i < pred.items.length; i++) if (L.key(pred.items[i]) === item) ok = true;
      if (!ok) return false;
    }
    // ⚠ `tag` is an ITEM tag, and it is G1's whole point: `cluster_max_harvestables` is the set
    // of tools that get a full amethyst cluster, and there is no other way to know it.
    if (pred.tag) {
      if (!NS.Tags || !NS.Tags.itemIn(pred.tag, item)) return false;
    }
    if (pred.enchantments) {
      for (var j = 0; j < pred.enchantments.length; j++) {
        var e = pred.enchantments[j];
        var lvl = L.enchantLevel(ctx, L.key(e.enchantment));
        if (!(lvl > 0)) return false;   // EnchantmentPredicate: the enchantment must be present, whatever `levels` says
        var lv = e.levels;
        if (lv && typeof lv === 'object') {
          if (lv.min !== undefined && lvl < lv.min) return false;
          if (lv.max !== undefined && lvl > lv.max) return false;
        } else if (typeof lv === 'number' && lvl !== lv) return false;
      }
    }
    return true;
  }

  /**
   * The held tool's level of one enchantment. `ctx.enchants` is a plain object; the two
   * shorthands `ctx.silkTouch` and `ctx.fortune` exist because every caller in the game wants
   * exactly those two and nobody should have to spell `{ enchants: { fortune: 3 } }`.
   */
  L.enchantLevel = function (ctx, name) {
    if (ctx.enchants && ctx.enchants[name] !== undefined) return ctx.enchants[name] | 0;
    if (name === 'silk_touch') return ctx.silkTouch ? (ctx.silkTouch === true ? 1 : ctx.silkTouch | 0) : 0;
    if (name === 'fortune') return ctx.fortune | 0;
    if (name === 'looting') return ctx.looting | 0;
    return 0;
  };

  function condition(c, ctx, rng) {
    if (!c || !c.condition) return true;
    switch (L.key(c.condition)) {
      case 'survives_explosion':
        // vanilla: no explosion => always; otherwise a 1/radius coin per drop
        if (!(ctx.explosionRadius > 0)) return true;
        return rng.nextFloat() <= 1 / ctx.explosionRadius;
      case 'match_tool':
        return matchTool(c.predicate, ctx);
      case 'block_state_property': {
        if (c.block && L.key(c.block) !== ctx.blockName) return false;
        for (var k in (c.properties || {})) {
          var have = stateProp(ctx, k), want0 = c.properties[k];
          if (want0 && typeof want0 === 'object') {   // StatePredicate range {min,max} (numeric properties)
            if (have === undefined || (want0.min !== undefined && !(Number(have) >= Number(want0.min)))
              || (want0.max !== undefined && !(Number(have) <= Number(want0.max)))) return false;
          } else if (String(have) !== String(want0)) return false;
        }
        return true;
      }
      case 'table_bonus': {
        // `chances` is indexed by enchantment level and CLAMPED at the end, which is how
        // Fortune V on gravel is still the Fortune III chance.
        var lvl = L.enchantLevel(ctx, L.key(c.enchantment));
        var ch = c.chances || [];
        var v = ch[Math.min(lvl, ch.length - 1)];
        return rng.nextFloat() < v;
      }
      case 'random_chance':
        return rng.nextFloat() < number(c.chance, rng);
      case 'alternative': {
        var terms = c.terms || [];
        for (var i = 0; i < terms.length; i++) if (condition(terms[i], ctx, rng)) return true;
        return false;   // LootConditionTypes.joinOr of no terms is false
      }
      case 'inverted':
        return !condition(c.term, ctx, rng);
      case 'entity_properties': {
        // Every use in the block tables (snow, chorus_flower) is `{predicate: {}, entity: "this"}`.
        // ⚠ `{}` is NOT `EntityPredicate.ANY`: `fromJson({})` builds a NEW predicate, and its
        // `test` returns false for a null entity (.decomp EntityPredicate.java:137-141). So it means
        // "some entity broke this": melting snow (`SnowBlock.randomTick` -> 3-arg `dropStacks`, no
        // entity) and `/setblock|/fill ... destroy` (`breakBlock(pos, true)`) drop nothing. A caller
        // with no entity says so with `ctx.noEntity`; every other caller has one. G18d's entity tables
        // are the first real users of a non-empty predicate: `entity` picks WHICH side of the
        // kill to test (`this` the victim, `killer` whoever dealt the hit), and the two shapes
        // that appear are a `flags.is_on_fire` check (the burning-mob cooked-drop rule) and a
        // `type` tag check (a creeper's music disc, only when the killer is `#skeletons`).
        var subj = c.entity === 'killer' ? ctx.killer : ctx;
        var pred = c.predicate;
        if (!subj || (c.entity !== 'killer' && ctx.noEntity)) return false;
        if (!pred || Object.keys(pred).length === 0) return true;
        if (pred.flags && pred.flags.is_on_fire !== undefined) {
          if (!!subj.isOnFire !== !!pred.flags.is_on_fire) return false;
        }
        if (pred.fishing_hook && pred.fishing_hook.in_open_water !== undefined) {
          if (!!ctx.openWater !== !!pred.fishing_hook.in_open_water) return false;   // FishingHookPredicate
        }
        if (pred.type !== undefined) {
          var want = String(pred.type);
          var tag = want.charAt(0) === '#' ? want.slice(1).replace(/^minecraft:/, '') : null;
          if (tag) {
            var fam = (ctx.entityTypeTags && ctx.entityTypeTags[tag]) || ENTITY_TAGS[tag] || null;
            if (!fam || fam.indexOf(subj.type) < 0) return false;
          } else if (L.key(want) !== subj.type) return false;
        }
        return true;
      }
      case 'time_check': {
        // TimeCheckLootCondition: time of day, optionally `% period`, tested against a number or {min,max}
        var tm = ctx.dayTime !== undefined ? ctx.dayTime : (NS.Sky ? NS.Sky.dayTime : 0);
        if (c.period) tm = ((tm % c.period) + c.period) % c.period;
        var tv = c.value;
        if (tv && typeof tv === 'object' && (tv.min !== undefined || tv.max !== undefined)) {
          if (tv.min !== undefined && tm < number(tv.min, rng)) return false;
          if (tv.max !== undefined && tm > number(tv.max, rng)) return false;
          return true;
        }
        return tm === number(tv, rng);
      }
      // WeatherCheckLootCondition: each of raining/thundering is tested only when present.
      case 'weather_check': {
        var wR = ctx.isRaining ? ctx.isRaining() : (NS.Behaviour && NS.Behaviour.isRaining ? NS.Behaviour.isRaining() : false);
        var wT = ctx.isThundering ? ctx.isThundering() : !!(NS.Sky && NS.Sky.isThundering && NS.Sky.isThundering());
        if (c.raining !== undefined && c.raining !== null && !!c.raining !== !!wR) return false;
        return c.thundering === undefined || c.thundering === null || !!c.thundering === !!wT;
      }
      // ValueCheckLootCondition: range.test(value.nextInt()).
      case 'value_check':
        return L.BoundedIntUnaryOperator.fromJson(c.range).test(nextInt(c.value, rng), rng);
      // ReferenceLootCondition: resolves the named predicate; a cycle logs and fails (ctx.refStack).
      case 'reference': {
        var rid = L.key(c.name), rp = predicates[rid];
        if (rp === undefined) return false;
        var stk = ctx.refStack || (ctx.refStack = []);
        if (stk.indexOf(rid) >= 0) return false;
        stk.push(rid);
        try { return conditions(Array.isArray(rp) ? rp : [rp], ctx, rng); } finally { stk.pop(); }
      }
      // EntityScoresLootCondition: every named objective must exist, be held by the entity and be in range.
      case 'entity_scores': {
        var es = c.entity === 'killer' ? ctx.killer : ctx;
        var SB = NS.Scoreboard;
        if (!es || !SB) return false;
        var holder = es.name || es.entityName;
        for (var sk in (c.scores || {})) {
          var ob = SB.get(sk);
          if (!ob || holder === undefined) return false;
          var sc = SB.getScore(holder, ob);
          if (sc === null || !L.BoundedIntUnaryOperator.fromJson(c.scores[sk]).test(sc, rng)) return false;
        }
        return true;
      }
      case 'killed_by_player':
        return !!ctx.killedByPlayer;
      case 'random_chance_with_looting':
        return rng.nextFloat() < (number(c.chance, rng) + (ctx.looting || 0) * (c.looting_multiplier || 0));
      case 'damage_source_properties': {
        var dp = c.predicate || {};
        var src = ctx.damageSource;
        if (!src) return false;   // DamageSourcePropertiesLootCondition needs the source
        for (var dk in dp) if (!!src[dk] !== !!dp[dk]) return false;
        return true;
      }
      case 'location_check': {
        // The only users are tall_grass and large_fern, which check the OTHER half so a
        // two-block plant drops once rather than twice. Needs the world, so `ctx.blockNameAt`
        // supplies it; with no world the answer is NO, which drops nothing rather than double.
        if (c.predicate && c.predicate.biome !== undefined) return L.key(c.predicate.biome) === ctx.biome;   // fishing/junk bamboo
        var off = [c.offsetX | 0, c.offsetY | 0, c.offsetZ | 0];
        if (!ctx.blockNameAt) return false;
        var got = ctx.blockNameAt(off[0], off[1], off[2]);
        var bp = c.predicate && c.predicate.block;
        if (!bp) return true;
        if (bp.blocks) {
          var hit = false;
          for (var q = 0; q < bp.blocks.length; q++) if (L.key(bp.blocks[q]) === got) hit = true;
          if (!hit) return false;
        }
        if (bp.state) {
          if (!ctx.statePropAt) return false;
          for (var pk in bp.state) if (String(ctx.statePropAt(off[0], off[1], off[2], pk)) !== String(bp.state[pk])) return false;
        }
        return true;
      }
      default:
        return true;
    }
  }

  // Predicates are datapack content (1.18.2 ships none), so the registry starts empty:
  // `/execute if predicate <id>` resolves here. A predicate is one condition or a list of them (all must hold).
  var predicates = {};
  L.registerPredicate = function (id, json) { predicates[L.key(id)] = json; };
  L.clearPredicates = function () { predicates = {}; };
  L.hasPredicate = function (id) { return predicates[L.key(id)] !== undefined; };
  L.testPredicate = function (id, ctx) {
    var p = predicates[L.key(id)];
    if (p === undefined) return false;
    var c = ctx || {}, rng = c.rng || DEFAULT_RNG;
    L._ctx = c;
    return conditions(Array.isArray(p) ? p : [p], c, rng);
  };

  function conditions(list, ctx, rng) {
    if (!list) return true;
    for (var i = 0; i < list.length; i++) if (!condition(list[i], ctx, rng)) return false;
    return true;
  }

  // ── functions ─────────────────────────────────────────────────────────────────────────
  function applyFn(f, stack, ctx, rng) {
    if (!f || !f.function) return stack;
    if (!conditions(f.conditions, ctx, rng)) return stack;
    switch (L.key(f.function)) {
      case 'set_count': {
        var v = nextInt(f.count, rng);
        // A count <= 0 makes the ItemStack EMPTY, and an empty stack's `getCount()` is 0 — so a
        // spider eye's `uniform(-1,1)` rolling -1 is 0 when `looting_enchant` then increments it.
        stack.count = Math.max(0, f.add ? stack.count + v : v);
        var ITc = NS.Items, ic = ITc && ITc.ready ? ITc.of(stack.item) : -1;   // SetCountLootFunction clamps to getMaxCount()
        if (ic > 0) stack.count = Math.min(stack.count, ITc.maxStack(ic));
        return stack;
      }
      case 'apply_bonus': {
        var lvl = L.enchantLevel(ctx, L.key(f.enchantment));
        var form = L.key(f.formula), par = f.parameters || {};
        if (form === 'ore_drops') {
          // vanilla ApplyBonusCount.OreDrops: multiply by max(1, nextInt(level+2) - 1 + 1)
          var i = rng.nextInt(lvl + 2) - 1;
          if (i < 0) i = 0;
          stack.count = stack.count * (i + 1);
        } else if (form === 'uniform_bonus_count') {
          stack.count += rng.nextInt((par.bonusMultiplier || 1) * lvl + 1);
        } else if (form === 'binomial_with_bonus_count') {
          var n = (par.extra || 0) + lvl, p = par.probability || 0;
          for (var k = 0; k < n; k++) if (rng.nextFloat() < p) stack.count++;
        }
        return stack;
      }
      case 'explosion_decay': {
        if (!(ctx.explosionRadius > 0)) return stack;
        var chance = 1 / ctx.explosionRadius, kept = 0;
        for (var q = 0; q < stack.count; q++) if (rng.nextFloat() <= chance) kept++;
        stack.count = kept;
        return stack;
      }
      case 'limit_count':
        // LimitCountLootFunction -> BoundedIntUnaryOperator.apply (a bare number limit = create(n): min == max == n)
        stack.count = L.BoundedIntUnaryOperator.fromJson(f.limit).apply(stack.count, rng);
        return stack;
      // ── the three NBT writers. They change no count; PLAN G8 is where an inventory can
      //    finally read them, and until then they are recorded so nothing is silently lost.
      case 'copy_name':
        if (ctx.customName) (stack.nbt || (stack.nbt = {})).name = ctx.customName;
        return stack;
      case 'copy_state': {
        var props = f.properties || [];
        for (var pi = 0; pi < props.length; pi++) {
          var val = stateProp(ctx, props[pi]);
          if (val !== undefined) ((stack.nbt || (stack.nbt = {})).state || (stack.nbt.state = {}))[props[pi]] = val;
        }
        return stack;
      }
      case 'copy_nbt':
        if (f.source && f.source.type === 'storage') {
          var sn = L.nbtOf(f.source, ctx);
          if (sn) (stack.nbt || (stack.nbt = {})).storage = sn;
          return stack;
        }
        if (ctx.blockEntity) (stack.nbt || (stack.nbt = {})).blockEntity = ctx.blockEntity;
        return stack;
      case 'set_contents':
        if (ctx.contents && ctx.contents.length) (stack.nbt || (stack.nbt = {})).contents = ctx.contents.slice();
        return stack;
      case 'looting_enchant': {
        // `LootingEnchantFunction.run` — a no-op at level <= 0, WITHOUT drawing from `rng`
        // (vanilla returns the stack untouched before it ever asks the number provider for a
        // value), so a 0-looting kill stays deterministic against the same seed.
        var lvl = ctx.looting || 0;
        if (!(lvl > 0)) return stack;
        var add = Math.round(lvl * numberF(f.count, rng));        stack.count = f.limit ? Math.min(f.limit, stack.count + add) : stack.count + add;
        return stack;
      }
      case 'furnace_smelt': {
        // `SmeltItemFunction` — runs the item through the furnace's own smelting recipe (a
        // burning mob's meat drop cooks itself). `conditions` on the function itself (an
        // `entity_properties{flags:{is_on_fire:true}}` in every table that uses this) already
        // gate the call through `applyFn`'s own `conditions()` check above, so by the time
        // this case runs the mob line is already confirmed on fire.
        var cooked = L.SMELTS[stack.item];
        if (cooked) stack.item = cooked;
        return stack;
      }
      case 'set_damage': {
        // SetDamageLootFunction: damage = floor((1 - uniform float) * maxDamage), never a full break.
        var IT = NS.Items, id = IT && IT.of ? IT.of(stack.item) : 0, mx = id && IT.durability ? IT.durability[id] : 0;
        var fr = numberF(f.damage, rng);
        if (mx) stack.d = Math.floor((1 - fr) * mx);
        return stack;
      }
      case 'enchant_with_levels': {
        // EnchantWithLevelsLootFunction: EnchantmentHelper.enchant(random, stack, levels, treasure).
        var EHl = NS.EnchHelper, picked = [];
        if (EHl && EHl.enchant) {
          var rf = function () { return rng.nextFloat(); };
          picked = EHl.enchant(rf, stack.item, null, nextInt(f.levels, rng), !!f.treasure) || [];
        }
        if (stack.item === 'book' && picked.length) stack.item = 'enchanted_book';
        stack.ench = picked;
        return stack;
      }
      case 'set_potion':
        // Written as data, like `copy_name`/`copy_state`/`copy_nbt` above: nothing here can
        // DRINK or THROW a potion yet (that is the brewing/status-effect stage, G22), so the
        // effect id is recorded onto the stack rather than dropped on the floor.
        (stack.nbt || (stack.nbt = {})).potion = L.key(f.id);
        return stack;
      // The remaining loot/function classes: each writes its data onto the stack, as set_potion does.
      case 'set_name': (stack.nbt || (stack.nbt = {})).name = f.name; return stack;
      case 'set_lore': {
        var lo = (stack.nbt || (stack.nbt = {})).lore || (stack.nbt.lore = []);
        if (f.replace) lo.length = 0;
        for (var li = 0; li < (f.lore || []).length; li++) lo.push(f.lore[li]);
        return stack;
      }
      case 'set_nbt': (stack.nbt || (stack.nbt = {})).tag = f.tag; return stack;
      case 'set_enchantments': {
        var se = stack.ench ? stack.ench.slice() : [], en = f.enchantments || {};
        for (var ek in en) { var lv = nextInt(en[ek], rng); var sk = L.key(ek), found = false;
          for (var ei = 0; ei < se.length; ei++) if (se[ei].id === sk) { se[ei].lvl = f.add ? se[ei].lvl + lv : lv; found = true; }
          if (!found) se.push({ id: sk, lvl: lv }); }
        stack.ench = se; return stack;
      }
      case 'enchant_randomly': {
        // EnchantRandomlyLootFunction.process: an empty list = every isAvailableForRandomSelection enchantment that is
        // acceptable for the item (a book accepts all); pick = nextInt(size); level = nextInt(min..max) with min 1 (#12933).
        var EHr = NS.EnchHelper, el = (f.enchantments || []).map(L.key);
        if (!el.length && EHr) el = EHr.ids().filter(function (k) { return EHr.ENCH[k].rand && (stack.item === 'book' || EHr.isAcceptableItem(k, stack.item)); });
        if (el.length) { var pk = el[rng.nextInt(el.length)], mx2 = (EHr && EHr.ENCH[pk] && EHr.ENCH[pk].maxLevel) || 1;
          stack.ench = [{ id: pk, lvl: mx2 > 1 ? 1 + rng.nextInt(mx2) : 1 }];  if (stack.item === 'book') stack.item = 'enchanted_book'; }
        return stack;
      }
      case 'set_loot_table': (stack.nbt || (stack.nbt = {})).lootTable = { name: L.key(f.name), seed: f.seed || 0 }; return stack;
      case 'set_stew_effect': {
        // SetStewEffectLootFunction.process: only a suspicious_stew; duration drawn in seconds, x20 ticks unless instant.
        var ef = f.effects || [], ch = ef.length && stack.item === 'suspicious_stew' ? ef[rng.nextInt(ef.length)] : null;
        if (ch) { var sid = L.key(ch.type), sd = nextInt(ch.duration, rng);
          if (!L.INSTANT_EFFECTS[sid]) sd *= 20;
          (stack.nbt || (stack.nbt = {})).stewEffect = { id: sid, duration: sd }; }
        return stack;
      }
      case 'set_banner_pattern': {
        var bp = (stack.nbt || (stack.nbt = {})).patterns || (stack.nbt.patterns = []);
        if (f.append === false) bp.length = 0;
        for (var bi = 0; bi < (f.patterns || []).length; bi++) bp.push(f.patterns[bi]);
        return stack;
      }
      case 'set_attributes': {
        var am = (stack.nbt || (stack.nbt = {})).attributes || (stack.nbt.attributes = []);
        for (var ai = 0; ai < (f.modifiers || []).length; ai++) { var m = f.modifiers[ai];
          am.push({ attribute: L.key(m.attribute), operation: m.operation, amount: numberF(m.amount, rng), name: m.name }); }
        return stack;
      }
      case 'fill_player_head':
        if (stack.item === 'player_head' && ctx[L.key(f.entity || 'this')] !== undefined) (stack.nbt || (stack.nbt = {})).skullOwner = ctx[L.key(f.entity || 'this')];
        return stack;
      case 'exploration_map': {
        var xm = (stack.nbt || (stack.nbt = {}));
        xm.map = { destination: L.key(f.destination || 'on_treasure_maps'), decoration: f.decoration || 'mansion', zoom: f.zoom === undefined ? 2 : f.zoom,
                   searchRadius: f.search_radius === undefined ? 50 : f.search_radius, skipExisting: f.skip_existing_chunks !== false };
        return stack;
      }
      default:
        return stack;
    }
  }

  /**
   * The furnace's smelting result for a loot-table item — ONLY the entries `furnace_smelt`
   * actually needs (the burning-mob drops: beef, porkchop, mutton, chicken, potato, rabbit and
   * the fish the fishing table can hand a drowned/guardian). Vanilla asks the real recipe
   * manager; this is the same answer for the same finite set of loot-table inputs, named rather
   * than a general smelting-recipe lookup this stage does not need (07d_mining owns mining;
   * this is drops only).
   */
  L.INSTANT_EFFECTS = { instant_health: 1, instant_damage: 1, saturation: 1 };
  L.SMELTS = {
    beef: 'cooked_beef', porkchop: 'cooked_porkchop', mutton: 'cooked_mutton',
    chicken: 'cooked_chicken', rabbit: 'cooked_rabbit', potato: 'baked_potato',
    cod: 'cooked_cod', salmon: 'cooked_salmon'
  };

  function applyAll(list, stack, ctx, rng) {
    if (!list) return stack;
    for (var i = 0; i < list.length; i++) stack = applyFn(list[i], stack, ctx, rng);
    return stack;
  }

  // ── entries ───────────────────────────────────────────────────────────────────────────
  /**
   * `LootPoolEntry.expand` (.decomp CombinedEntry / LeafEntry / TagEntry). A composite entry is NOT a choice of its own:
   * it adds its passing LEAVES to the pool's choice list, each with the leaf's own weight and quality (#14750).
   * `alternatives` stops at the first child that expands, `sequence` at the first that does not, `group` runs them all.
   * Conditions are tested here, once, before the pool's weighted draw. Returns the entry's success.
   */
  function expand(entry, ctx, rng, choices) {
    if (!entry || !conditions(entry.conditions, ctx, rng)) return false;
    var type = L.key(entry.type || 'item'), kids = entry.children || [], i;
    if (type === 'alternatives') {
      for (i = 0; i < kids.length; i++) if (expand(kids[i], ctx, rng, choices)) return true;
      return false;
    }
    if (type === 'group') {
      for (i = 0; i < kids.length; i++) expand(kids[i], ctx, rng, choices);
      return true;
    }
    if (type === 'sequence') {
      for (i = 0; i < kids.length; i++) if (!expand(kids[i], ctx, rng, choices)) return false;
      return true;
    }
    if (type === 'item_choice') {
      // Pack-time rewrite of `tag{expand:true}` (`pack-loot.mjs` resolveTags): TagEntry.grow adds one choice PER ITEM,
      // each with the entry's weight and quality.
      var items = entry.items || [];
      for (i = 0; i < items.length; i++) choices.push({ entry: entry, item: items[i] });
      return true;
    }
    if (type === 'item' || type === 'tag' || type === 'dynamic' || type === 'empty' || type === 'loot_table') {
      choices.push({ entry: entry, item: entry.name });
      return true;
    }
    return false;
  }

  /** `LeafEntry.generateLoot`: the chosen leaf's stacks, each through the entry's functions into `sink`. */
  function generate(choice, ctx, rng, sink) {
    var entry = choice.entry, type = L.key(entry.type || 'item'), i;
    function give(stack) { sink(applyAll(entry.functions, stack, ctx, rng)); }
    function one(name) { give({ item: L.key(name), count: 1, nbt: null }); }
    if (type === 'item' || type === 'item_choice') one(choice.item);
    else if (type === 'tag') {
      // TagEntry (expand:false): one stack of EVERY item in the tag.
      var tm = NS.Tags && NS.Tags.items ? NS.Tags.items(L.key(entry.name)) : null;
      if (tm) for (i = 0; i < tm.length; i++) one(tm[i]);
    } else if (type === 'dynamic') {
      // `minecraft:contents` — a shulker box drops what is inside it; this emits what the caller handed over (G8).
      var cont = ctx.contents || [];
      for (i = 0; i < cont.length; i++) give({ item: cont[i].item, count: cont[i].count, nbt: null });
    } else if (type === 'loot_table') {
      // A NESTED table, same rng; the entry's functions wrap every stack it produces.
      var sub = L.table(entry.name);
      if (sub) rollPools(sub, ctx, rng, give);
    }
    // `empty` is a real weighted choice that yields nothing.
  }

  /**
   * `LootTable.getRandomItems` for a block. `ctx`:
   *   state / blockName    the block being broken (either; state gives property conditions)
   *   item                 the held item name, '' for a bare hand
   *   fortune / silkTouch  shorthands; or `enchants: {fortune: 3}`
   *   explosionRadius      set only when an explosion broke it
   *   rng                  a {nextFloat, nextInt}; `Loot.rng(seed)` makes a deterministic one
   *   blockNameAt/statePropAt/contents/customName/blockEntity   see the notes above
   * Returns an array of `{item, count, nbt}` — merged by item, because vanilla hands the player
   * ItemStacks and two pools of the same item are two stacks.
   */
  /**
   * `LootTable.generateUnprocessedLoot` + `LootPool.addGeneratedLoot` / `supplyOnce`. Every stack goes to `sink` as it is
   * generated, through the entry's, then the pool's, then the table's functions (the consumer chain, so rng draw order
   * is vanilla's).
   */
  function rollPools(table, ctx, rng, sink) {
    var c = ctx || {}, luck = c.luck || 0;
    var pools = table.pools || [];
    function tableSink(stack) { sink(applyAll(table.functions, stack, ctx, rng)); }
    pools.forEach(function (pool) {
      if (!conditions(pool.conditions, ctx, rng)) return;
      function poolSink(stack) { tableSink(applyAll(pool.functions, stack, ctx, rng)); }
      var rolls = nextInt(pool.rolls, rng) + Math.floor(numberF(pool.bonus_rolls, rng) * luck);
      for (var r = 0; r < rolls; r++) {
        var entries = pool.entries || [], choices = [], live = [], total = 0, k;
        for (k = 0; k < entries.length; k++) expand(entries[k], ctx, rng, choices);
        for (k = 0; k < choices.length; k++) {
          var e = choices[k].entry;
          // LeafEntry.Choice.getWeight(luck): max(floor(weight + quality * luck), 0)
          var w = Math.max(Math.floor((e.weight === undefined ? 1 : e.weight) + (e.quality || 0) * luck), 0);
          if (w > 0) { choices[k].weight = w; live.push(choices[k]); total += w; }
        }
        if (!total) continue;
        if (live.length === 1) { generate(live[0], ctx, rng, poolSink); continue; }   // one choice: no draw
        var pick = rng.nextInt(total);
        for (k = 0; k < live.length; k++) {
          pick -= live[k].weight;
          if (pick < 0) { generate(live[k], ctx, rng, poolSink); break; }
        }
      }
    });
  }

  /** A whole table's stacks, merged; empty stacks are dropped at the end of the chain. */
  function roll(table, ctx, rng) {
    var out = [];
    rollPools(table, ctx, rng, function (s) { if (s.count > 0) out.push(s); });
    return mergeStacks(out);
  }

  function plain(s) { return !s.nbt && !s.ench && s.d === undefined; }   // enchanted / damaged stacks never merge

  function mergeStacks(out) {
    var merged = [];
    for (var m = 0; m < out.length; m++) {
      if (out[m].count <= 0) continue;
      var found = null;
      for (var n = 0; n < merged.length; n++) if (merged[n].item === out[m].item && plain(merged[n]) && plain(out[m])) found = merged[n];
      if (found) found.count += out[m].count; else merged.push(out[m]);
    }
    return merged;
  }

  L.drops = function (ctx) {
    var c = ctx || {};
    var rng = c.rng || DEFAULT_RNG;
    var name = c.blockName;
    if (!name && c.state !== undefined && NS.States && NS.States.ready) name = NS.Reg.names[NS.States.block[c.state]];
    if (!name) return [];
    c.blockName = name;
    var table = L.table(name);
    // ⚠ NO TABLE IS A REAL ANSWER, NOT A MISSING ONE. 65 of the 900 blocks have no loot table
    // file — air, the fluids, fire, the portal blocks, bedrock's neighbours in spirit — and
    // vanilla's answer for them is the empty list.
    if (!table) return [];
    L._ctx = c;
    return roll(table, ctx, rng);
  };

  /**
   * `LivingEntity.dropFromLootTable` — G18d. `ctx`:
   *   type            the entity's bare type name ('cow', 'creeper', ...); the table is
   *                   `entities/<type>` exactly as vanilla names it
   *   killedByPlayer  true only when a player's own hit is what reduced health to 0
   *   killer          `{type: <bare type name>}` of whoever dealt the killing hit, or undefined
   *   isOnFire        the mob's burning flag at the moment it died (the cooked-drop rule)
   *   table           the table id when it is not `entities/<type>` (a sheep's colour table, `Cb.lootTableId`)
   *   looting         the Looting level of the killer's main hand (`Cb.lootingOf`)
   *   rng             as `L.drops`
   * Returns the same `{item, count, nbt}[]` shape as `L.drops`, or `[]` for a type with no table
   * (a handful of utility entities — armor stand, item frame — have none; that is correct).
   */
  L.entityDrops = function (ctx) {
    var c = ctx || {};
    if (!c.type) return [];
    var rng = c.rng || DEFAULT_RNG;
    var table = L.table(c.table || ('entities/' + c.type));    if (!table) return [];
    L._ctx = c;
    return roll(table, ctx, rng);
  };

  /**
   * `LootTable.getRandomItems` for an arbitrary packed table NAME (not the `blocks`/`entities/`
   * convention `L.drops`/`L.entityDrops` each build for the caller) -- src/07zv7_vbgifts.js's
   * own `GiveGiftsToHeroTask` reads one of the 13 `gameplay/hero_of_the_village/<profession>_
   * gift` tables `tools/pack-loot.mjs` now packs by explicit path (the SAME one-off-path
   * convention that file's own `gameplay/fishing/fish` entry already uses), and nothing else in
   * this file's own `blocks`/`entities/` naming covers a `gameplay/` table. Factored out of
   * `L.drops`/`L.entityDrops` rather than copied a third time (D-202's own "one interpreter"
   * point applies just as much to the CALLER side as to the vocabulary itself). `ctx.rng` as
   * every other roll here.
   */
  /** A rolled `{nbt, ench}` as the item tag vanilla's loot functions would have written, or null. */
  L.stackTag = function (it) {
    var t = {}, n = it.nbt || {}, any = false;
    if (it.ench && it.ench.length) {
      t[it.item === 'enchanted_book' ? 'StoredEnchantments' : 'Enchantments'] = it.ench.map(function (e) {
        return { id: 'minecraft:' + L.key(e.id), lvl: e.lvl !== undefined ? e.lvl : e.level };
      });
      any = true;
    }
    if (n.potion) { t.Potion = 'minecraft:' + n.potion; any = true; }
    if (n.name !== undefined) { t.display = { Name: JSON.stringify(n.name) }; any = true; }
    if (n.stewEffect) { t.Effects = [{ EffectId: n.stewEffect.id, EffectDuration: n.stewEffect.duration }]; any = true; }
    return any ? t : null;
  };

  L.rollTable = function (name, ctx) {
    var c = ctx || {};
    var rng = c.rng || DEFAULT_RNG;
    var table = L.table(name);
    if (!table) return [];
    L._ctx = c;
    return roll(table, ctx, rng);
  };

  /**
   * `FishingBobberEntity.use` loot roll: `gameplay/fishing` with LootContext luck = Luck of the Sea level +
   * the player's luck attribute. `ctx`: luckOfTheSea, playerLuck (or a ready `luck`), openWater (the
   * fishing_hook is_open_water predicate; treasure needs it), biome, item (the rod), x/y/z, rng.
   */
  L.fish = function (ctx) {
    var c = {};
    for (var k in ctx) c[k] = ctx[k];
    if (c.luck === undefined) c.luck = Math.max(0, c.luckOfTheSea | 0) + (c.playerLuck || 0);
    c.isFishing = true;
    return L.rollTable('gameplay/fishing', c);
  };

  /**
   * What breaking this block with this tool actually gives the player — the one call the game
   * makes. It is `drops` plus the rule that lives OUTSIDE the tables: a block that requires a
   * correct tool and did not get one drops nothing at all, whatever its table says.
   */
  L.breakDrops = function (state, ctx) {
    var c = ctx || {};
    var S = NS.States;
    if (!S || !S.ready) return [];
    var block = S.block[state];
    if (NS.Mining && NS.Mining.ready && !NS.Mining.canHarvest(block, c.item)) return [];
    var d = { state: state, blockName: NS.Reg.names[block] };
    for (var k in c) d[k] = c[k];
    d.state = state;
    return L.drops(d);
  };
})(MCL);
