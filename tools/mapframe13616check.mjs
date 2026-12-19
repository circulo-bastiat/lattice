#!/usr/bin/env node
// mapframe13616check.mjs — #13616: MapState item-frame marker bookkeeping (update frame branch, removeFrame). Breaks its own rules.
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
  const st = MM.newIconState(0, 0, 0, false), p = { x: 4, y: 70, z: -3 };
  MM.updateFrame(st, { pos: p, facing: 2, id: 7 });
  t('icon', st.icons['frame-7'], { type: 1, x: 8, z: -5, rotation: 8, text: null });
  t('count', st.count, 1);
  t('rec', st.frames['frame-4,70,-3'], { pos: p, rotation: 180, entityId: 7 });
  MM.updateFrame(st, { pos: p, facing: 2, id: 7 });
  t('idem', [Object.keys(st.icons).length, st.count], [1, 1]);
  MM.updateFrame(st, { pos: p, facing: 0, id: 9 });   // replaced frame at the same block: old icon dropped
  t('swap', [Object.keys(st.icons).sort(), st.count], [['frame-9'], 1]);
  MM.removeFrame(st, p, 9);
  t('rm', [Object.keys(st.icons).length, Object.keys(st.frames).length, st.count], [0, 0, 0]);
  MM.updateFrame(st, { pos: { x: 500, y: 70, z: 0 }, facing: 1, id: 3 });   // frames never get off-map fallbacks
  t('far', [Object.keys(st.icons).length, st.count], [0, 0]);
  t('r', st.frames['frame-500,70,0'].rotation, 90);
  return f;
};
let breaks = 0; const fails = verdict(load(SRC)).map((x) => 'base ' + x);
const BR = [['id', "'frame-' + frame.id, frame.pos.x", "'frame-0', frame.pos.x"], ['rot', 'frame.facing * 90, null', '0, null'],
  ['swp', "frame.id !== o.entityId", "false"], ['rmk', "delete st.frames[MM.frameKey(pos)]", ""], ['rmi', "MM.removeIcon(st, 'frame-' + id);", ""],
  ['type', "MM.typeId('frame'), 'frame-'", "MM.typeId('player'), 'frame-'"]];
for (const [n, a, b] of BR) { if (!SRC.includes(a)) { fails.push('break ' + n + ' target missing'); continue; } if (verdict(load(SRC.replace(a, b))).length) breaks++; else fails.push('break ' + n + ' NOT caught'); }
if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log('8 assertions, 0 failures, ' + breaks + ' breaks caught');
