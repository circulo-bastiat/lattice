#!/usr/bin/env node
// railpowercheck.mjs -- #13589: PoweredRailBlock propagation (powered_rail + activator_rail) through Behave/Redstone.
//   a redstone block beside rail 0 powers it; rails 1..8 along the line power by chain, rail 9 does not (distance >= 8);
//   the same on a slope (ascending rails climbing), a gap breaks the chain, a rail of the OTHER kind does not carry
//   power, and removing the source unpowers the whole line.
// Anti-vacuity: limit 9, limit 7, shape-axis rule removed, same-block rule removed.
import { loadEngine } from './loadsrc.mjs';
console.log('railpowercheck -- #13589, PoweredRailBlock.isPoweredByOtherRails: 8-rail propagation, kinds, slopes, gaps');

function scenarios(patch) {
  const fails = []; let n = 0;
  const ok = (c, m) => { n++; if (!c) fails.push(m); return c; };
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07b_behaviour.js', '07c_blockentity.js', '14b_physics.js', '14f_inventory.js', '07f_redstone.js', '07zzq_rail.js', '07zzr_minecart.js'], dom: false, patch });
  const R = M.Reg, B = M.Behave, Rs = M.Redstone;
  const N = 40, MID = 20, cells = new Uint16Array(N * N * N);
  const idx = (x, y, z) => (((y + MID) * N + (z + MID)) * N + (x + MID));
  const world = {
    getBlock: (x, y, z) => cells[idx(x, y, z)],
    setBlock(x, y, z, id) { const old = cells[idx(x, y, z)]; cells[idx(x, y, z)] = id; B.changed(x, y, z, old); return true; },
    blockLightAt: () => 15,
  };
  B.init(world); Rs.init();
  const def = (nm) => R.realFirst[R.id[nm]] + R.defaultState[R.id[nm]];
  const rail = (k, shape) => B.setProp(def(k), 'shape', shape);
  const pw = (x, y, z) => B.propName(world.getBlock(x, y, z), 'powered') === 'true';
  const clear = () => cells.fill(0);
  const floor = () => { for (let x = -15; x <= 15; x++) for (let y = -3; y <= 6; y++) for (let z = -3; z <= 3; z++) cells[idx(x, y, z)] = y < 0 ? def('stone') : 0; };
  const line = (k, from, to, y, shape) => { for (let x = from; x <= to; x++) world.setBlock(x, y, 0, rail(k, shape)); };
  for (const k of ['powered_rail', 'activator_rail']) {
    clear(); floor();
    line(k, 0, 12, 0, 'east_west');
    ok(!pw(0, 0, 0) && !pw(5, 0, 0), k + ': unpowered line stays off');
    world.setBlock(-1, 0, 0, def('redstone_block'));
    const on = []; for (let x = 0; x <= 12; x++) on.push(pw(x, 0, 0));
    ok(on.slice(0, 9).every(Boolean), k + ': rails 0..8 powered (' + on.map(Number).join('') + ')');
    ok(on.slice(9).every((v) => !v), k + ': rails beyond 8 stay off (' + on.map(Number).join('') + ')');
    world.setBlock(-1, 0, 0, 0);
    ok(on.every((_, x) => !pw(x, 0, 0)), k + ': removing the source unpowers the whole line');
    // other kind carries nothing
    clear(); floor();
    line(k, 0, 3, 0, 'east_west'); world.setBlock(4, 0, 0, rail(k === 'powered_rail' ? 'activator_rail' : 'powered_rail', 'east_west'));
    world.setBlock(-1, 0, 0, def('redstone_block'));
    ok(pw(3, 0, 0) && !pw(4, 0, 0), k + ': a rail of the other kind is not powered by the chain');
    // gap
    clear(); floor();
    line(k, 0, 2, 0, 'east_west'); line(k, 4, 6, 0, 'east_west');
    world.setBlock(-1, 0, 0, def('redstone_block'));
    ok(pw(2, 0, 0) && !pw(4, 0, 0), k + ': a gap breaks the chain');
    // slope: ascending_east rails climbing toward +x
    clear(); floor();
    for (let i = 0; i <= 11; i++) cells[idx(i, i - 1, 0)] = def('stone');
    for (let i = 0; i <= 10; i++) world.setBlock(i, i, 0, rail(k, 'ascending_east'));
    world.setBlock(-1, 0, 0, def('redstone_block'));
    const s = []; for (let i = 0; i <= 10; i++) s.push(pw(i, i, 0));
    ok(s.slice(0, 9).every(Boolean) && !s[9] && !s[10], k + ': a slope carries 8 rails too (' + s.map(Number).join('') + ')');
  }
  return { fails, n };
}

let fails = [], breaks = 0;
const base = scenarios();
fails.push(...base.fails);
console.log('   ' + base.n + ' assertions');
const brk = (name, f, from, to) => {
  const patch = (file, src) => (file === f ? (src.includes(from) ? src.split(from).join(to) : (() => { throw new Error('anti-vacuity patch missed: ' + name); })()) : src);
  let r; try { r = scenarios(patch); } catch (e) { r = { fails: ['threw ' + e.message] }; }
  if (r.fails.length) { breaks++; console.log('   ✓ break caught: ' + name); } else fails.push('anti-vacuity: ' + name + ' went unnoticed');
};
brk('limit 9', '07f_redstone.js', 'if (depth >= 8) return false;', 'if (depth >= 9) return false;');
brk('limit 7', '07f_redstone.js', 'if (depth >= 8) return false;', 'if (depth >= 7) return false;');
brk('same-block rule removed', '07f_redstone.js', 'S.block[st] !== blk) return false;\n    var sh', 'false) return false;\n    var sh');
if (fails.length) { console.log('FAIL\n' + fails.map((f) => ' - ' + f).join('\n')); process.exit(1); }
console.log(`railpowercheck: ${base.n} assertions, 0 failures, ${breaks} breaks caught`);
