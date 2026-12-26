#!/usr/bin/env node
// hopperxfercheck14747.mjs — #14747: hopper/dropper/dispenser transfer against the .decomp classes.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

const ASSETS = join(MCLITE_ROOT, 'assets');
const VERBOSE = process.argv.includes('--verbose');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const b64 = (f) => readFileSync(join(ASSETS, f)).toString('base64');

const EXTRA = ['07zzq_brewing.js', '02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '14d_survival.js',
               '14g_menu.js', '14g2_invclasses.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js', '07zy_composter.js',
               '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '13_input.js', '15b_gui.js', '15_hud.js', '07zzr_minecart.js', '14l_use.js'];
const MCL = loadEngine({ extra: EXTRA, dom: false });
const REAL_EL = MCL.EntityList;
MCL.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
MCL.Recipes.init({ recipes: b64('recipes.bin'), recipesBytes: rdj('recipes.meta.json').jsonBytes });
MCL.DATA = Object.assign({}, MCL.DATA, { entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8')) });
MCL.BlockEntities.init();
MCL.Entities.init();

const Inv = MCL.Inventory, M = MCL.Menu, H = MCL.Hud, BE = MCL.BlockEntities;
const W = MCL.World, B = MCL.Behave, CH = MCL.CH, S = MCL.States;
const stk = (n, c) => Inv.stack(n, c === undefined ? 1 : c);
const nameOf = (s) => (Inv.isEmpty(s) ? '' : MCL.Items.nameOf(s.i));

let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
let breaks = 0;
const okAv = (c, m) => { breaks++; ok(c, m ? 'anti-vacuity: ' + m : m); if (c) { if (VERBOSE) console.log('   ✓ ' + m); } };
const say = (s) => { if (VERBOSE) console.log(s); };


// ── the fixture: a real World and a real Behave, so the facing is read the way the game reads it
B.init(W);
function freshWorld() {
  W.init(1);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) {
    const c = W.makeChunk(cx, cz);
    c.state = CH.GENERATED;
    W.chunks.set(W.key(cx, cz), c);
  }
  BE.clear();
}
/** Put a real hopper block at (x,y,z) facing `dir`, and give it its block entity. */
function hopperAt(x, y, z, dir) {
  let st = S.stateOf('hopper') | 0;
  if (dir) st = B.setProp(st, 'facing', dir);
  W.setBlock(x, y, z, st);
  const be = BE.get(x, y, z) || BE.create(x, y, z, 'hopper');
  return be;
}
function containerAt(x, y, z, type, block) {
  W.setBlock(x, y, z, S.stateOf(block || type) | 0);
  return BE.get(x, y, z) || BE.create(x, y, z, type);
}
const tick = (n) => { for (let i = 0; i < n; i++) BE.tick(); };
function newPlayer() {
  const P = { menu: { inventory: Inv.create() }, xpTotal: 0 };
  MCL.Player = P;
  return P;
}
const packIdx = (i) => 5 + (i - 9);       // backpack slot i (9..35) -> menu index
const hotIdx = (h) => 32 + h;             // hotbar slot h (0..8)  -> menu index


console.log('hopperxfercheck14747 — hopper/dropper/dispenser transfer vs HopperBlockEntity / DropperBlock');
const EL = MCL.EntityList;
const sword = () => Inv.stack('diamond_sword', 1, 7, { display: { Name: 'x' } });
const same = (s, o) => !Inv.isEmpty(s) && nameOf(s) === 'diamond_sword' && s.d === 7 && !!(s.t && s.t.display && s.t.display.Name === 'x') && (o === undefined || s.n === o);
const empty = (be) => be.items.every((s) => Inv.isEmpty(s));
const chestAt = (x, y, z, type, facing) => {
  let st = S.stateOf('chest') | 0;
  if (type) { st = B.setProp(st, 'facing', facing); st = B.setProp(st, 'type', type); }
  W.setBlock(x, y, z, st);
  return BE.get(x, y, z) || BE.create(x, y, z, 'chest');
};
const setup = (fn) => { freshWorld(); EL.init && EL.init(W); EL.list.length = 0; return fn(); };

// damage + tag survive: push, pull, item entity
const push = () => setup(() => { const h = hopperAt(0, 4, 0, 'down'); const c = chestAt(0, 3, 0); h.items[0] = sword(); tick(1); return c.items[0]; });
const pull = () => setup(() => { const c = chestAt(0, 5, 0); c.items[0] = sword(); const h = hopperAt(0, 4, 0, 'down'); tick(1); return h.items[0]; });
const ent = () => setup(() => { const h = hopperAt(0, 4, 0, 'down'); EL.spawn('item', 0.5, 4.7, 0.5, { item: 'diamond_sword', count: 1, tag: { display: { Name: 'x' } } }).d = 7; BE.tickHopper(h); return h.items[0]; });
ok(same(push()), 'a pushed item keeps damage and tag');
ok(same(pull()), 'a pulled item keeps damage and tag');
ok(same(ent()), 'a picked-up item entity keeps damage and tag');
{ const real = Inv.split; Inv.split = (s, n) => ({ i: s.i, n, d: 0 }); okAv(!same(push()) && !same(pull()), 'a split that drops the NBT is seen'); Inv.split = real; }

// dropper into a container, and thrown
for (const type of ['dropper', 'dispenser']) {
  const got = setup(() => { const e = containerAt(0, 4, 0, type); e.items[0] = sword(); EL.list.length = 0; BE.dispenseFrom(e, () => 0.5); return EL.list.find((o) => o.type === 'item'); });
  ok(!!got && got.d === 7 && got.tag && got.tag.display.Name === 'x', `a ${type}-thrown item keeps damage and tag`);
}
{
  const got = setup(() => { const e = containerAt(0, 4, 0, 'dropper'); const f = BE.dispenserFacing(e); const c = chestAt(0 + [0,0,0,0,-1,1][f], 4 + [1,-1,0,0,0,0][f], [0,0,-1,1,0,0][f]); e.items[0] = sword(); BE.dispenseFrom(e, () => 0.5); return c.items[0]; });
  ok(same(got), 'a dropper-inserted item keeps damage and tag');
}

// shulker box refuses shulker boxes
const shulker = (item) => setup(() => { const h = hopperAt(0, 4, 0, 'down'); const c = containerAt(0, 3, 0, 'shulker_box'); h.items[0] = stk(item, 1); tick(1); return !empty(c); });
ok(!shulker('red_shulker_box') && !shulker('shulker_box'), 'a hopper never puts a shulker box into a shulker box');
okAv(shulker('stone'), 'the same rig does move stone');

// ender chest is not an Inventory
ok(!BE.isHopperTarget('ender_chest'), 'an ender chest is no hopper target');

// composter: open from the top only, and it blocks item pickup
const comp = (dir, at) => setup(() => { const h = hopperAt(0, 4, 0, dir); W.setBlock(at[0], at[1], at[2], S.stateOf('composter') | 0); h.items[0] = stk('wheat_seeds', 4); tick(1); return h.items[0].n; });
ok(comp('east', [1, 4, 0]) === 4, 'a sideways hopper puts nothing in a composter');
okAv(comp('down', [0, 3, 0]) === 3, 'a down-facing hopper does');
const under = (block) => setup(() => { const h = hopperAt(0, 4, 0, 'down'); if (block) W.setBlock(0, 5, 0, S.stateOf(block) | 0); EL.spawn('item', 0.5, 4.7, 0.5, { item: 'stone', count: 1 }); BE.tickHopper(h); return !empty(h); });
ok(!under('composter'), 'a composter above stops item-entity pickup');
okAv(under(null), 'without it the item is taken');

// the bowl is queried before the space above
{
  const got = setup(() => { const h = hopperAt(0, 4, 0, 'down'); EL.spawn('item', 0.5, 5.2, 0.5, { item: 'stone', count: 1 }); EL.spawn('item', 0.5, 4.7, 0.5, { item: 'dirt', count: 1 }); BE.tickHopper(h); return nameOf(h.items[0]); });
  ok(got === 'dirt', `the item inside the bowl goes first, got ${got}`);
}

// furnace fuel slot takes one bucket only
const fur = (held) => setup(() => { const h = hopperAt(1, 4, 0, 'west'); const f = containerAt(0, 4, 0, 'furnace'); f.items[1] = held ? stk('bucket', 1) : null; h.items[0] = stk('bucket', 2); tick(1); return h.items[0].n; });
ok(fur(true) === 2, 'no second bucket into the fuel slot');
okAv(fur(false) === 1, 'the first one goes in');

// double chest: one 54-slot inventory, RIGHT half first
{
  // facing north, clockwise is east: the LEFT half's partner is at +x
  const rig = (fillSlots) => setup(() => {
    const l = chestAt(0, 3, 0, 'left', 'north'), r = chestAt(1, 3, 0, 'right', 'north');
    for (let i = 0; i < fillSlots; i++) r.items[i] = stk('dirt', 64);
    const h = hopperAt(0, 4, 0, 'down'); h.items[0] = stk('stone', 1); tick(1);
    return [l, r];
  });
  let [l, r] = rig(0);
  ok(nameOf(r.items[0]) === 'stone' && empty(l), 'insert into a double chest starts at the RIGHT half');
  [l, r] = rig(27);
  ok(nameOf(l.items[0]) === 'stone', 'a full half spills into the other one');
  const got = setup(() => { chestAt(0, 5, 0, 'left', 'north'); const rr = chestAt(1, 5, 0, 'right', 'north'); rr.items[3] = stk('stone', 1); const h = hopperAt(0, 4, 0, 'down'); tick(1); return nameOf(h.items[0]); });
  ok(got === 'stone', 'a hopper under one half draws from the other');
  const single = setup(() => { const a = chestAt(0, 5, 0); const b = chestAt(1, 5, 0); b.items[3] = stk('stone', 1); const h = hopperAt(0, 4, 0, 'down'); tick(1); return empty(h); });
  okAv(single, 'two single chests are not one inventory');
}

// a pending loot table is rolled by the hopper
{
  const real = BE.generateLoot; let rolled = 0;
  BE.generateLoot = (be) => { if (be.lootTable) { be.lootTable = null; be.items[0] = stk('stone', 1); rolled++; } };
  const got = setup(() => { const c = chestAt(0, 5, 0); c.lootTable = 'x'; const h = hopperAt(0, 4, 0, 'down'); tick(1); return nameOf(h.items[0]); });
  ok(got === 'stone' && rolled === 1, 'a hopper rolls an unopened chest before drawing');
  const d = setup(() => { const e = containerAt(0, 4, 0, 'dispenser'); e.lootTable = 'x'; BE.dispenseFrom(e, () => 0.5); return rolled; });
  ok(d === 2, 'a dispenser rolls its own table before choosing a slot');
  BE.generateLoot = real;
}

console.log(` assertions passed .. ${pass}`);
console.log(` failures ........... ${fails.length}`);
console.log(` ${breaks} breaks caught`);
console.log(` breaks caught ...... ${breaks}`);
if (fails.length) { for (const f of fails) console.log('  ✗ ' + f); process.exit(1); }
