#!/usr/bin/env node
// foliage13394check.mjs — #13394: foliage placers transcribed from .decomp (skip rules, radii, offsets).
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const js = fs.readFileSync(path.join(root, 'src/04k_feat_trees.js'), 'utf8');
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const T = {
  blob: t => t.includes('ax === range && az === range && (r.nextInt(2) === 0 || y === 0)'),
  bush: t => t.includes('bush ? bushSkip : blobSkip') && t.includes('function bushSkip(r, ax, y, az, range) { return ax === range && az === range && r.nextInt(2) === 0; }'),
  fancyR: t => t.includes('frad + (i !== off && i !== off - fh ? 1 : 0), i, att.dbl, fancySkip'),
  fancyS: t => t.includes('Math.fround(ax + 0.5)'),
  dark: t => t.includes('(j === -range || j >= range) && (k === -range || k >= range)') && t.includes('ax + az > range * 2 - 2'),
  jungle: t => t.includes('frad + att.ro + 1 - i;') && t.includes('att.dbl, roundSkip);\n        }\n      });\n    }\n\n    if (t === \'mega_pine'),
  mega: t => t.includes('yy0 = att.y - fh + off; yy0 <= att.y + off'),
  pine: t => t.includes('r.nextInt(Math.max(th + 1, 1))'),
  spread: t => t.includes('var py = att.y + r.nextInt(fh) - r.nextInt(fh);'),
};
for (const k in T) ok(T[k](js), '04k lost ' + k);
const d = path.join(root, '.decomp/net/minecraft/world/gen/foliage');
if (fs.existsSync(d)) {
  const R = n => fs.readFileSync(path.join(d, n + 'FoliagePlacer.java'), 'utf8');
  ok(/\$\$0\.nextInt\(2\) == 0 \|\| \$\$2 == 0/.test(R('Blob')), 'decomp blob');
  ok(/\$\$7 \+ \$\$5\.getFoliageRadius\(\) \+ 1 - \$\$10/.test(R('Jungle')), 'decomp jungle');
  ok(/\$\$9\.getY\(\) - \$\$6 \+ \$\$8/.test(R('MegaPine')), 'decomp megapine');
  ok(/nextInt\(Math\.max\(\$\$1 \+ 1, 1\)\)/.test(R('Pine')), 'decomp pine');
}
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
brk(!T.blob(js.replace('|| y === 0)', ')')), 'blob');
brk(!T.jungle(js.replace('frad + att.ro + 1 - i;', 'frad + att.ro + 1 + i;')), 'jungle');
brk(!T.fancyR(js.replace('i !== off && i !== off - fh', 'i !== off')), 'fancy');
brk(!T.spread(js.replace('att.y + r.nextInt(fh)', 'att.y + off + r.nextInt(fh)')), 'spread');
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`foliage13394check: ${pass} assertions · ${breaks} breaks caught`);
