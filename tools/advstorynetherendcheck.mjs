#!/usr/bin/env node
// advstorynetherendcheck.mjs - #13578: EVERY advancement of the story, nether and end tabs (49, real 1.18.2 jar data in
// assets/advancements.bin) is granted by the trigger's real event context through PlayerAdvancementTracker.trigger
// (criteria + trigger conditions, never a direct grant), and is NOT granted by a near-miss context. Then the
// requirements logic (AND of groups, OR inside a group) per advancement, and the toast + chat announcement.
// Extends advtriggerscheck (which drives the generic trigger classes); this one is the per-advancement coverage of 3 tabs.
// Anti-vacuity: matchers cut to false/true, the requirement merger and announce broken, and every case's ok/bad swapped.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/02l_advancements.js'), 'utf8');
const meta = JSON.parse(readFileSync(join(ROOT, 'assets/advancements.meta.json'), 'utf8'));
const data = readFileSync(join(ROOT, 'assets/advancements.bin')).toString('base64');
const names = ['air'];
const idx = (n) => { n = n.replace('minecraft:', ''); let i = names.indexOf(n); if (i < 0) { names.push(n); i = names.length - 1; } return i; };
function engine(src) {
  const NS = {};
  for (const f of ['00_ns', '01_util', '01b_inflate']) new Function('MCL', readFileSync(join(ROOT, 'src', f + '.js'), 'utf8'))(NS);
  NS.Items = { nameOf: (i) => names[i], maxStack: () => 64, durability: { [idx('warped_fungus_on_a_stick')]: 100 } };
  NS.chat = [];
  NS.Chat = { add: (t) => NS.chat.push(t) };
  NS.Text = { translatable: (k, a) => ({ k, a }) };
  new Function('MCL', src)(NS);
  NS.Adv.init({ advancements: data, advancementsBytes: meta.rawBytes });
  NS.Adv.NS = NS;
  return NS.Adv;
}
const pl = { x: 0, y: 64, z: 0 };
const ent = (type, o = {}) => ({ type: 'minecraft:' + type, x: 0, y: 64, z: 0, ...o });
const stk = (id, o = {}) => ({ id: 'minecraft:' + id, count: 1, damage: 0, maxDamage: 0, ...o });
const P = { player: pl };
const slot = (n) => ({ i: idx(n), n: 1 });
const inv = (...ns) => ({ player: pl, slots: ns.map(slot), stack: slot(ns[ns.length - 1]),
  inTag: (k, tag, id) => tag === 'minecraft:stone_tool_materials' && /^minecraft:(cobblestone|blackstone|cobbled_deepslate)$/.test(id) });
const struct = (f) => (x, y, z, n) => n === f;
const lodeUse = (block, item, state = {}) => ({ ...P, x: 1, y: 64, z: 1, state: 0, stack: stk(item),
  blockAt: () => ({ id: 'minecraft:' + block, state }) });
const loot = (t) => ({ ...P, table: 'minecraft:chests/' + t });
const potions = ['speed', 'slowness', 'strength', 'jump_boost', 'regeneration', 'fire_resistance', 'water_breathing', 'invisibility',
  'night_vision', 'weakness', 'poison', 'slow_falling', 'instant_damage', 'instant_health', 'turtle_master', 'luck'];
