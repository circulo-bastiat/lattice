#!/usr/bin/env node
// trunk12909check.mjs — #12909: GiantTrunkPlacer top layer is one log; MegaJungle uses int division and (int) truncation.
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const js = fs.readFileSync(path.join(root, 'src/04k_feat_trees.js'), 'utf8');
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const T = {
  topOne: t => /if \(i < h - 1\) \{ logAt\(T, x \+ 1, wy, z\)/.test(t),
  half: t => /i > \(h >> 1\);/.test(t),
  trunc: t => /bx = Math\.trunc\(/.test(t) && /bz = Math\.trunc\(/.test(t),
  horiz: t => /HX = \[0, 1, 0, -1\], HZ = \[-1, 0, 1, 0\]/.test(t) && !/DX\[d\]/.test(t.slice(t.indexOf("forking_trunk_placer"), t.indexOf("giant_trunk_placer"))),
  bend: t => /i \+ 1 >= top \+ r\.nextInt\(2\)/.test(t),
  fround: t => /Math\.fround/.test(t) && /Math\.trunc\(d5\)/.test(t),
  doak: t => /y: y \+ h - 1, z: pz, ro: 0, dbl: true/.test(t) && /y \+ h - k - 2/.test(t) && /var take = r\.nextInt\(3\) <= 0;/.test(t),
};
for (const k in T) ok(T[k](js), '04k lost ' + k);
const d = path.join(root, '.decomp/net/minecraft/world/gen/trunk/');
if (fs.existsSync(d + 'GiantTrunkPlacer.java')) {
  const G = fs.readFileSync(d + 'GiantTrunkPlacer.java', 'utf8');
  ok(/if \(\$\$8 < \$\$3 - 1\)/.test(G), '.decomp giant top layer changed');
  const M = fs.readFileSync(d + 'MegaJungleTrunkPlacer.java', 'utf8');
  const H = 'net/minecraft/world/gen/trunk/';
  const B = fs.readFileSync(d + 'BendingTrunkPlacer.java', 'utf8');
  ok(/\$\$11 \+ 1 >= \$\$7 \+ \$\$2\.nextInt\(2\)/.test(B), '.decomp bending changed');
  const D = fs.readFileSync(d + 'DarkOakTrunkPlacer.java', 'utf8');
  ok(/\$\$12 \+ \$\$3 - 1;/.test(D) && /\$\$16 - \$\$23 - 1/.test(D) && /\$\$2\.nextInt\(3\) <= 0/.test(D), '.decomp dark oak changed');
  ok(/Type\.field_11062\.random/.test(fs.readFileSync(d + 'ForkingTrunkPlacer.java', 'utf8')), '.decomp forking changed');
  ok(/\$\$7 > \$\$3 \/ 2/.test(M) && /\(int\)\(1\.5F/.test(M), '.decomp mega jungle changed');
}
{ const L = fs.readFileSync(d + 'LargeOakTrunkPlacer.java', 'utf8');
  ok(/0\.5F \+ \(float\)\$\$12 \* \$\$9/.test(L) && /\? \$\$11 : \(int\)\$\$25/.test(L), '.decomp large oak changed'); }
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
brk(!T.topOne(js.replace('if (i < h - 1)', 'if (true)')), 'top layer edit flagged');
brk(!T.trunc(js.replace('bx = Math.trunc(', 'bx = Math.floor(')), 'floor edit flagged');
brk(!T.horiz(js.replace('px += HX[d]; pz += HZ[d]; steps--; }', 'px += DX[d]; pz += DZ[d]; steps--; }')), 'forking DX edit flagged');
brk(!T.bend(js.replace('i + 1 >= top + r.nextInt(2)', 'i >= top')), 'bending edit flagged');
brk(!T.doak(js.replace('var take = r.nextInt(3) <= 0;', 'var take = true;')), 'dark oak edit flagged');
brk(!T.fround(js.replace('Math.trunc(d5)', 'Math.floor(d5)')), 'large oak trunc edit flagged');
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`${pass} ok, ${breaks} breaks caught, 0 failed`);
