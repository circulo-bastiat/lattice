#!/usr/bin/env node
// #12908: canyon (RavineCarver) width table. Vanilla's isPositionExcluded SHRINKS each disc by 1/sqrt(w), w = f*f >= 1, so no
// disc is wider than the walk's own radius (1.5 + thickness_max 6) * horizontal_radius_factor (<1) = 7.5. The port used to
// multiply by w and smooth it (up to 4x wider). Anti-vacuity: the old code must fail.
import { loadEngine } from './loadsrc.mjs';
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(patch) {
  const M = loadEngine(patch ? { patch } : {}); const CV = M.Carvers;
  try { M.Gen.seed = 1234; } catch (e) {}
  CV.init(M.Gen);
  let n = 0, max = 0;
  for (let cx = 0; cx < 60; cx++) for (let cz = 0; cz < 60; cz++) {
    const a = CV.nodesFor(cx, cz);
    for (let i = 0; i + 5 < a.length; i += 6) if (a[i + 4] === 0.5 && a[i + 5] === -1) { n++; if (a[i + 3] > max) max = a[i + 3]; }
  }
  return { n, max };
}
const A = trial(null);
ok(A.n > 50, 'canyon discs found: ' + A.n);
ok(A.max <= 7.5 + 1e-4, 'max disc radius ' + A.max + ' <= 7.5');
for (const [what, patch] of [
  ['multiply by w', (f, s) => s.replace('/ Math.sqrt(w[(wy - MINY) & 1023]);', '* w[(wy - MINY) & 1023];')],
  ['wider factor', (f, s) => s.replace('/ Math.sqrt(w[(wy - MINY) & 1023]);', '* 1.5;')],
  ['no profile', (f, s) => s.replace('var rr = hr * Math.sqrt(prof)', 'var rr = hr * 2')],
]) {
  let c = false; try { const B = trial(patch); c = B.max > 7.5 + 1e-4 || B.n < 50; } catch (e) { c = true; }
  breaks++; ok(c, 'anti-vacuity: ' + what);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} ok, ${breaks} breaks caught, 0 failed`);
process.exit(fails.length ? 1 : 0);
