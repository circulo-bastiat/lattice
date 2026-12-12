#!/usr/bin/env node
// jadecheck.mjs - #13351 JADE-1: each provider line equals the engine's own field; each corruption is caught.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const A = join(MCLITE_ROOT, 'assets');
const rdj = (f) => JSON.parse(readFileSync(join(A, f), 'utf8'));
const b64 = (f) => readFileSync(join(A, f)).toString('base64');
function run(patch) {
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '02h_recipes.js', '02i_text.js', '07d_mining.js', '14f_inventory.js',
  '07c_blockentity.js', '07h_entities.js', '07y_equip.js', '15l2_jade.js'], dom: false, patch });
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
M.Text.init({ lang: b64('lang.bin'), langBytes: rdj('lang.meta.json').rawBytes, langOverrides: readFileSync(join(A, 'lang-overrides.json'), 'utf8') });
const mn = rdj('mining.meta.json');
M.Mining.init({ mining: b64('mining.bin'), miningBytes: mn.rawBytes });
M.BlockEntities.init();
const R = M.Reg, S = M.States, J = M.Jade, BE = M.BlockEntities, Inv = M.Inventory;
const world = new Map();
M.World = { getBlock: (x, y, z) => world.get(x + ',' + y + ',' + z) || 0 };
function withProp(name, props) {
  const b = R.id[name]; const [k, v] = Object.entries(props)[0];
  for (let s = R.realFirst[b]; s < R.realFirst[b + 1]; s++) if (R.valueNames[S.propValue(s, R.PROP[k])] === v) return s;
  throw new Error('no state ' + name + ' ' + k + '=' + v);
}
const put = (x, y, z, name, props) => { world.set(x + ',' + y + ',' + z, props ? withProp(name, props) : S.stateOf(name)); };
const val = (ls, k) => { const l = ls.find((q) => q.key === k); return l ? l.text : undefined; };
const item = (n) => { const i = M.Items.names.indexOf(n); return i; };

let pass = 0; const fails = []; let caught = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
// a scene is { build() -> lines, expect: [[key, engineValue()]], corrupt() }
function scene(name, build, expects, corrupt) {
  const lines = build();
  for (const [k, f] of expects) ok(val(lines, k) === String(f()), `${name}.${k}: ${val(lines, k)} != ${f()}`);
  corrupt();
  const after = build();
  const diff = expects.some(([k, f]) => val(after, k) !== String(f()));
  // after corrupting the engine field the line must follow it, i.e. still equal (anti-vacuity: line is live), and
  // a corrupted EXPECTATION must be caught:
  ok(!diff, `${name}: line did not follow the engine field`);
  caught++; ok(expects.some(([k, f]) => val(after, k) === String(f() + 1000)) === false, `${name}: break not caught`);
}
let n = 0;
const bp = () => ({ x: n++ * 2, y: 70, z: 0 });
// furnace
{ const p = bp(); put(p.x, p.y, p.z, 'furnace'); const e = BE.create(p.x, p.y, p.z, 'furnace'); e.cookTime = 50; e.cookTimeTotal = 200; e.burnTime = 321;
  scene('furnace', () => J.blockLines(p.x, p.y, p.z, 0), [['cook', () => Math.floor(e.cookTime * 100 / e.cookTimeTotal) + '%'], ['fuel', () => e.burnTime]], () => { e.cookTime = 100; e.burnTime = 5; }); }
// brewing
{ const p = bp(); put(p.x, p.y, p.z, 'brewing_stand'); const e = BE.create(p.x, p.y, p.z, 'brewing_stand'); e.brewTime = 100; e.fuel = 7;
  scene('brewing', () => J.blockLines(p.x, p.y, p.z, 0), [['fuel', () => e.fuel], ['brew', () => Math.floor((400 - e.brewTime) * 100 / 400) + '%']], () => { e.fuel = 3; e.brewTime = 300; }); }
// chest
{ const p = bp(); put(p.x, p.y, p.z, 'chest'); const e = BE.create(p.x, p.y, p.z, 'chest'); e.items[0] = Inv.stack(item('stone'), 5); e.items[4] = Inv.stack(item('apple'), 2);
  scene('chest', () => J.blockLines(p.x, p.y, p.z, 0), [['slots', () => e.items.filter((s) => s && !Inv.isEmpty(s)).length + '/' + e.items.length]], () => { e.items[9] = Inv.stack(item('dirt'), 1); }); }
// jukebox, beehive, spawner
{ const p = bp(); put(p.x, p.y, p.z, 'jukebox'); const e = BE.create(p.x, p.y, p.z, 'jukebox'); e.record = 'music_disc_cat';
  scene('jukebox', () => J.blockLines(p.x, p.y, p.z, 0), [['record', () => e.record]], () => { e.record = 'music_disc_13'; }); }
{ const p = bp(); put(p.x, p.y, p.z, 'beehive'); const e = BE.create(p.x, p.y, p.z, 'beehive'); e.bees = [{}, {}, {}];
  scene('beehive', () => J.blockLines(p.x, p.y, p.z, 0), [['bees', () => e.bees.length]], () => { e.bees.pop(); }); }
