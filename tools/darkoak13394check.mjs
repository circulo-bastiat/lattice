#!/usr/bin/env node
// darkoak13394check.mjs — #13394: DarkOakTrunkPlacer attachments and stubs sit at y+h-1 / y+h-k-2 (.decomp).
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const js = fs.readFileSync(path.join(root, 'src/04k_feat_trees.js'), 'utf8');
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const T = {
  main: t => t.includes('out.push({ x: px, y: y + h - 1, z: pz, ro: 0, dbl: true });'),
  stub: t => t.includes('logAt(T, x + a, y + h - k - 2, z + b);'),
  node: t => t.includes('out.push({ x: px + a, y: y + h - 1, z: pz + b, ro: 0, dbl: false });'),
};
for (const k in T) ok(T[k](js), '04k lost ' + k);
const f = path.join(root, '.decomp/net/minecraft/world/gen/trunk/DarkOakTrunkPlacer.java');
if (fs.existsSync(f)) {
  const J = fs.readFileSync(f, 'utf8');
  ok(/\$\$16 = \$\$12 \+ \$\$3 - 1;/.test(J), '.decomp dark oak $$16 changed');
  ok(/\$\$16 - \$\$23 - 1/.test(J), '.decomp dark oak stub changed');
}
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
brk(!T.main(js.replace('y: y + h - 1, z: pz, ro: 0, dbl: true', 'y: y + h, z: pz, ro: 0, dbl: true')), 'main edit flagged');
brk(!T.stub(js.replace('y + h - k - 2', 'y + h - k - 1')), 'stub edit flagged');
brk(!T.node(js.replace('y: y + h - 1, z: pz + b', 'y: y + h, z: pz + b')), 'node edit flagged');
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`darkoak13394check: ${pass} assertions · ${breaks} breaks caught`);
