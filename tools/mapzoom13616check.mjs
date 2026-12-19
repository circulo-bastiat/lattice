#!/usr/bin/env node
// mapzoom13616check.mjs — #13616: MapState.of / zoomOut / copy (locked) match decomp. Breaks its own rules.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/07pn_mapmarkers.js'), 'utf8');
const load = (c) => { const NS = {}; vm.runInNewContext(c, { MCL: NS }); return NS.MapMarkers; };
const J = JSON.stringify;
const verdict = (MM) => {
  const f = [], t = (n, got, want) => { if (J(got) !== J(want)) f.push(n + ' ' + J(got)); };
  t('of0', MM.stateOf(0, 0, 0), { cx: 0, cz: 0, scale: 0, locked: false });
  t('of0b', MM.stateOf(70, -65, 0), { cx: 128, cz: -128, scale: 0, locked: false });
  t('edge', MM.stateOf(64, 64, 0), { cx: 128, cz: 128, scale: 0, locked: false });
  t('of2', MM.stateOf(100, 100, 2), { cx: 192, cz: 192, scale: 2, locked: false });
  t('of4neg', MM.stateOf(-1000, 5, 4), { cx: -1088, cz: 960, scale: 4, locked: false });
  t('zoom', MM.zoomOut({ cx: 0, cz: 0, scale: 0 }, 1), { cx: 64, cz: 64, scale: 1, locked: false });
  t('zoomclamp', MM.zoomOut({ cx: 0, cz: 0, scale: 4 }, 1).scale, 4);
  t('zoomlow', MM.zoomOut({ cx: 0, cz: 0, scale: 0 }, -1).scale, 0);
  const c = MM.lockedCopy({ cx: 1, cz: 2, scale: 3, locked: false, colors: [1, 2] });
  t('copy', c, { cx: 1, cz: 2, scale: 3, locked: true, colors: [1, 2] });
  return f;
};
let breaks = 0; const fails = verdict(load(SRC)).map((x) => 'base ' + x);
const BR = [['snap', '(s >> 1) - 64', '(s >> 1) - 63'], ['off', 'gx = Math.floor((x + 64) / s)', 'gx = Math.floor((x + 63) / s)'], ['clampHi', 'Math.min(4,', 'Math.min(5,'],
  ['clampLo', 'Math.max(0,', 'Math.max(-1,'], ['lock', 'o.locked = true', 'o.locked = false'], ['floor', 'gz = Math.floor((z + 64) / s)', 'gz = Math.round((z + 64) / s)']];
for (const [n, a, b] of BR) {
  if (!SRC.includes(a)) { fails.push('pattern missing ' + n); continue; }
  let r; try { r = verdict(load(SRC.replace(a, b))); } catch (e) { r = ['threw']; }
  if (r.length) breaks++; else fails.push('break not caught: ' + n);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `mapzoom13616check: 10 assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