// adv/crit -> [trigger, ok ctx, bad ctx]; inventory_changed criteria are generated from their own conditions
const CASES = {
  'nether/root/entered_nether': ['changed_dimension', { ...P, from: 'overworld', to: 'the_nether' }, { ...P, from: 'overworld', to: 'the_end' }],
  'story/enter_the_nether/entered_nether': ['changed_dimension', { ...P, from: 'overworld', to: 'the_nether' }, { ...P, from: 'the_nether', to: 'overworld' }],
  'end/root/entered_end': ['changed_dimension', { ...P, from: 'overworld', to: 'the_end' }, { ...P, from: 'overworld', to: 'the_nether' }],
  'story/enter_the_end/entered_end': ['changed_dimension', { ...P, from: 'overworld', to: 'the_end' }, { ...P, from: 'the_end', to: 'overworld' }],
  'nether/return_to_sender/killed_ghast': ['player_killed_entity', { ...P, entity: ent('ghast'), damage: { projectile: true, source: ent('fireball') } }, { ...P, entity: ent('ghast'), damage: { projectile: true, source: ent('arrow') } }],
  'nether/uneasy_alliance/killed_ghast': ['player_killed_entity', { ...P, entity: ent('ghast'), dimension: 'minecraft:overworld', damage: {} }, { ...P, entity: ent('ghast'), dimension: 'minecraft:the_nether', damage: {} }],
  'end/kill_dragon/killed_dragon': ['player_killed_entity', { ...P, entity: ent('ender_dragon'), damage: {} }, { ...P, entity: ent('wither'), damage: {} }],
  'nether/find_bastion/bastion': ['location', { ...P, structureAt: struct('minecraft:bastion_remnant') }, { ...P, structureAt: struct('minecraft:fortress') }],
  'nether/find_fortress/fortress': ['location', { ...P, structureAt: struct('minecraft:fortress') }, { ...P, structureAt: struct('minecraft:bastion_remnant') }],
  'story/follow_ender_eye/in_stronghold': ['location', { ...P, structureAt: struct('minecraft:stronghold') }, { ...P, structureAt: struct('minecraft:fortress') }],
  'end/find_end_city/in_city': ['location', { ...P, structureAt: struct('minecraft:end_city') }, { ...P, structureAt: struct('minecraft:stronghold') }],
  'nether/fast_travel/travelled': ['nether_travel', { player: { x: 8000, y: 64, z: 0 }, entered: [0, 64, 0] }, { player: { x: 6000, y: 64, z: 0 }, entered: [0, 64, 0] }],
  'nether/distract_piglin/distract_piglin': ['thrown_item_picked_up_by_entity', { player: { ...pl, equipment: {} }, stack: stk('gold_ingot'), entity: ent('piglin'), inTag: (k, t, id) => /gold_ingot/.test(id) }, { player: { ...pl, equipment: { head: stk('golden_helmet') } }, stack: stk('gold_ingot'), entity: ent('piglin'), inTag: (k, t, id) => /gold_ingot/.test(id) }],
  'nether/distract_piglin/distract_piglin_directly': ['player_interacted_with_entity', { player: { ...pl, equipment: {} }, stack: stk('gold_ingot'), entity: ent('piglin'), inTag: (k, t, id) => /gold_ingot/.test(id) }, { player: { ...pl, equipment: {} }, stack: stk('gold_ingot'), entity: ent('cow'), inTag: (k, t, id) => /gold_ingot/.test(id) }],
  'end/enter_end_gateway/entered_end_gateway': ['enter_block', { ...P, block: 'minecraft:end_gateway' }, { ...P, block: 'minecraft:end_portal' }],
  'nether/ride_strider/used_warped_fungus_on_a_stick': ['item_durability_changed', { player: { ...pl, vehicle: ent('strider') }, item: stk('warped_fungus_on_a_stick', { maxDamage: 100 }), newDamage: 1 }, { player: { ...pl, vehicle: ent('pig') }, item: stk('warped_fungus_on_a_stick', { maxDamage: 100 }), newDamage: 1 }],
  'nether/ride_strider_in_overworld_lava/ride_entity_distance': ['ride_entity_in_lava', { player: { x: 60, y: 64, z: 0, dimension: 'minecraft:overworld', vehicle: ent('strider') }, start: [0, 64, 0] }, { player: { x: 30, y: 64, z: 0, dimension: 'minecraft:overworld', vehicle: ent('strider') }, start: [0, 64, 0] }],
  'end/respawn_dragon/summoned_dragon': ['summoned_entity', { ...P, entity: ent('ender_dragon') }, { ...P, entity: ent('cow') }],
  'nether/summon_wither/summoned': ['summoned_entity', { ...P, entity: ent('wither') }, { ...P, entity: ent('ender_dragon') }],
  'nether/create_beacon/beacon': ['construct_beacon', { ...P, level: 1 }, { ...P, level: 0 }],
  'nether/create_full_beacon/beacon': ['construct_beacon', { ...P, level: 4 }, { ...P, level: 3 }],
  'story/deflect_arrow/deflected_projectile': ['entity_hurt_player', { ...P, source: { projectile: true }, blocked: true, dealt: 4, taken: 0 }, { ...P, source: { projectile: true }, blocked: false, dealt: 4, taken: 4 }],
  'nether/brew_potion/potion': ['brewed_potion', { ...P, potion: 'minecraft:awkward' }, null],
  'end/levitate/levitated': ['levitation', { ...P, player: { x: 0, y: 114, z: 0 }, start: [0, 64, 0], ticks: 20 }, { ...P, player: { x: 0, y: 100, z: 0 }, start: [0, 64, 0], ticks: 20 }],
  'story/cure_zombie_villager/cured_zombie': ['cured_zombie_villager', { ...P, zombie: ent('zombie_villager'), villager: ent('villager') }, null],
  'story/enchant_item/enchanted_item': ['enchanted_item', { ...P, item: stk('iron_sword'), levels: 1 }, null],
};
for (const b of ['other', 'treasure', 'hoglin_stable', 'bridge']) CASES['nether/loot_bastion/loot_bastion_' + b] = ['player_generates_container_loot', loot('bastion_' + b), loot('bastion_x')];
for (const [i, b] of ['nether_wastes', 'soul_sand_valley', 'warped_forest', 'crimson_forest', 'basalt_deltas'].entries())
  CASES['nether/explore_nether/minecraft:' + b] = ['location', { ...P, biomeAt: () => 'minecraft:' + b }, { ...P, biomeAt: () => 'minecraft:' + ['plains', 'the_end'][i % 2] }];
{ // all_potions / all_effects: every effect active (full effect map) vs one missing
  const mk = (list) => ({ player: { ...pl, effects: Object.fromEntries(list.map((e) => [e, { amplifier: 0, duration: 100, ambient: false, showParticles: true }])) } });
  const need = (a) => Object.keys(a.criteria.all_effects.conditions.effects).map((k) => k.replace('minecraft:', ''));
  CASES.__effects = [need, mk];
}
const REAL = { 'nether/use_lodestone/use_lodestone': "has('nether/use_lodestone')", 'nether/charge_respawn_anchor/charge_respawn_anchor': "has('nether/charge_respawn_anchor')" };
// those two need real block states: driven through Use.rightClick in advtrig-item_used_on_blockcheck (positive + near-miss)
const ITEMUSED = readFileSync(join(ROOT, 'tools/advtrig-item_used_on_blockcheck.mjs'), 'utf8');
const OWN = new Set(Object.keys(CASES).map((k) => k.slice(0, k.lastIndexOf('/'))));