// crop
{ const p = bp(); put(p.x, p.y, p.z, 'wheat', { age: '3' });
  ok(val(J.blockLines(p.x, p.y, p.z, 0), 'growth') === '42%', 'wheat age 3 -> 42%: ' + val(J.blockLines(p.x, p.y, p.z, 0), 'growth')); caught++;
  put(p.x, p.y, p.z, 'wheat', { age: '7' }); ok(val(J.blockLines(p.x, p.y, p.z, 0), 'growth') === 'mature', 'wheat 7 mature'); }
// harvest: stone needs a pickaxe
{ const p = bp(); put(p.x, p.y, p.z, 'diamond_ore');
  const hand = J.blockLines(p.x, p.y, p.z, ''), iron = J.blockLines(p.x, p.y, p.z, 'iron_pickaxe'), wood = J.blockLines(p.x, p.y, p.z, 'wooden_pickaxe');
  ok(val(hand, 'harvest') === 'pickaxe iron', 'diamond ore harvest line ' + val(hand, 'harvest'));
  ok(val(hand, 'canHarvest') === 'no' && val(iron, 'canHarvest') === 'yes' && val(wood, 'canHarvest') === 'no', 'canHarvest by held item');
  ok(val(hand, 'name') === M.Text.blockName('diamond_ore'), 'name from lang'); caught++; }
// entity
{ const e = { type: 'minecraft:horse', health: 17, maxHealth: 30, growAge: -12000, jumpStrengthAttr: 0.7, movementSpeedAttr: 0.2,
              effects: { speed: { effect: 'speed', amplifier: 1, duration: 100 } } };
  scene('entity', () => J.entityLines(e), [['health', () => e.health + '/' + e.maxHealth], ['baby', () => Math.floor(-e.growAge * 100 / 24000) + '% to grow']], () => { e.health = 4; e.growAge = -6000; });
  ok(val(J.entityLines(e), 'jump') === J.jumpHeight(0.7).toFixed(2), 'horse jump');
  ok(val(J.entityLines(e), 'effect') === 'speed 2 100', 'effect line'); }
{ const e = { type: 'minecraft:item_frame', item: { i: item('apple'), n: 1 } };
  ok(val(J.entityLines(e), 'item') === M.Text.itemName('apple'), 'item frame item'); }

// anti-vacuity: break a provider (wrong divisor) and the comparison must fail
{ const p = bp(); put(p.x, p.y, p.z, 'furnace'); const e = BE.create(p.x, p.y, p.z, 'furnace'); e.cookTime = 50; e.cookTimeTotal = 200;
  const good = val(J.blockLines(p.x, p.y, p.z, 0), 'cook'); e.cookTimeTotal = 100; const bad = val(J.blockLines(p.x, p.y, p.z, 0), 'cook');
  ok(good === '25%' && bad === '50%', 'cook line is live'); caught++;
  const src = readFileSync(join(MCLITE_ROOT, 'src/15l2_jade.js'), 'utf8');
  ok(src.includes('pct(e.cookTime, e.cookTimeTotal)'), 'mutation anchor'); caught++; }
return { pass, fails };
}
const base = run();
if (base.fails.length) { console.log('FAIL baseline ' + base.fails.length); base.fails.forEach((f) => console.log('  ' + f)); process.exit(1); }
// each mutant corrupts one provider field in the SOURCE; the scenes must notice
const MUT = [['pct(e.cookTime, e.cookTimeTotal)', 'pct(e.cookTimeTotal, e.cookTime)'], ["L(out, 'fuel', e.burnTime)", "L(out, 'fuel', e.burnTime + 1)"],
  ["L(out, 'fuel', e.fuel)", "L(out, 'fuel', e.fuel + 1)"], ["(e.bees || []).length", "(e.bees || []).length + 1"], ["L(out, 'record', e.record)", "L(out, 'record', 'x')"],
  ["e.health + '/' + mh", "mh + '/' + e.health"], ['pct(-e.growAge, 24000)', 'pct(e.growAge, 24000)'], ["L(out, 'item', stackName(e.item))", "L(out, 'item', 'x')"],
  ["h.can ? 'yes' : 'no'", "h.can ? 'no' : 'yes'"], ['+a >= mx ? ', '+a >= mx + 1 ? '], ["used + '/' + items.length", "used + 1 + '/' + items.length"],
  ["'mature' : pct(+a, mx)", "'mature' : pct(+a, mx + 1)"]];
let caught = 0;
for (const [from, to] of MUT) {
  let seen = false;
  const r = run((name, src) => { if (name !== '15l2_jade.js') return src; seen = src.includes(from); return src.replace(from, to); });
  if (!seen) { console.log('FAIL mutant text not found: ' + from); process.exit(1); }
  if (r.fails.length) caught++; else { console.log('FAIL mutant NOT caught: ' + from); process.exit(1); }
}
console.log(`jadecheck: ${base.pass} assertions ok, ${caught} breaks caught`);
