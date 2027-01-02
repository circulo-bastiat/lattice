#!/usr/bin/env node
// bamboo12909check.mjs — #12909: 04m bamboo tip is the 3 blocks of BambooFeature.java (above stalk: large/stage1, then large/stage0, small/stage0).
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const js = fs.readFileSync(path.join(root, 'src/04m_feat_water.js'), 'utf8');
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const T = t => /1 \* 6 \+ 1 \* 2 \+ 0, 12/.test(t) && /1 \* 6 \+ 2 \* 2 \+ 0, 12/.test(t) && /1 \* 6 \+ 2 \* 2 \+ 1, 12/.test(t)
  && /x, wy, z, LARGE\)/.test(t) && /x, wy - 1, z, LARGE0\)/.test(t) && /x, wy - 2, z, SMALL\)/.test(t) && !/wy - 3, z, SMALL/.test(t);
ok(T(js), '04m bamboo tip not the vanilla three blocks');
const f = path.join(root, '.decomp/net/minecraft/world/gen/feature/BambooFeature.java');
if (fs.existsSync(f)) {
  const B = fs.readFileSync(f, 'utf8');
  ok(/setBlockState\(\$\$6, BAMBOO_TOP_1, 2\)/.test(B) && /\$\$6\.move\(Direction\.field_11033, 1\), BAMBOO_TOP_2/.test(B) && /BAMBOO_TOP_3/.test(B) && />= 3/.test(B), '.decomp bamboo changed');
}
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
brk(!T(js.replace('x, wy - 1, z, LARGE0)', 'x, wy - 1, z, LARGE)')), 'stage edit flagged');
brk(!T(js.replace('x, wy, z, LARGE)', 'x, wy - 1, z, LARGE)')), 'tip position edit flagged');
brk(!T(js.replace('x, wy - 2, z, SMALL)', 'x, wy - 3, z, SMALL)')), 'small depth edit flagged');
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`bamboo12909check: ${pass} assertions · ${breaks} breaks caught`);