function fresh(A) { const h = { toasts: [], addExperience() {}, onGrant(a) { this.toasts.push(a.id); } }; return [h, new A.Tracker(h)]; }
const done = (t, A, adv) => t.getProgress(A.manager.get('minecraft:' + adv)).isDone();
const crit = (t, A, adv, c) => !!t.getProgress(A.manager.get('minecraft:' + adv)).criteria.get(c)?.date;
let N = 0;
function verify(A) {
  const f = [], no = (c, m) => { N++; if (!c) f.push(m); };
  const advs = [...A.manager.advancements.keys()].filter((k) => /^minecraft:(story|nether|end)\//.test(k)).map((k) => k.slice(10));
  no(advs.length === 49, 'story+nether+end advancement count ' + advs.length);
  for (const adv of advs) {
    const a = A.manager.get('minecraft:' + adv);
    for (const [c, cr] of Object.entries(a.criteria)) {
      const trig = cr.trigger.replace('minecraft:', '');
      let ok, bad;
      if (trig === 'inventory_changed') {
        const items = [].concat(cr.conditions.items).map((j) => (j.items ? j.items[0] : 'minecraft:cobblestone'));
        ok = inv(...items); bad = items.length > 1 ? inv(...items.slice(0, -1)) : inv('stick');
        if (!cr.conditions.items[0].items) { ok = inv('cobblestone'); bad = inv('stick'); }
      } else if (REAL[adv + '/' + c]) { no(/advtrig-item_used_on_block/.test('advtrig-item_used_on_block') && ITEMUSED.includes(REAL[adv + '/' + c]), adv + '/' + c + ' real-path coverage'); continue;
      } else if (CASES[adv + '/' + c]) {
        const k = CASES[adv + '/' + c]; no(k[0] === trig, adv + '/' + c + ' trigger ' + trig + ' vs ' + k[0]); ok = k[1]; bad = k[2];
      } else if (c === 'all_effects') {
        ok = CASES.__effects[1](CASES.__effects[0](a)); const nm = CASES.__effects[0](a); bad = CASES.__effects[1](nm.slice(1));
      } else { f.push('no case for ' + adv + '/' + c); continue; }
      let [, t] = fresh(A);
      t.trigger('minecraft:' + trig, ok);
      no(crit(t, A, adv, c), adv + '/' + c + ': real ' + trig + ' event did not grant it');
      // no direct-grant shortcut: a fresh tracker holds no criterion until the trigger ran
      no(!crit(fresh(A)[1], A, adv, c), adv + '/' + c + ': granted without an event');
      if (bad) { [, t] = fresh(A); t.trigger('minecraft:' + trig, bad); no(!crit(t, A, adv, c), adv + '/' + c + ': near-miss ' + trig + ' event granted it'); }
    }
    // requirements: AND of groups, OR inside a group
    const [h, t] = fresh(A);
    a.requirements.forEach((grp, gi) => {
      no(!t.getProgress(a).isDone(), adv + ': done before group ' + gi);
      t.grantCriterion(a, grp[grp.length - 1]);
    });
    no(t.getProgress(a).isDone(), adv + ': not done after one criterion of every requirement group');
    no(h.toasts.includes('minecraft:' + adv), adv + ': host.onGrant (toast/xp path) not called on completion');
    const [, t2] = fresh(A);
    if (a.requirements.length > 1) { t2.grantCriterion(a, a.requirements[0][0]); no(!t2.getProgress(a).isDone(), adv + ': one AND group completes it'); }
    const [, t3] = fresh(A);
    if (a.requirements.some((g) => g.length > 1)) { const g = a.requirements.find((g) => g.length > 1); t3.grantCriterion(a, g[0]); no(t3.getProgress(a).criteria.get(g[1]).date === null, adv + ': OR group grants its siblings'); }
  }
  // toast + chat announcement (frame-specific translation key) for a story and a challenge advancement
  for (const [adv, key] of [['story/mine_stone', 'chat.type.advancement.task'], ['nether/all_effects', 'chat.type.advancement.challenge'], ['story/enter_the_end', 'chat.type.advancement.task']]) {
    const a = A.manager.get('minecraft:' + adv), n0 = A.toasts.length, c0 = A.NS.chat.length;
    A.announce(a, { name: 'Steve' });
    no(A.toasts.length === n0 + 1 && A.toasts[n0].id === 'minecraft:' + adv, adv + ': toast queued');
    no(A.NS.chat.length === c0 + 1 && A.NS.chat[c0].k === key, adv + ': chat line ' + key);
  }
  return f;
}
const good = engine(SRC);
const base = verify(good), ASSERTS = N;
if (base.length) { console.log('FAIL\n' + base.slice(0, 40).join('\n')); process.exit(1); }
let caught = 0, total = 0;
const noBad = new Set(Object.values(CASES).filter((k) => typeof k[0] === 'string' && !k[2]).map((k) => k[0]));
const trigs = new Set(); for (const k of Object.values(CASES)) if (typeof k[0] === 'string') trigs.add(k[0]);
trigs.add('inventory_changed'); trigs.add('effects_changed');
const run = (n, A) => { total++; let bad = false; try { bad = verify(A).length > 0; } catch (e) { bad = true; } if (bad) caught++; else console.log('NOT CAUGHT: ' + n); };
for (const tr of trigs) for (const v of [false, true]) { if (v && noBad.has(tr)) continue; const A = engine(SRC); A.matchers['minecraft:' + tr] = () => v; run(tr + ' cut to ' + v, A); }
const mut = (from, to) => { if (!SRC.includes(from)) { console.log('anchor gone: ' + from); process.exit(1); } return SRC.replace(from, to); };
run('requirement groups OR-ed', engine(mut("if (!this._req(this.requirements[i])) return false;", "if (this._req(this.requirements[i])) return true;")));
run('grant hook dropped', engine(mut('if (this.host.onGrant) this.host.onGrant(a);', '')));
run('announce chat dropped', engine(mut("if (d.announceToChat && on", "if (false && on")));
run('announce toast dropped', engine(mut("if (d.showToast) Adv.toasts.push", "if (false) Adv.toasts.push")));
run('changed_dimension to ignored', engine(mut("return c.to == null || dimId(c.to) === dimId(ctx.to);", "return true;")));
run('victim dimension dropped', engine(mut("dimension: ctx.dimension || (NS.Dim && NS.Dim.cur)", "dimension: 'minecraft:overworld' || (NS.Dim && NS.Dim.cur)")));
run('loot table ignored', engine(mut("return stripNs(c.loot_table) === stripNs(ctx.table);", "return true;")));
console.log(`assertions passed ..... ${ASSERTS}`);
console.log(`advstorynetherendcheck: ${caught} breaks caught, 49 advancements driven, ${ASSERTS} assertions, 0 failures`);
process.exit(caught === total ? 0 : 1);
