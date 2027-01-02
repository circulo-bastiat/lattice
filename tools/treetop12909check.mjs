#!/usr/bin/env node
// treetop12909check.mjs — #12909: 04k maxFreeHeight returns `dy - 2` for a blocked layer, as TreeFeature.getTopPosition does.
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const js = fs.readFileSync(path.join(root, 'src/04k_feat_trees.js'), 'utf8');
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const T = t => /> y \+ dy\) return dy - 2;/.test(t) && !/> y \+ dy\) return dy - 1;/.test(t);
ok(T(js), '04k maxFreeHeight is not `dy - 2`');
const f = path.join(root, '.decomp/net/minecraft/world/gen/feature/TreeFeature.java');
if (fs.existsSync(f)) ok(/return \$\$5 - 2;/.test(fs.readFileSync(f, 'utf8')), '.decomp TreeFeature.getTopPosition changed');
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
brk(!T(js.replace('return dy - 2;', 'return dy - 1;')), 'dy-1 flagged');
brk(!T(js.replace('return dy - 2;', 'return dy;')), 'dy flagged');
brk(!T(js.replace('> y + dy) return dy - 2;', '>= y + dy) return dy - 2;')), 'comparison edit flagged');
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`treetop12909check: ${pass} assertions · ${breaks} breaks caught`);
