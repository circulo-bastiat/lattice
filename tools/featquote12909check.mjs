#!/usr/bin/env node
// featquote12909check.mjs — #12909: 04m seagrass/kelp/spring keep the lines the audit found true to .decomp.
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const js = fs.readFileSync(path.join(root, 'src/04m_feat_water.js'), 'utf8');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const T = {
  kelpHeight: t => /1 \+ r\.nextInt\(10\)/.test(t),
  kelpAge: t => /HEADS\[r\.nextInt\(4\)\]/.test(t) && /localState\('kelp', 20, 26/.test(t) && /localState\('kelp', 23, 26/.test(t),
  seaBell: t => /r\.nextInt\(8\) - r\.nextInt\(8\)/.test(t),
  springCensus: t => /rock !== rockCount \|\| hole !== holeCount/.test(t) && /if \(s === 0\) hole\+\+/.test(t),
};
for (const k in T) ok(T[k](js), '04m lost ' + k);
const dp = path.join(root, '.decomp/net/minecraft/world/gen/feature/');
if (fs.existsSync(dp + 'KelpFeature.java')) {
  const K = fs.readFileSync(dp + 'KelpFeature.java', 'utf8');
  ok(/1 \+ \$\$4\.nextInt\(10\)/.test(K) && /nextInt\(4\) \+ 20/.test(K), '.decomp kelp changed');
  const S = fs.readFileSync(dp + 'SeagrassFeature.java', 'utf8');
  ok(/nextInt\(8\) - \$\$2\.nextInt\(8\)/.test(S), '.decomp seagrass changed');
  const P = fs.readFileSync(dp + 'SpringFeature.java', 'utf8');
  ok(/\$\$6 == \$\$1\.rockCount && \$\$7 == \$\$1\.holeCount/.test(P), '.decomp spring census changed');
}
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
brk(!T.kelpHeight(js.replace('1 + r.nextInt(10)', '1 + r.nextInt(9)')), 'kelp height edit flagged');
brk(!T.kelpAge(js.replace("'kelp', 23, 26", "'kelp', 24, 26")), 'kelp age edit flagged');
brk(!T.springCensus(js.replace('hole !== holeCount', 'hole > holeCount')), 'spring census edit flagged');
brk(!T.seaBell(''), 'empty flagged');
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`featquote12909check: ${pass} assertions · ${breaks} breaks caught`);
