#!/usr/bin/env node
// cartdamagekeep14843.mjs — #14843: minecart cargo keeps item damage (ItemStack tag.Damage; Inventories.writeNbt/readNbt).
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


console.log('cartdamagekeep14843 — chest/hopper minecart cargo keeps damage');
const EL = MCL.EntityList, Mc = MCL.Minecart;
const setup = (fn) => { freshWorld(); EL.init && EL.init(W); EL.list.length = 0; return fn(); };
const cart = (type) => { const e = { type, x: 0.5, y: 4, z: 0.5, yaw: 0 }; Mc.init(e, {}); return e; };
const good = (s) => !!s && s.item === 'iron_pickaxe' && s.d === 100 && !!s.tag && s.tag.RepairCost === 1 && s.tag.Damage === undefined;
const pick = () => ({ item: 'iron_pickaxe', count: 1, tag: { RepairCost: 1 }, d: 100 });

function roundTrip(type) {
  return setup(() => {
    const a = cart(type); a.inventory[0] = pick();
    const nbt = JSON.parse(JSON.stringify(Mc.writeNbt(a)));
    const b = cart(type); Mc.readNbt(b, nbt);
    return { nbt, s: b.inventory[0] };
  });
}
for (const type of ['chest_minecart', 'hopper_minecart']) {
  const r = roundTrip(type);
  ok(r.nbt.Items[0].tag.Damage === 100 && r.nbt.Items[0].tag.RepairCost === 1, `${type} writes tag.Damage`);
  ok(good(r.s), `${type} save->load keeps damage and tag, got ${JSON.stringify(r.s)}`);
}
const fromChest = () => setup(() => {
  const c = containerAt(0, 5, 0, 'chest'); c.items[0] = Inv.stack('iron_pickaxe', 1, 100, { RepairCost: 1 });
  const e = cart('hopper_minecart'); Mc.canOperate(e); return e.inventory[0];
});
ok(good(fromChest()), 'a hopper cart pull from a chest keeps damage and tag');
const fromCart = () => setup(() => {
  const o = cart('chest_minecart'); o.y = 5.5; o.inventory[0] = pick();
  const e = cart('hopper_minecart'); EL.list.push(o); Mc.canOperate(e); return e.inventory[0];
});
ok(good(fromCart()), 'a hopper cart pull from a chest cart keeps damage and tag');
const fromItem = () => setup(() => {
  const it = EL.spawn('item', 0.5, 4.7, 0.5, { item: 'iron_pickaxe', count: 1, tag: { RepairCost: 1 } }); it.d = 100;
  const e = cart('hopper_minecart'); Mc.canOperate(e); return e.inventory[0];
});
ok(good(fromItem()), 'a hopper cart picking up an item entity keeps damage and tag');
const merged = setup(() => {
  const c = containerAt(0, 5, 0, 'chest'); c.items[0] = Inv.stack('stone', 1, 3);
  const e = cart('hopper_minecart'); e.inventory[0] = { item: 'stone', count: 1 }; Mc.canOperate(e); return e.inventory;
});
ok(merged[0].count === 1 && !!merged[1] && merged[1].d === 3, 'stacks of different damage do not merge');

// the cart screen edits a converted copy that is written back on close
for (const [type, open] of [['chest_minecart', 'openCartChest'], ['hopper_minecart', 'openCartHopper']]) {
  const got = setup(() => {
    newPlayer(); const e = cart(type); e.inventory[0] = pick(); MCL.Input.releaseLock = MCL.Input.clearToggles = () => {};
    H[open](e); H.close(); return e.inventory[0];
  });
  ok(good(got), `opening and closing the ${type} screen keeps damage, got ${JSON.stringify(got)}`);
}

// anti-vacuity: a save that loses `d`, and a pull whose source has none, are both seen
{
  const real = Mc.writeNbt;
  Mc.writeNbt = (e) => { const o = real(e); o.Items.forEach((i) => { if (i.tag) delete i.tag.Damage; }); return o; };
  okAv(!good(roundTrip('chest_minecart').s), 'a save that drops Damage is seen');
  Mc.writeNbt = real;
  const mk = Inv.stack; Inv.stack = (n, c, d, t) => mk(n, c, 0, t);
  okAv(!good(fromChest()), 'a pull that repairs the tool is seen');
  Inv.stack = mk;
}

console.log(`cartdamagekeep14843: ${pass + fails.length} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
