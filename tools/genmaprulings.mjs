// #11774: every world/gen class ruled "not ported" in docs/decisions/11774-gen-density-blending-rulings.md is named there,
// and every src file the ruling points at exists and carries its anchor text. Breaks its own inputs to prove it can fail.
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const doc = fs.readFileSync(path.join(ROOT, 'docs/decisions/11774-gen-density-blending-rulings.md'), 'utf8');
const classes = ['densityfunction/DensityFunction', 'chunk/NoiseSamplingConfig', 'chunk/SlideConfig', 'chunk/VerticalBlockSample',
  'gen/HeightContext', 'chunk/Blender', 'chunk/BlendingData', 'OreVeinSampler', 'BlockSource', 'ChainedBlockSource',
  'StructureWeightSampler', 'StructureWeightType'];
const anchors = [['src/04d_column.js', 'DensityFunctions.method_41209'], ['src/04d_column.js', 'blending terms removed'],
  ['src/04b_caves.js', null], ['src/04u_struct_surface.js', 'BEARD']];
function bad(text, rd) {
  const out = [];
  for (const c of classes) if (!text.includes(c)) out.push(c + ' not ruled');
  for (const [f, a] of anchors) { let s; try { s = rd(f); } catch { out.push(f + ' missing'); continue; } if (a && !s.includes(a)) out.push(f + ' lacks ' + a); }
  return out;
}
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const base = bad(doc, rd);
if (base.length) { console.log('FAIL', base.join('; ')); process.exit(1); }
let caught = 0, n = 0;
for (const c of classes) { n++; if (bad(doc.split(c).join('Zz'), rd).length) caught++; }
for (const [f, a] of anchors) { n++; if (bad(doc, g => g === f ? (a ? rd(f).split(a).join('Zz') : (() => { throw 1; })()) : rd(g)).length) caught++; }
if (caught !== n) { console.log('FAIL: only', caught, 'of', n, 'breaks caught'); process.exit(1); }
console.log("✓ " + caught + " of " + n + " deliberate breaks caught");
console.log(`ok: ${classes.length} classes ruled, ${anchors.length} anchors present; ${caught} breaks caught\n${n} assertions, 0 failed`);
