#!/usr/bin/env node
// mapbanner13616check.mjs — #13616: MapState.addBanner/removeBanner/addIcon bookkeeping. Breaks its own rules.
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
  const b = (x, c, n) => ({ pos: { x, y: 64, z: 0 }, color: c, name: n });
  const st = MM.newIconState(0, 0, 0, false);
  t('add', MM.addBanner(st, b(10, 'red', 'Home'), 10, 0), true);
  t('icon', st.icons['banner-10,64,0'], { type: 24, x: 21, z: 1, rotation: 8, text: 'Home' });
  t('count', st.count, 1);
  t('toggle', MM.addBanner(st, b(10, 'red', 'Home'), 10, 0), true);
  t('gone', [Object.keys(st.icons).length, st.count], [0, 0]);
  t('outside', MM.addBanner(st, b(64, 'red', null), 64, 0), false);
  t('edge', MM.addBanner(st, b(62, 'blue', null), 62, 0), true);
  t('nobanner', MM.addBanner(st, null, 5, 5), false);
  t('rename', MM.addBanner(st, b(62, 'blue', 'X'), 62, 0), true);   // differs -> replaced, not toggled
  t('renamed', st.icons['banner-62,64,0'].text, 'X');
  t('rcount', st.count, 1);
  MM.removeBanner(st, () => b(62, 'blue', 'X'), 62, 0); t('keep', Object.keys(st.banners).length, 1);
  MM.removeBanner(st, () => null, 61, 0); t('otherxz', Object.keys(st.banners).length, 1);
  MM.removeBanner(st, () => null, 62, 5); t('otherz', Object.keys(st.banners).length, 1);
  MM.removeBanner(st, () => null, 62, 0); t('rm', [Object.keys(st.banners).length, Object.keys(st.icons).length, st.count], [0, 0, 0]);
  const full = MM.newIconState(4, 0, 0, false); full.count = 256;
  t('full', MM.addBanner(full, b(1, 'white', null), 1, 0), false);
  full.count = 255; t('255', MM.addBanner(full, b(1, 'white', null), 1, 0), true);
  t('scale', MM.addBanner(MM.newIconState(1, 0, 0, false), b(125, 'white', null), 125, 0), true);
  t('scale-out', MM.addBanner(MM.newIconState(1, 0, 0, false), b(127, 'white', null), 127, 0), false);
  return f;
};
let breaks = 0; const fails = verdict(load(SRC)).map((x) => 'base ' + x);
const BR = [['lim', 'st.count >= 256', 'st.count >= 257'], ['tog', 'MM.removeIcon(st, k); return true;', 'return true;'], ['half', 'bx + 0.5', 'bx'],
  ['rot', 'k, x, z, 180, m.name', 'k, x, z, 0, m.name'], ['scl', 'dx = (x - st.cx) / sc', 'dx = (x - st.cx)'], ['rmxz', 'b.pos.x === x && b.pos.z === z &&', 'b.pos.x === x &&'],
  ['eq', 'a.name === b.name;', 'true;'], ['cnt', 'if (MM.byId(n.type).countLimited) st.count++;', '']];
for (const [n, a, b] of BR) {
  if (!SRC.includes(a)) { fails.push('pattern missing ' + n); continue; }
  let r; try { r = verdict(load(SRC.replace(a, b))); } catch (e) { r = ['threw']; }
  if (r.length) breaks++; else fails.push('break not caught: ' + n);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `mapbanner13616check: 19 assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
