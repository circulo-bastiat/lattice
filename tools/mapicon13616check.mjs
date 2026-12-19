#!/usr/bin/env node
// mapicon13616check.mjs — #13616: MM.placeIcon equals MapState.addIcon (in-map, off-map, off-limits, removal). Breaks its own rules.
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
  t('centre', MM.placeIcon(0, 0, 0, 0, 0, 0, 0, false), { type: 0, x: 0, z: 0, rotation: 0 });
  t('pos', MM.placeIcon(0, 0, 0, 0, 10.4, -20.6, 90, false), { type: 0, x: 21, z: -40, rotation: 4 });
  t('scale2', MM.placeIcon(0, 2, 0, 0, 40, 80, 0, false), { type: 0, x: 20, z: 40, rotation: 0 });
  t('negrot', MM.placeIcon(0, 0, 0, 0, 0, 0, -90, false), { type: 0, x: 0, z: 0, rotation: 12 });
  t('offmap', MM.placeIcon(0, 0, 0, 0, 100, -100, 50, false), { type: 6, x: 127, z: -128, rotation: 0 });
  t('limits-gone', MM.placeIcon(0, 0, 0, 0, 400, 0, 0, false), null);
  t('limits', MM.placeIcon(0, 0, 0, 0, 400, 0, 0, true), { type: 7, x: 127, z: 0, rotation: 0 });
  t('nonplayer-gone', MM.placeIcon(10, 0, 0, 0, 100, 0, 0, true), null);
  t('near-limit', MM.placeIcon(0, 0, 0, 0, 310, 0, 0, false), { type: 6, x: 127, z: 0, rotation: 0 });
  t('edge', MM.placeIcon(0, 0, 0, 0, 63, 63, 0, false), { type: 0, x: 126, z: 126, rotation: 0 });
  return f;
};
let breaks = 0; const fails = verdict(load(SRC)).map((x) => 'base ' + x);
const BR = [['rot', 'rot < 0 ? -8 : 8', 'rot < 0 ? 8 : -8'], ['lim', '< 320 &&', '< 300 &&'], ['bound', 'dx <= 63 &&', 'dx <= 62 &&'],
  ['type', 'if (type !== 0) return null;', ''], ['unl', '!unlimited', 'unlimited'], ['clamp', 'bx = 127', 'bx = 126'], ['half', 'f(dx * 2) + 0.5', 'f(dx * 2)']];
for (const [n, a, b] of BR) {
  if (!SRC.includes(a)) { fails.push('pattern missing ' + n); continue; }
  let r; try { r = verdict(load(SRC.replace(a, b))); } catch (e) { r = ['threw']; }
  if (r.length) breaks++; else fails.push('break not caught: ' + n);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `mapicon13616check: 9 assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
