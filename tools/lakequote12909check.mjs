#!/usr/bin/env node
// lakequote12909check.mjs — #12909: the Java quoted in 04n_feat_terrain.js is true to .decomp, and the lake shell test
// carries LakeFeature's third clause (`!= lakeFluidState`). Source-text check against .decomp when present.
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const js = fs.readFileSync(path.join(root, 'src/04n_feat_terrain.js'), 'utf8');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const hasClause = t => /else if \(!isSolid\(cur\) && cur !== fluid\) return 0;/.test(t);
const quoted = t => /!blockstate\.getMaterial\(\)\.isSolid\(\) && blockstate != lakeFluidState\) return false;/.test(t);
ok(hasClause(js), 'shell test lacks the lake-fluid exemption');
ok(quoted(js), 'quoted Java lacks the third clause');
ok(/isLiquid\(cur\)\) return 0/.test(js), 'upper-shell liquid test');
const dp = path.join(root, '.decomp/net/minecraft/world/gen/feature/');
if (fs.existsSync(dp + 'LakeFeature.java')) {
  const L = fs.readFileSync(dp + 'LakeFeature.java', 'utf8');
  ok(/>= 4 && \$\$26\.isLiquid\(\)/.test(L) && /< 4 && !\$\$26\.isSolid\(\) && .*!= \$\$21/.test(L), '.decomp LakeFeature shell test changed');
  const R = fs.readFileSync(dp + 'RootSystemFeature.java', 'utf8');
  ok(/getFluidState\(\$\$7\)\.isIn\(FluidTags\.field_15518\) \|\| !.*isSolid\(\)\) \{\s*return false/.test(R), '.decomp RootSystem below-test changed');
  ok(/\$\$3 <= \$\$2 && .*getFluidState\(\)\.isIn\(FluidTags\.field_15517\)/.test(R), '.decomp isAirOrWater changed');
}
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
brk(!hasClause(js.replace(' && cur !== fluid', '')), 'dropping the exemption is flagged');
brk(!quoted(js.replace(' && blockstate != lakeFluidState', '')), 'dropping the quoted clause is flagged');
brk(!hasClause(''), 'empty source is flagged');
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`lakequote12909check: ${pass} assertions · ${breaks} breaks caught`);
