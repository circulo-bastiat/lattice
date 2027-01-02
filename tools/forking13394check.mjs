#!/usr/bin/env node
// forking13394check.mjs — #13394: ForkingTrunkPlacer puts each TreeNode above the last log actually placed (getAndSetState), none if all refused.
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const js = fs.readFileSync(path.join(root, 'src/04k_feat_trees.js'), 'utf8');
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const T = {
  ret: t => /return true; \}\s*\n\s*return false;\s*\/\/ vanilla getAndSetState/.test(t),
  first: t => /if \(logAt\(T, px, y \+ i, pz\)\) top = y \+ i;/.test(t) && /if \(top >= 0\) out\.push/.test(t),
  second: t => /if \(logAt\(T, qx, y \+ i, qz\)\) \{ top2 = y \+ i; any = true; \}/.test(t),
};
for (const k in T) ok(T[k](js), '04k lost ' + k);
const f = path.join(root, '.decomp/net/minecraft/world/gen/trunk/ForkingTrunkPlacer.java');
if (fs.existsSync(f)) {
  const J = fs.readFileSync(f, 'utf8');
  ok(/if \(getAndSetState\([^\n]*\)\) \{\s*\$\$13 = OptionalInt\.of\(\$\$15 \+ 1\)/.test(J), '.decomp forking first branch changed');
  ok(/if \(\$\$13\.isPresent\(\)\)/.test(J), '.decomp forking isPresent changed');
}
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
brk(!T.first(js.replace('if (logAt(T, px, y + i, pz)) top', 'logAt(T, px, y + i, pz); top')), 'first edit flagged');
brk(!T.second(js.replace('if (logAt(T, qx, y + i, qz)) {', '{ logAt(T, qx, y + i, qz);')), 'second edit flagged');
brk(!T.ret(js.replace('return false;                                    // vanilla', '// vanilla')), 'return edit flagged');
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`forking13394check: ${pass} assertions · ${breaks} breaks caught`);
