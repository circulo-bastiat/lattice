#!/usr/bin/env node
// b2a12907check.mjs — #12907 (AUDIT-B-2a): float32 parity of Biome.computeTemperature and of the climate
// quantiser (MultiNoiseUtil: (float) cast, then (long)(f * 10000.0F)). Breaks its own source ("<n> breaks caught").
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const fr = Math.fround;
function probe(E) {
  const out = [];
  const C = E.Climate;
  // 0.99995 is not exact in f32: fround(0.99995)*10000 rounds to 9999.5 -> 9999 in float but double gives 9999.5 -> 9999
  // pick values where the double product and the float product truncate differently
  let diff = 0, n = 0;
  for (let k = -20000; k <= 20000; k++) {
    const v = k / 10000 + 4.9e-9 * (k % 7 - 3);
    const want = Math.trunc(fr(fr(v) * 10000));
    if (C.quantise(v) !== want) diff++;
    n++;
  }
  out.push(['quantise matches float32 Java', diff === 0]);
  const B = E.Biomes;
  const pl = B.index('minecraft:plains');
  let bad = 0;
  for (let y = 81; y < 320; y += 13) for (let x = -300; x < 300; x += 97) {
    const t = B.temperatureAt(pl, x, y, x * 3);
    if (t !== fr(t)) bad++;
  }
  out.push(['height-adjusted temperature is an f32', bad === 0]);
  return out;
}
const E0 = loadEngine({});
for (const [m, c] of probe(E0)) ok(c, m);
for (const [what, patch] of [
  ['quantise in doubles', (f, s) => f.startsWith('04e') ? s.replace('Math.trunc(fr(fr(f) * Q))', 'Math.trunc(f * Q)') : s],
  ['temperature in doubles', (f, s) => f.startsWith('04g') ? s.replace('return fr(f - fr(fr(fr(w + fr(y)) - 80) * fr(0.05)) / 40);', 'return f - (w + y - 80) * 0.05 / 40;') : s],
]) {
  let caught = false;
  try { const E = loadEngine({ patch }); caught = probe(E).some(([, c]) => !c); } catch (e) { fails.push('patched engine failed: ' + e.message); }
  breaks += caught ? 1 : 0; ok(caught, 'anti-vacuity: ' + what);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} ok, ${breaks} breaks caught, 0 failed`);
process.exit(fails.length ? 1 : 0);
