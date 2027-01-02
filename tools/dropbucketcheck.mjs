#!/usr/bin/env node
// dropbucketcheck.mjs — #14921: a bucket-mob stack keeps its data through every drop path and pickup.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const A = join(MCLITE_ROOT, 'assets'), rdj = (f) => JSON.parse(readFileSync(join(A, f), 'utf8'));
const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07d_mining.js', '07e_loot.js', '07h_entities.js',
  '07y_equip.js', '14b_physics.js', '14c_raycast.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '14d_survival.js',
  '14f_inventory.js', '14j_combat.js', '14l_use.js', '07za_explosion.js', '07z_potion.js', '07m_breed.js', '07zh_rabbit.js',
  '07zj_fox.js', '07zj_goat.js', '07zl_panda.js', '07q_effects.js', '07zm_axolotl.js', '07zj_fish.js', '14_player.js', '14g_menu.js', '07c_blockentity.js', '07zw_mobnbt.js', '07zzr_minecart.js'];
const MCL = loadEngine({ extra: EXTRA, dom: false });
MCL.Items.init({ items: readFileSync(join(A, 'items.bin')).toString('base64'), itemsBytes: rdj('items.meta.json').rawBytes });
MCL.DATA = Object.assign({}, MCL.DATA, { entities: rdj('entities.json') });
const { EntityList: EL, Use, Items } = MCL;
MCL.Entities.init(); MCL.Entities.attrs = MCL.DATA.entities.attrs;
MCL.World.init(1); MCL.Behave.init(MCL.World); EL.init(); MCL.Ai.init(); MCL.Spawn.init(); MCL.Breed.init(); if (MCL.Combat.init) MCL.Combat.init(); if (MCL.Effects.init) MCL.Effects.init();
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
if (MCL.MobNbt.init) MCL.MobNbt.init();
const { Inventory: Iv, States: S, World: W, CH, Player: P, BlockEntities: BE, Menu, Survival: Sv } = MCL;
BE.init();
for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
const FIELDS = ['axolotlVariant', 'axolotlGrowAge', 'axolotlHuntingCooldown', 'puffState', 'bucketData'];
const pick = (s) => JSON.stringify(FIELDS.map((f) => s && s[f]));
const make = (name) => Object.assign(Iv.stack(name, 1), name === 'axolotl_bucket'
  ? { axolotlVariant: 3, axolotlGrowAge: -12000, axolotlHuntingCooldown: 40, bucketData: { Health: 5, CustomName: 'Bob' } }
  : { puffState: 2, bucketData: { Health: 2 } });
Object.assign(P, { x: 0.5, y: 64, z: 0.5, slot: 0, inventory: Iv.create(), syncHotbar: () => {}, mode: 0 });
const items = () => EL.list.filter((e) => !e.removed && e.type === 'item');
const clear = () => { for (const e of EL.list.slice()) EL.remove(e); EL.list.length = 0; P.inventory = Iv.create(); };
// pick every item entity back up; returns the inventory stack of `name`
function collect(name) {
  for (const e of items()) { e.pickupDelay = 0; e.x = P.x; e.y = P.y; e.z = P.z; }
  P.pickupItems();
  return P.inventory.slots.find((s) => !Iv.isEmpty(s) && s.i === Items.of(name));
}
const PATHS = {
  drop(st) { Iv.setItem(P.inventory, 0, st); P.dropHeld(true); },
  menu(st) { Menu.drop({ drops: [] }, st, P); },
  death(st) { Iv.setItem(P.inventory, 5, st); P.health = 20; P.dead = false; Sv.die(P, 'generic'); },
  chest(st) {
    W.setBlock(2, 64, 0, S.stateOf('chest') | 0, true);
    BE.get(2, 64, 0).items[4] = st;
    W.setBlock(2, 64, 0, 0);
  },
  cart(st) {   // the record H.close writes for a chest cart, then the cart broken
    const e = EL.spawn('chest_minecart', 2, 64, 0, {});
    e.inventory = [{ item: Items.nameOf(st.i), count: 1, bucket: Iv.bucketOf(st) }];
    MCL.Minecart.dropItems(e, {});
    for (const x of EL.list.slice()) if (x.type === 'item' && x.item !== st.i && x.item !== Items.nameOf(st.i)) EL.remove(x);
  },
};
for (const name of ['axolotl_bucket', 'pufferfish_bucket']) {
  for (const [path, run] of Object.entries(PATHS)) {
    clear();
    const want = pick(make(name));
    run(make(name));
    const drops = items();
    ok(drops.length === 1, `${path} ${name}: one item entity, got ${drops.length}`);
    const got = collect(name);
    ok(got && pick(got) === want, `${path} ${name}: collected stack keeps the data, got ${pick(got)}`);
    clear(); run(make(name));
    for (const e of items()) delete e.bucket;
    breaks++; ok(pick(collect(name)) !== want, `${path} ${name}: anti-vacuity: an entity without bucket data must fail`);
  }
}
// save/load keeps it on the floor
clear(); PATHS.drop(make('axolotl_bucket'));
const rec = JSON.parse(JSON.stringify(MCL.MobNbt.serializeAll()));
clear(); MCL.MobNbt.restoreAll(rec);
ok(pick(collect('axolotl_bucket')) === pick(make('axolotl_bucket')), 'save/load: the floor item keeps the data');
if (fails.length) { console.log(fails.join('\n')); console.log(`dropbucketcheck: ${fails.length} FAIL, ${pass} pass`); process.exit(1); }
console.log(`dropbucketcheck: ${pass} assertions, ${breaks} breaks caught`);
