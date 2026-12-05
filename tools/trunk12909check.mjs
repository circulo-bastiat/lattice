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
};
for (const k in T) ok(T[k](js), '04k lost ' + k);
const d = path.join(root, '.decomp/net/minecraft/world/gen/trunk/');
if (fs.existsSync(d + 'GiantTrunkPlacer.java')) {
  const G = fs.readFileSync(d + 'GiantTrunkPlacer.java', 'utf8');
  ok(/if \(\$\$8 < \$\$3 - 1\)/.test(G), '.decomp giant top layer changed');
  const M = fs.readFileSync(d + 'MegaJungleTrunkPlacer.java', 'utf8');
  ok(/\$\$7 > \$\$3 \/ 2/.test(M) && /\(int\)\(1\.5F/.test(M), '.decomp mega jungle changed');
}
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
brk(!T.topOne(js.replace('if (i < h - 1)', 'if (true)')), 'top layer edit flagged');
brk(!T.trunc(js.replace('bx = Math.trunc(', 'bx = Math.floor(')), 'floor edit flagged');
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`trunk12909check: ${pass} assertions · ${breaks} breaks caught`);
