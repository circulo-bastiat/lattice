#!/usr/bin/env node
// cartpickcheck.mjs -- #13651 (AUDIT-B10-R14): HopperBlockEntity.getInventoryAt's entity branch picks
// `list.get(world.random.nextInt(list.size()))` -- one draw, even for a single candidate -- not the first entry.
import { loadEngine } from './loadsrc.mjs';
console.log('cartpickcheck -- #13651, hopper-cart / getInventoryAt random pick among overlapping inventory carts');

function scenarios(patch) {
  const f = []; let n = 0;
  const ok = (c, m) => { n++; if (!c) f.push(m); };
  const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js', '07f_redstone.js', '07k_goals.js', '07zzq_rail.js', '07zzr_minecart.js'], dom: false, patch });
  const Mc = M.Minecart;
  Mc.world = { getBlock: () => 0, setBlock: () => true, blockLightAt: () => 15 };
  let draws = 0, val = 0;
  const chest = (x) => { const c = { type: 'chest_minecart', x, y: 100, z: 0.5, removed: false, width: 0.98, height: 0.7, inventory: [] };
    c.inventory[0] = { item: 'stick', count: 2 }; return c; };
  const a = chest(0.5), b = chest(0.7);
  M.EntityList = { list: [a, b], remove() {}, random: () => { draws++; return val; } };
  val = 0.9; draws = 0;
  let r = Mc.getInventoryAt(0, 100, 0);
  ok(r && r.cart === b && draws === 1, 'getInventoryAt: draw 0.9 of 2 picks the second cart, 1 draw (got draws=' + draws + ')');
  val = 0.1; r = Mc.getInventoryAt(0, 100, 0);
  ok(r && r.cart === a, 'getInventoryAt: draw 0.1 picks the first cart');
  M.EntityList.list = [a];
  draws = 0; Mc.getInventoryAt(0, 100, 0);
  ok(draws === 1, 'single candidate still consumes one draw (' + draws + ')');
  // hopper cart one block below
  const h = { type: 'hopper_minecart', x: 0.5, y: 98.5, z: 0.5, removed: false, width: 0.98, height: 0.7, inventory: [] };
  M.EntityList.list = [h, a, b]; val = 0.9;
  a.inventory[0] = { item: 'stick', count: 2 }; b.inventory[0] = { item: 'stick', count: 2 };
  draws = 0; Mc.canOperate(h);
  ok(b.inventory[0].count === 1 && a.inventory[0].count === 2 && draws === 1, 'canOperate pulls from the randomly picked cart (b=' + b.inventory[0].count + ', draws=' + draws + ')');
  return { f, n };
}
const real = scenarios();
const fails = real.f; let breaks = 0;
const bf = scenarios((file, src) => file === '07zzr_minecart.js' ? src.split('Math.floor(rnd()() * cands.length)').join('0') : src);
if (bf.f.length) { breaks++; console.log('   ✓ break caught: pick reverted to first entry'); } else fails.push('anti-vacuity: reverting the pick went unnoticed');
if (fails.length) { console.log('FAIL'); fails.forEach((x) => console.log('  ' + x)); process.exit(1); }
console.log(`cartpickcheck: ${real.n} assertions, 0 failures, ${breaks} breaks caught`);
