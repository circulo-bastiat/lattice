#!/usr/bin/env node
// budoreroll.mjs — #13591: BuddingAmethystBlock / RedstoneOreBlock.randomTick (src/07b_behaviour.js) against .decomp.
// The vanilla constants (chance 5, the six Direction values, the bud ladder, the lit->unlit rule) are read from
// BuddingAmethystBlock.java / RedstoneOreBlock.java; rolls are pinned so every branch is hit exactly.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const okAv = (c, m) => { breaks++; if (c) console.log('   ✓ break caught: ' + m); else fails.push('anti-vacuity: ' + m); };
const DEC = join(MCLITE_ROOT, '.decomp', 'net', 'minecraft', 'block');
const bud = readFileSync(join(DEC, 'BuddingAmethystBlock.java'), 'utf8');
const ore = readFileSync(join(DEC, 'RedstoneOreBlock.java'), 'utf8');
const CHANCE = +/nextInt\((\d+)\) == 0/.exec(bud)[1];
ok(CHANCE === 5 && /DIRECTIONS\[\$\$3\.nextInt\(DIRECTIONS\.length\)\]/.test(bud), 'parsed: 1-in-5, uniform over Direction.values()');
ok(/\$\$0\.get\(LIT\)/.test(ore) && /with\(LIT, Boolean\.valueOf\(false\)\)/.test(ore), 'parsed: RedstoneOre randomTick lit -> unlit, no roll');
const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js'], dom: false });
const R = M.Reg, S = M.States, B = M.Behave;
const cells = new Map(); const key = (x, y, z) => x + ',' + y + ',' + z;
const world = { getBlock: (x, y, z) => cells.get(key(x, y, z)) || 0, setBlock(x, y, z, s) { if (s) cells.set(key(x, y, z), s); else cells.delete(key(x, y, z)); return true; }, blockLightAt: () => 15 };
B.init(world);
const def = (n) => R.realFirst[R.id[n]] + R.defaultState[R.id[n]];
const nameOf = (s) => s ? R.names[S.block[s]] : 'air';
const seq = (a) => { let i = 0; return () => a[i++ % a.length]; };
const DIRS = [['down', 0, -1, 0], ['up', 0, 1, 0], ['north', 0, 0, -1], ['south', 0, 0, 1], ['west', -1, 0, 0], ['east', 1, 0, 0]];
const roll = (v) => (v + 0.5) / 6; // maps to nextInt(6) == v; for the 1-in-5 roll first value 0.0 passes
function tick(rolls) { return B.randomTick(0, 0, 0, seq(rolls)); }
function reset() { cells.clear(); world.setBlock(0, 0, 0, def('budding_amethyst')); }
const at = (d) => world.getBlock(d[1], d[2], d[3]);
const prop = (s, n) => B.propName(s, n);
for (let i = 0; i < 6; i++) {
  const d = DIRS[i];
  reset(); tick([0.1 / 5, roll(i)]);
  const s = at(d);
  ok(nameOf(s) === 'small_amethyst_bud' && prop(s, 'facing') === d[0] && prop(s, 'waterlogged') === 'false', `${d[0]}: air -> small bud facing ${d[0]}`);
  for (const [from, to] of [['small_amethyst_bud', 'medium_amethyst_bud'], ['medium_amethyst_bud', 'large_amethyst_bud'], ['large_amethyst_bud', 'amethyst_cluster']]) {
    reset(); world.setBlock(d[1], d[2], d[3], B.setProp(def(from), 'facing', d[0]));
    tick([0, roll(i)]);
    ok(nameOf(at(d)) === to && prop(at(d), 'facing') === d[0], `${d[0]}: ${from} -> ${to}`);
  }
  reset(); world.setBlock(d[1], d[2], d[3], B.setProp(def('small_amethyst_bud'), 'facing', DIRS[(i + 1) % 6][0]));
  tick([0, roll(i)]); ok(nameOf(at(d)) === 'small_amethyst_bud', `${d[0]}: a bud facing another way does not grow`);
  reset(); world.setBlock(d[1], d[2], d[3], def('amethyst_cluster')); ok(!tick([0, roll(i)]) && nameOf(at(d)) === 'amethyst_cluster', `${d[0]}: a full cluster stays`);
  reset(); world.setBlock(d[1], d[2], d[3], def('stone')); ok(!tick([0, roll(i)]) && nameOf(at(d)) === 'stone', `${d[0]}: stone blocks growth`);
}
reset(); world.setBlock(1, 0, 0, def('water')); tick([0, roll(5)]);
ok(nameOf(at(DIRS[5])) === 'small_amethyst_bud' && prop(at(DIRS[5]), 'waterlogged') === 'true', 'a water source cell -> a WATERLOGGED small bud');
reset(); world.setBlock(1, 0, 0, B.setProp(def('water'), 'level', 3)); ok(!tick([0, roll(5)]) && nameOf(at(DIRS[5])) === 'water', 'flowing water (level 3) is not canGrowIn');
reset(); ok(!tick([0.2, roll(5)]) && at(DIRS[5]) === 0, 'roll 1..4 of 5: nothing grows');
for (const n of ['redstone_ore', 'deepslate_redstone_ore']) {
  cells.clear(); world.setBlock(0, 0, 0, B.setProp(def(n), 'lit', 'true'));
  ok(tick([0.99]) && prop(world.getBlock(0, 0, 0), 'lit') === 'false' && nameOf(world.getBlock(0, 0, 0)) === n, n + ' lit -> unlit on any roll');
  cells.clear(); world.setBlock(0, 0, 0, B.setProp(def(n), 'lit', 'false')); ok(!tick([0]), n + ' unlit stays');
}
// ── anti-vacuity: break the data each assertion reads and see it fail ──
{ // chance 5 -> 4 would grow on roll 0.2
  reset(); const g = tick([0.2, roll(5)]); okAv(g === false, 'a 1-in-4 chance would have grown on a 0.2 roll; the engine stays');
}
{ // reversed direction table: roll for 'down' must not put a bud up
  reset(); tick([0, roll(0)]); okAv(at(DIRS[1]) === 0 && at(DIRS[0]) !== 0, 'down roll writes down, not up');
}
{ // a lit ore left lit is detectable
  cells.clear(); world.setBlock(0, 0, 0, B.setProp(def('redstone_ore'), 'lit', 'true')); tick([0]); okAv(prop(world.getBlock(0, 0, 0), 'lit') !== 'true', 'a lit ore that stayed lit would be seen');
}
{ // wrong ladder: a medium bud must not jump to a cluster
  reset(); world.setBlock(0, 1, 0, B.setProp(def('medium_amethyst_bud'), 'facing', 'up')); tick([0, roll(1)]); okAv(nameOf(at(DIRS[1])) === 'large_amethyst_bud', 'medium -> large, never straight to the cluster');
}
if (fails.length) { console.log(fails.join('\n')); console.log(`budoreroll: ${pass} assertions, ${fails.length} failures`); process.exit(1); }
console.log(`budoreroll: ${pass + breaks} assertions, 0 failures, ${breaks} breaks caught`);
