#!/usr/bin/env node
// dispensebucketcheck.mjs — #14656: a dispenser emptying a fish/axolotl bucket restores the stack's entity data
// (Bucketable.copyDataFromNbt / AxolotlEntity "Age", "HuntingCooldown"), captured by the real Use path.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const A = join(MCLITE_ROOT, 'assets'), rdj = (f) => JSON.parse(readFileSync(join(A, f), 'utf8'));
const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js', '07d_mining.js', '07e_loot.js', '07h_entities.js',
  '07y_equip.js', '14b_physics.js', '14c_raycast.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '14d_survival.js',
  '14f_inventory.js', '14j_combat.js', '14l_use.js', '07za_explosion.js', '07z_potion.js', '07m_breed.js', '07zh_rabbit.js',
  '07zj_fox.js', '07zj_goat.js', '07zl_panda.js', '07q_effects.js', '07zm_axolotl.js', '07zj_fish.js'];
const MCL = loadEngine({ extra: EXTRA, dom: false });
MCL.Items.init({ items: readFileSync(join(A, 'items.bin')).toString('base64'), itemsBytes: rdj('items.meta.json').rawBytes });
MCL.DATA = Object.assign({}, MCL.DATA, { entities: rdj('entities.json') });
const { EntityList: EL, Use, Items, Inventory: Iv, States: S, World: W, CH, BlockEntities: BE } = MCL;
MCL.Entities.init(); MCL.Entities.attrs = MCL.DATA.entities.attrs;
W.init(1); MCL.Behave.init(W); BE.init(W); EL.init(); MCL.Ai.init(); MCL.Spawn.init(); MCL.Breed.init();
if (MCL.Combat.init) MCL.Combat.init(); if (MCL.Effects.init) MCL.Effects.init(); if (Use.init) Use.init(W);
for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };

function run(strip) {
  W.setBlock(2, 64, 0, 0);
  const e = EL.spawn('axolotl', 1, 64, 0, {});
  MCL.Breed.setAge(e, -20000);
  e.health = 3; e.customName = 'Bob'; e.huntingCooldown = 500;
  const inv = Iv.create(), st = { i: Items.of('water_bucket'), n: 1 };
  Iv.setItem(inv, 0, st);
  Use.entityUse({ x: 0, y: 64, z: 0, inventory: inv, slot: 0, instabuild: false }, e, st);
  const held = Iv.getItem(inv, 0);
  const moved = Iv.split(Iv.copy(held), 1);              // the screen moves stacks with copy / split
  if (strip) { delete moved.bucketData; delete moved.axolotlGrowAge; delete moved.axolotlHuntingCooldown; }
  const d = { x: 4, y: 64, z: 0, items: [moved, null, null, null, null, null, null, null, null] };
  const n = EL.list.length;
  const done = BE.dispenseBucket(d, 0, 'axolotl_bucket', 5, () => 0.5);   // face 5 = +x
  return { done, d, rel: EL.list.length > n ? EL.list[EL.list.length - 1] : null };
}
const r = run(false), a = r.rel;
ok(r.done === true && Items.nameOf(r.d.items[0].i) === 'bucket', 'dispenser empties the bucket');
ok(a && a.type === 'axolotl' && a.fromBucket === true, 'an axolotl is released');
ok(a && a.customName === 'Bob', 'name survives');
ok(a && a.health === 3, 'health survives: ' + (a && a.health));
ok(a && a.growAge === -20000 && a.isBaby, 'baby age survives: ' + (a && a.growAge));
ok(a && a.huntingCooldown === 500, 'hunting cooldown survives: ' + (a && a.huntingCooldown));
const b = run(true).rel;
for (const [k, want] of [['customName', 'Bob'], ['health', 3], ['growAge', -20000], ['huntingCooldown', 500]]) {
  if (b && b[k] !== want) breaks++; else fails.push('anti-vacuity: ' + k + ' survived a stripped stack');
}
for (const f of fails) console.log('  FAIL ' + f);
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
