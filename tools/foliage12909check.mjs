#!/usr/bin/env node
// foliage12909check.mjs — #12909: foliage placers (skip rules, radii, loops) match .decomp. Node-only.
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const js = fs.readFileSync(path.join(root, 'src/04k_feat_trees.js'), 'utf8');
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const T = {
  blob: t => /ax === range && az === range && \(r\.nextInt\(2\) === 0 \|\| y === 0\)/.test(t),
  bush: t => /function bushSkip[^\n]*r\.nextInt\(2\) === 0/.test(t) && /bush \? bushSkip : blobSkip/.test(t),
  fancy: t => /function fancySkip/.test(t) && /i !== off && i !== off - fh \? 1 : 0/.test(t) && /ax \+ 0\.5/.test(t),
  doak: t => /function darkSkip/.test(t) && /ax \+ az > range \* 2 - 2/.test(t) && /j >= range/.test(t),
  jungle: t => /frad \+ att\.ro \+ 1 - i;[^\n]*\n\s*leavesRow\(T, att\.x, att\.y, att\.z, rad, i, att\.dbl, roundSkip/.test(t),
  mega: t => /yy0 = att\.y - fh \+ off; yy0 <= att\.y \+ off/.test(t) && /\(yy0 & 1\) === 0\) \? rad \+ 1/.test(t),
  pine: t => /v \+= r\.nextInt\(Math\.max\(th \+ 1, 1\)\)/.test(t),
};
for (const k in T) ok(T[k](js), '04k lost ' + k);
const d = path.join(root, '.decomp/net/minecraft/world/gen/foliage/');
const rd = n => fs.existsSync(d + n) ? fs.readFileSync(d + n, 'utf8') : null;
if (rd('BlobFoliagePlacer.java')) {
  ok(/nextInt\(2\) == 0 \|\| \$\$2 == 0/.test(rd('BlobFoliagePlacer.java')), '.decomp blob changed');
  ok(/\$\$0\.nextInt\(2\) == 0;/.test(rd('BushFoliagePlacer.java')) && !/> 0/.test(rd('BushFoliagePlacer.java').split('isInvalidForLeaves')[1]), '.decomp bush changed');
  ok(/\$\$4 \* \$\$4/.test(rd('LargeOakFoliagePlacer.java')) && /0\.5F/.test(rd('LargeOakFoliagePlacer.java')), '.decomp large oak changed');
  ok(/\$\$2 > \$\$3 \* 2|\$\$1 \+ \$\$3 > \$\$4 \* 2 - 2/.test(rd('DarkOakFoliagePlacer.java')), '.decomp dark oak changed');
  ok(/\$\$7 \+ \$\$5\.getFoliageRadius\(\) \+ 1 - \$\$10/.test(rd('JungleFoliagePlacer.java')), '.decomp jungle changed');
  ok(/3\.5F/.test(rd('MegaPineFoliagePlacer.java')) && /\$\$11 & 1\) == 0/.test(rd('MegaPineFoliagePlacer.java')), '.decomp mega pine changed');
  ok(/nextInt\(Math\.max\(\$\$1 \+ 1, 1\)\)/.test(rd('PineFoliagePlacer.java')), '.decomp pine changed');
}
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
brk(!T.blob(js.replace('(r.nextInt(2) === 0 || y === 0)', 'r.nextInt(2) === 0')), 'blob');
brk(!T.bush(js.replace('bush ? bushSkip', 'bush ? cornerSkip')), 'bush');
brk(!T.fancy(js.replace('i !== off && i !== off - fh ? 1 : 0', '1')), 'fancy');
brk(!T.doak(js.replace('range * 2 - 2', 'range')), 'dark oak');
brk(!T.jungle(js.replace('att.ro + 1 - i;', 'att.ro + 1 + i;')), 'jungle');
brk(!T.mega(js.replace('(yy0 & 1) === 0) ? rad + 1', '(yy0 & 1) === 1) ? rad + 1')), 'mega');
brk(!T.pine(js.replace('v += r.nextInt(Math.max(th + 1, 1))', 'v += 0')), 'pine');
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`${pass} ok, ${breaks} breaks caught, 0 failed`);
