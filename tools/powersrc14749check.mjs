#!/usr/bin/env node
// powersrc14749check.mjs -- #14749: .decomp fixes for the small power sources.
//   DaylightDetector/Target/SculkSensor have no strong power; TripwireBlock connects to string and facing hooks
//   (shouldConnectTo); TripwireBlock.onBreak with shears disarms first; DaylightDetectorBlock.onUse updates at once.
// Anti-vacuity: each fix removed from the source.
import { loadEngine } from './loadsrc.mjs';

console.log('powersrc14749check -- strong power, tripwire connections, shears disarm, detector use');

function scenarios(patch) {
  const fails = []; let n = 0;
  const ok = (c, m) => { n++; if (!c) fails.push(m); };
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07b_behaviour.js', '07c_blockentity.js', '14b_physics.js', '14f_inventory.js', '07f_redstone.js', '14_player.js', '14l_use.js'], dom: false, patch });
  const R = M.Reg, B = M.Behave, Rs = M.Redstone, U = M.Use, P = M.Player;
  const cells = new Map(), key = (x, y, z) => x + ',' + y + ',' + z, writes = [];
  const world = {
    getBlock: (x, y, z) => cells.get(key(x, y, z)) || 0,
    setBlock(x, y, z, id) { const old = world.getBlock(x, y, z); writes.push(id); cells.set(key(x, y, z), id); B.changed(x, y, z, old); return true; },
    getLight: () => 15 << 4, blockLightAt: () => 15, canPlayerModifyAt: () => true,
  };
  M.World = world;
  B.init(world); Rs.init(); U.init(world);
  M.EntityList = { list: [] };
  const def = (nm) => R.realFirst[R.id[nm]] + R.defaultState[R.id[nm]];
  const prop = (st, k) => B.propName(st, k);
  const put = (x, y, z, st) => world.setBlock(x, y, z, st);

  // 1. strong power
  for (const [nm, k, v] of [['daylight_detector', 'power', 15], ['target', 'power', 15], ['sculk_sensor', 'power', 15]]) {
    const st = B.setProp(def(nm), k, v);
    for (let d = 0; d < 6; d++) ok(Rs.directSignal(st, d, 0, 0, 0) === 0, nm + ' strong power dir ' + d);
    ok(Rs.signal(st, Rs.UP, 0, 0, 0) === 15, nm + ' still gives weak power');
  }
  ok(Rs.directSignal(B.setProp(def('stone_pressure_plate'), 'powered', true), Rs.UP, 0, 0, 0) === 15, 'plate keeps strong power down');

  // 2. tripwire connections: hook(east) - string - string - hook(west) on the x axis
  put(0, 0, 0, B.setProp(def('tripwire_hook'), 'facing', 'east'));
  put(3, 0, 0, B.setProp(def('tripwire_hook'), 'facing', 'west'));
  for (const x of [1, 2]) put(x, 0, 0, B.place(def('tripwire'), x, 0, 0));
  for (const x of [1, 2]) {
    const st = world.getBlock(x, 0, 0);
    ok(prop(st, 'east') === 'true' && prop(st, 'west') === 'true', 'string ' + x + ' connects east and west');
    ok(prop(st, 'north') === 'false' && prop(st, 'south') === 'false', 'string ' + x + ' not north/south');
  }
  // a hook facing the wrong way does not connect
  put(1, 0, 1, B.setProp(def('tripwire_hook'), 'facing', 'east'));
  ok(prop(world.getBlock(1, 0, 0), 'south') === 'false', 'sideways hook does not connect');
  put(1, 0, 1, 0);

  // 3. shears break a string: DISARMED is written before the removal, hooks do not power
  const breakWith = (held) => {
    P.hasTarget = true; P.tx = 1; P.ty = 0; P.tz = 0; P.instabuild = true;
    P.breakRestricted = () => false; P.retarget = () => {}; P.heldItem = () => null; P.heldItemName = () => held; P.bannerTagAt = () => null;
    U.damage = () => {};
    let powered = false; writes.length = 0;
    const real = world.setBlock;
    world.setBlock = function (x, y, z, id) { const r = real.call(world, x, y, z, id); if (prop(world.getBlock(0, 0, 0), 'powered') === 'true') powered = true; return r; };
    P.breakBlock();
    world.setBlock = real;
    return powered || prop(world.getBlock(0, 0, 0), 'powered') === 'true';
  };
  ok(prop(world.getBlock(0, 0, 0), 'attached') === 'true', 'hooks attached before the break');
  ok(!breakWith('shears'), 'shears: hook never powers');
  put(1, 0, 0, B.place(def('tripwire'), 1, 0, 0));
  ok(breakWith(''), 'bare hand: breaking the string pulses the hook');

  // 4. using a daylight detector recomputes its power immediately
  M.Sky = undefined;
  put(10, 0, 0, def('daylight_detector'));
  Rs.updateDaylightDetector(10, 0, 0);
  U.blockUse({ mayBuild: true, inventory: [] }, 10, 0, 0, world.getBlock(10, 0, 0), null);
  const st = world.getBlock(10, 0, 0);
  const want = Rs.daylightSignal(15, true, 0, 0, 0);
  ok(prop(st, 'inverted') === 'true' && +prop(st, 'power') === want, 'inverted detector power ' + prop(st, 'power') + ' want ' + want);
  return { fails, n };
}

let fails = [], breaks = 0;
const base = scenarios();
fails.push(...base.fails);
console.log('   ' + base.n + ' assertions');
const brk = (name, f, from) => {
  const patch = (file, src) => (file === f ? (src.includes(from) ? src.split(from).join('') : (() => { throw new Error('anti-vacuity patch missed: ' + name); })()) : src);
  let r; try { r = scenarios(patch); } catch (e) { r = { fails: ['threw ' + e.message] }; }
  if (r.fails.length) { breaks++; console.log('   ✓ break caught: ' + name); } else fails.push('anti-vacuity: ' + name + ' went unnoticed');
};
brk('strong power gate', '07f_redstone.js', 'if (b === R.id.daylight_detector || b === R.id.target || b === R.id.sculk_sensor) return 0;');
brk('tripwire shape', '07b_behaviour.js', 'if (S.block[state] === R.id.tripwire) return tripwireShape(state, x, y, z);');
brk('shears disarm', '14_player.js', "NS.World.setBlock(P.tx, P.ty, P.tz, NS.Behave.setProp(id, 'disarmed', true));");
brk('detector use update', '14l_use.js', 'if (NS.Redstone && NS.Redstone.ready) NS.Redstone.updateDaylightDetector(x, y, z);   // onUse');
if (fails.length) { console.log('FAIL\n' + fails.map((f) => ' - ' + f).join('\n')); process.exit(1); }
console.log(`powersrc14749check: ${base.n} assertions, 0 failures, ${breaks} breaks caught`);
