#!/usr/bin/env node
// mapcell13616check.mjs — #13616: FilledMapItem.updateColors cell rule (dominant MapColor, ties by first insertion;
// water depth / height-slope brightness, 1<<scale) in MC.dominantColor/cellByte. Breaks its own rules.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const A = readFileSync(join(ROOT, 'src/07pm_mapcontent.js'), 'utf8'), B = readFileSync(join(ROOT, 'src/07pq_mapblockcolor.js'), 'utf8');
const load = (b) => { const NS = { sineIdx: () => 0 }; vm.runInNewContext(A + '\n' + b, { MCL: NS }); return NS.MapContent; };
const verdict = (MC) => {
  const f = [], t = (n, g, w) => { if (g !== w) f.push(n + ' ' + g); };
  t('empty', MC.dominantColor([]), 0);
  t('major', MC.dominantColor([1, 7, 7]), 7);
  t('tie-first', MC.dominantColor([7, 1, 1, 7]), 7);
  t('tie-first2', MC.dominantColor([1, 7, 7, 1]), 1);
  t('water-shallow', MC.cellByte([12], 0, 60, 60, 0, 0, 0), 12 * 4 + 2);
  t('water-deep', MC.cellByte([12], 10, 60, 60, 0, 0, 0), 12 * 4 + 0);
  t('water-mid', MC.cellByte([12], 5, 60, 60, 0, 0, 0), 12 * 4 + 1);
  t('water-par', MC.cellByte([12], 3, 60, 60, 1, 0, 0), 12 * 4 + 1);
  t('land-flat', MC.cellByte([1], 0, 64, 64, 0, 0, 0), 1 * 4 + 1);
  t('land-up', MC.cellByte([1], 0, 66, 64, 0, 0, 0), 1 * 4 + 2);
  t('land-down', MC.cellByte([1], 0, 62, 64, 0, 0, 0), 1 * 4 + 0);
  t('scale-damps', MC.cellByte([1], 0, 66, 64, 0, 0, 4), 1 * 4 + 1);
  t('par0', MC.cellByte([1], 0, 65, 64, 0, 0, 1), 1 * 4 + 1);
  t('par1', MC.cellByte([1], 0, 65, 64, 1, 0, 1), 1 * 4 + 2);
  t('par1d', MC.cellByte([1], 0, 63, 64, 1, 0, 1), 1 * 4 + 1);
  t('clear', MC.cellByte([], 0, 64, 64, 0, 0, 0), 1);
  return f;
};
let breaks = 0; const fails = verdict(load(B)).map((x) => 'base ' + x);
const BR = [['tie', 'cnt[order[i]] > bc', 'cnt[order[i]] >= bc'], ['water', 'id === 12', 'id === 13'], ['sc', '((1 << scale) + 4)', '(scale + 4)'],
  ['hi', 'd > 0.6 ? 2 : d < -0.6 ? 0 : 1;\n    }\n    return', 'd > 0.6 ? 0 : d < -0.6 ? 2 : 1;\n    }\n    return'], ['par', '((px + pz) & 1) - 0.5', '((px + pz) & 1)']];
for (const [n, a, b] of BR) {
  if (!B.includes(a)) { fails.push('pattern missing ' + n); continue; }
  let r; try { r = verdict(load(B.split(a).join(b))); } catch (e) { r = ['threw']; }
  if (r.length) breaks++; else fails.push('break not caught: ' + n);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `mapcell13616check: 16 assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
