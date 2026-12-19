#!/usr/bin/env node
// maplockedcopy13616check.mjs — #13616: MM.lockedCopy equals decomp MapState.copy() (locked=true; centre/scale/banners/icons/colours copied, colours not aliased). Breaks its own rules.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/07pn_mapmarkers.js'), 'utf8');
const dec = join(ROOT, '.decomp/net/minecraft/item/map/MapState.java');
let java = ''; try { java = readFileSync(dec, 'utf8'); } catch { /* no decomp */ }
const load = (c) => { const NS = {}; vm.runInNewContext(c, { MCL: NS }); return NS.MapMarkers; };
const verdict = (MM) => {
  const f = [], st = MM.newIconState(2, 64, -192, true);
  MM.addBanner(st, { pos: { x: 70, y: 70, z: -190 }, color: 'red', name: 'H' }, 70, -190);
  st.colors = new Uint8Array(16384).fill(5); st.locked = false;
  const c = MM.lockedCopy(st);
  if (c.locked !== true) f.push('locked flag');
  if (c.scale !== 2 || c.cx !== 64 || c.cz !== -192) f.push('centre/scale');
  if (JSON.stringify(c.banners) !== JSON.stringify(st.banners)) f.push('banners');
  if (JSON.stringify(c.icons) !== JSON.stringify(st.icons)) f.push('icons');
  if (!c.colors || c.colors[100] !== 5 || c.colors === st.colors) f.push('colours copied not aliased');
  if (st.locked !== false) f.push('source mutated');
  return f;
};
let bad = 0;
if (java && !/new MapState\([^;]*true, this\.dimension\);[\s\S]*banners\.putAll[\s\S]*icons\.putAll[\s\S]*arraycopy\(this\.colors/.test(java)) { bad++; console.log('FAIL decomp copy() shape changed'); }
const base = verdict(load(SRC)); for (const m of base) { bad++; console.log('DIVERGENCE ' + m); }
const FAULTS = [['locked', 'o.locked = true', 'o.locked = false'], ['alias', 'o.colors = st.colors.slice()', 'o.colors = st.colors'], ['nocolors', 'if (st.colors) o.colors = st.colors.slice();', '']];
let breaks = 0;
for (const [n, from, to] of FAULTS) { if (!SRC.includes(from)) { bad++; console.log('anchor missing ' + n); continue; } if (verdict(load(SRC.replace(from, to))).length) breaks++; else { bad++; console.log('NOT CAUGHT ' + n); } }
console.log(`${breaks} breaks caught; ${base.length} divergences`);
process.exit(bad ? 1 : 0);
