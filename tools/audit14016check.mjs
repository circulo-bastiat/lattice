#!/usr/bin/env node
// audit14016check.mjs — #14016: 07_world.js (601-end) vs .decomp WorldBorder: contains(BlockPos) and the floor/ceil border shape.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => readFileSync(join(ROOT, 'src', f), 'utf8');
function load(mut) {
  const src = read('07_world.js');
  if (mut && mut(src) === src) throw new Error('break is a no-op (not found)');
  const NS = {}; globalThis.MCL = NS; NS.Survive = {};
  for (const f of ['00_ns.js', '01_util.js', '01b_inflate.js', '02_blocks.js', '02b_registry.js', '02c_states.js', '03_section.js', '05_mesher.js', '07_world.js'])
    new Function('MCL', mut && f === '07_world.js' ? mut(read(f)) : read(f))(NS);
  return NS.World;
}
function run(W) {
  const f = [];
  W.border.setSize(5); W.border.centerX = 0; W.border.centerZ = 0;   // west -2.5, east 2.5
  // BlockPos: x+1 > west && x < east  => x in -3..2
  if (!W.border.contains(-3, 0)) f.push('block -3 straddles west -2.5: inside in vanilla');
  if (W.border.contains(-4, 0)) f.push('block -4 outside');
  if (W.border.contains(3, 0)) f.push('block 3 outside');
  if (!W.border.contains(0, -3) || W.border.contains(0, 3)) f.push('z axis');
  // double overload is strict
  if (W.border.contains(-2.5, 0, 0)) f.push('double on west edge is outside (strict)');
  // shape: cuboid(floor(west), ceil(east)); a box of half width 0.3 at -2.9 is inside the free area, may move to -3+0.3
  const d = W.border.clipAxis(0, 0.3, -10, 0);
  if (Math.abs(d - (-3 + 0.3)) > 1e-9) f.push('clip west ' + d);
  const e = W.border.clipAxis(0, 0.3, 10, 0);
  if (Math.abs(e - (3 - 0.3)) > 1e-9) f.push('clip east ' + e);
  return f;
}
const f0 = run(load()); if (f0.length) { console.log('FAIL\n' + f0.join('\n')); process.exit(1); }
let caught = 0;
const brk = (m) => { const b = run(load(m)); if (b.length) { caught++; console.log('✓ break caught'); } };
brk((s) => s.replace('x + 1 > WB.west()', 'x >= WB.west()'));
brk((s) => s.replace('Math.floor(axis === 0 ? WB.west() : WB.north())', '(axis === 0 ? WB.west() : WB.north())'));
brk((s) => s.replace('Math.ceil(axis === 0 ? WB.east() : WB.south())', '(axis === 0 ? WB.east() : WB.south())'));
brk((s) => s.replace('return x > WB.west() - margin', 'return x >= WB.west() - margin'));
console.log(` assertions passed .. 6\n ${caught} breaks caught`);
if (caught < 4) process.exit(1);
