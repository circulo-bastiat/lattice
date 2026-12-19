#!/usr/bin/env node
// dimbrightnesscheck.mjs — #13217: Ai.lightLevelDependentMagicValue / Cb.brightnessOf / Spawn.brightAtEyes read
// Dim.current().brightness (WorldView.getBrightness -> DimensionType.getBrightness), not a baked overworld ramp.
import { loadEngine } from './loadsrc.mjs';
let N = 0;
function run(patch) {
  const f = [];
  const ok = (c, m) => { N++; if (!c) f.push(m); };
  try {
    const E = loadEngine({ extra: ['02l_dimension.js', '07k_goals.js', '07l_spawn.js', '14j_combat.js'],
      ...(patch ? { patch: (fn, t) => patch(fn, t) } : {}) });
    const NS = E;
    const D = NS.Dim, Cb = NS.Combat, Ai = NS.Ai, Sp = NS.Spawn;
    const fr = Math.fround;
    const ow = (l) => { const x = fr(l / 15); return fr(x / fr(4 - fr(3 * x))); };
    for (const dim of ['overworld', 'the_nether']) {
      D.cur = dim;
      const B = D.current().brightness;
      for (const l of [0, 12, 15]) {
        ok(Cb.brightnessOf(l) === B[l], dim + ' Cb.brightnessOf ' + l);
        // light via a stub world: block light l, no sky
        NS.World = { getLight: () => l };
        NS.Sky = null; NS.Redstone = null;
        ok(Ai.lightLevelDependentMagicValue(0, 0, 0) === B[l], dim + ' Ai ramp ' + l);
        ok(Sp.brightAtEyes({ x: 0, y: 0, z: 0, eyeHeight: 1 }) === (B[l] > 0.5), dim + ' Spawn.brightAtEyes ' + l);
      }
      if (dim === 'overworld') for (const l of [0, 7, 12, 15]) ok(Cb.brightnessOf(l) === ow(l), 'overworld unchanged ' + l);
      else ok(Cb.brightnessOf(0) > 0.09 && Cb.brightnessOf(0) < 0.11, 'nether level 0 is 0.1');
    }
    D.cur = 'overworld';
  } catch (e) { f.push('threw: ' + e.message); }
  return f;
}
const base = run(null);
if (base.length) { console.log('FAIL baseline: ' + base.join('; ')); process.exit(1); }
const muts = [
  ['Ai site', (fn, t) => fn === '07k_goals.js' ? t.replace('return NS.Dim.current().brightness[raw];', 'return raw / 15 / (4 - 3 * raw / 15);') : t],
  ['Cb site', (fn, t) => fn === '14j_combat.js' ? t.replace('return NS.Dim.current().brightness[level];', 'var f = Math.fround(level / 15); return Math.fround(f / (4 - 3 * f));') : t],
  ['Spawn site', (fn, t) => fn === '07l_spawn.js' ? t.replace('l > 15 ? 15 : l] > 0.5;', 'l > 15 ? 15 : l] > 0.6;') : t],
];
let caught = 0;
for (const [n, m] of muts) { const r = run(m); if (r.length) caught++; else console.log('NOT CAUGHT: ' + n); }
if (caught !== muts.length) { console.log('FAIL: ' + caught + '/' + muts.length + ' breaks caught'); process.exit(1); }
console.log('PASS dimbrightnesscheck: ' + N + ' asserts, ' + caught + ' breaks caught');
