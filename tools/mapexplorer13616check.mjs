#!/usr/bin/env node
// mapexplorer13616check.mjs — #13616: SellMapFactory output (TradeOffers.java:925, MapState.addDecorationsNbt):
// compass second input, rot 180, display.MapColor tint (mansion 5393476, monument 3830373). Breaks its own data.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const S = readFileSync(join(ROOT, 'src/07p_trade.js'), 'utf8');
const M = readFileSync(join(ROOT, 'src/07pn_mapmarkers.js'), 'utf8');
const want = [
  ['compass input', /need\.push\(\{ id: itemId\('compass'\), n: 1/, S],
  ['rot 180', /decorationRot: 180\.0/, S],
  ['mapColor from tint', /mapColor: .*\.hasTint \? .*\.tint/, S],
  ['mansion tint', /\['mansion', 1, 5393476, 0\]/, M],
  ['monument tint', /\['monument', 1, 3830373, 0\]/, M],
];
const run = (rs) => rs.filter(([, re, src]) => !re.test(src)).map(r => r[0]);
const base = run(want);
if (base.length) { console.log('FAIL ' + base.join(', ')); process.exit(1); }
let caught = 0;
for (const [, re, src] of want) { const broken = src.replace(re, 'XX'); if (broken !== src && !re.test(broken)) caught++; }
if (caught !== want.length) { console.log('FAIL breaks ' + caught); process.exit(1); }
console.log('mapexplorer13616check: ' + want.length + ' assertions, 0 failures, ' + caught + ' breaks caught');
