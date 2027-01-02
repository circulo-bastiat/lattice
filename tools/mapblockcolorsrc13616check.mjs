#!/usr/bin/env node
// mapblockcolorsrc13616check.mjs — #13616: src/07pq_mapblockcolor.js (the engine's table) equals the decomp-parsed table,
// and the brightness rules match FilledMapItem.updateColors. Breaks its own table/rules and must see each caught.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { resolve } from './blockmapcolor.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/07pq_mapblockcolor.js'), 'utf8');
const load = (code) => { const MC = {}; vm.runInNewContext(code, { MCL: { MapContent: MC } }); return MC; };
const verdict = (MC, ref) => {
  const f = [];
  const n = Object.keys(MC.BLOCK_COLOR).length;
  if (n !== 898) f.push('count ' + n);
  for (const k in ref.colors) if (MC.blockColor('minecraft:' + k) !== ref.colors[k]) { f.push('color ' + k); break; }
  if (MC.blockColor('nope') !== 0) f.push('unknown');
  // FilledMapItem: land d=(dh*4/(s+4)+((x+z&1)-.5)*.4) >.6 HIGH, <-.6 LOW; water e=depth*.1+(x+z&1)*.2 <.5 HIGH, >.9 LOW
  if (MC.landBrightness(5, 0, 0, 0) !== 2 || MC.landBrightness(-5, 0, 0, 0) !== 0 || MC.landBrightness(0, 0, 0, 0) !== 1) f.push('land');
  if (MC.waterBrightness(0, 0, 0) !== 2 || MC.waterBrightness(10, 0, 0) !== 0 || MC.waterBrightness(5, 0, 0) !== 1) f.push('water');
  if (MC.landBrightness(2, 4, 0, 0) !== 1 || MC.landBrightness(2, 0, 0, 0) !== 2 || MC.landBrightness(1, 0, 0, 0) !== 2 || MC.landBrightness(5, 4, 0, 0) !== 2) f.push('scale');
  if (MC.renderColor(MC.mapByte(1, 2)) !== 0xFF38B27F) f.push('render-hi');
  if (MC.renderColor(MC.mapByte(1, 0)) !== 0xFF277D59) f.push('render-low');
  if (MC.renderColor(MC.mapByte(1, 3)) !== 0xFF1D5E43) f.push('render-lowest');
  if (MC.renderColor(3) !== 0 || MC.renderColor(0) !== 0 || MC.mapByte(61, 3) !== 247) f.push('render-misc');
  return f;
};
const ref = resolve();
const base = verdict(load(SRC), ref);
let breaks = 0; const fails = base.map((x) => 'base ' + x);
const BR = [
  ['stone', 'stone:11,', 'stone:12,'], ['water', 'water:12,', 'water:13,'], ['drop', 'bedrock:11,', ''],
  ['land', 'd > 0.6 ? 2', 'd > 0.6 ? 0'], ['water-rule', 'e > 0.9 ? 0', 'e > 0.9 ? 1'], ['scale', '((1 << scale) + 4)', '((1 << scale) + 8)'], ['bri', '[180, 220, 255, 135]', '[180, 220, 255, 100]'], ['pal', '8368696', '8368697'],
];
for (const [nm, a, b] of BR) {
  if (!SRC.includes(a)) { fails.push('break pattern missing ' + nm); continue; }
  let r; try { r = verdict(load(SRC.replace(a, b)), ref); } catch (e) { r = ['threw']; }
  if (r.length) breaks++; else fails.push('break not caught: ' + nm);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `mapblockcolorsrc13616check: 9 assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
