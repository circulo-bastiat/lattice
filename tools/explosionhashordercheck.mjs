#!/usr/bin/env node
// #13446: Explosion's affectedBlocks is filled from a HashSet<BlockPos>; its iteration order (before the shuffle) is Java's.
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ extra: ['07za_explosion.js'], dom: false });
const Ex = M.Explosion;
// independent reference: simulate java.util.HashMap with real resizes (split lo/hi preserving order)
function ref(cells) {
  let cap = 16, tab = Array.from({ length: cap }, () => []), size = 0;
  const h = (c) => { const x = (Math.imul((c[1] + Math.imul(c[2], 31)) | 0, 31) + c[0]) | 0; return x ^ (x >>> 16); };
  for (const c of cells) {
    tab[h(c) & (cap - 1)].push(c);
    if (++size > cap * 0.75) {
      const nt = Array.from({ length: cap * 2 }, () => []);
      tab.forEach((b, i) => b.forEach((e) => nt[h(e) & (cap * 2 - 1)].push(e)));
      tab = nt; cap *= 2;
    }
  }
  return tab.flat().map((c) => c.join(','));
}
let fails = 0, breaks = 0, s = 7;
const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff);
const cells = []; const seen = new Set();
while (cells.length < 700) { const c = [rnd() % 15 - 7, rnd() % 15 + 60, rnd() % 15 - 7]; if (!seen.has(c + '')) { seen.add(c + ''); cells.push(c); } }
const aff = {}; for (const c of cells) aff[c.join(',')] = c;
const want = ref(cells).join('|');
if (Object.keys(Ex.hashSetOrder(aff)).join('|') !== want) { fails++; console.log('FAIL: order differs from Java HashSet simulation'); }
if (Object.keys(aff).join('|') === want) fails++; else breaks++;                     // insertion order must be caught
if (Object.keys(Ex.hashSetOrder(aff)).reverse().join('|') === want) fails++; else breaks++;  // reversed must be caught
console.log(fails ? `FAIL ${fails}` : `ok explosionhashordercheck: ${breaks} breaks caught`);
process.exit(fails ? 1 : 0);
