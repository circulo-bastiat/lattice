#!/usr/bin/env node
// lockstep_map_<part> -- #14279 (part of #13616): engine side of the map lane (referee/lockstep/maplane.mjs). 10 salts per part: traces are
// deterministic, salt-dependent, well-formed; each injected source fault must change the trace on some salt ("breaks caught").
// Server comparison (data get / map_N.dat on the real 1.18.2 server) is the pilot's job, see maplane.mjs header.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMap, SRC, enginePixels, engineBanner, engineFrame, engineLocked, engineExplorer } from './referee/lockstep/maplane.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const part = process.argv[2];
const J = JSON.stringify, rd = (k) => readFileSync(join(ROOT, SRC[k]), 'utf8');
const P = {
  pixels: { fn: enginePixels, shape: (t) => t.len === 16384 && t.nonzero > 0 && t.scale >= 0 && t.scale <= 4, src: 'content', salts: 10, faults: [
    ['hatch', 'py % 2 === 0', 'py % 2 === 1'], ['brown', 'br = n > 3 ? 1 : 3', 'br = n > 3 ? 3 : 1'], ['snap', 's / 2 - 64', 's / 2 - 60'], ['orange', 'MC.ORANGE = 15', 'MC.ORANGE = 14']] },
  banner: { fn: engineBanner, shape: (t) => t.rows.length === 6 && t.banners.every((b) => b.Pos && b.Color), src: 'markers', salts: 10, faults: [
    ['color', 'MM.DYES.indexOf(color)', 'MM.DYES.indexOf(color) + 1'], ['name', "if (m.name != null) o.Name = JSON.stringify({ text: m.name });", ''], ['toggle', 'MM.removeIcon(st, k); return true;', 'return true;'], ['half', 'bx + 0.5', 'bx']] },
  frame: { fn: engineFrame, shape: (t) => t.frames.length === 1 && t.icons.length === 1, src: 'markers', salts: 10, faults: [
    ['rot', 'frame.facing * 90, null', 'frame.facing * 45, null'], ['replace', "MM.removeIcon(st, 'frame-' + o.entityId);", 'void 0;'], ['key', "'frame-' + frame.id, frame.pos.x", "'frame-' + (frame.id & 1), frame.pos.x"], ['rm', "MM.removeIcon(st, 'frame-' + id); delete", 'delete']] },
  locked: { fn: engineLocked, shape: (t) => t.locked === true && t.srcLocked === false && t.srcSha !== t.copySha, src: 'markers', salts: 10, faults: [
    ['lock', 'o.locked = true;', 'o.locked = st.locked;'], ['deep', 'o.colors = st.colors.slice();', 'o.colors = st.colors;'], ['clamp', 'Math.min(4, st.scale + n)', 'Math.min(5, st.scale + n)'], ['snap', 'gx * s + (s >> 1) - 64', 'gx * s + (s >> 1)']] },
  explorer: { fn: engineExplorer, shape: (t) => t.tint !== null && t.locked && t.icon && t.icon.type === t.type, src: 'markers', salts: 10, faults: [
    ['mansion', "['mansion', 1, 5393476, 0]", "['mansion', 1, 5393477, 0]"], ['monument', "['monument', 1, 3830373, 0]", "['monument', 1, 3830374, 0]"], ['rot', 'rot * 16 / 360', 'rot * 15 / 360'], ['half', 'f(f(x - cx) / sc)', 'f(f(x - cx) / 1)']] },
};
const C = P[part];
if (!C) { console.log('usage: lockstep-maplane.mjs <' + Object.keys(P).join('|') + '>'); process.exit(2); }
let bad = 0, breaks = 0;
const run = (NS) => Array.from({ length: C.salts }, (_, s) => J(C.fn(s, NS)));
const base = run(loadMap());
base.forEach((j, s) => { if (!C.shape(JSON.parse(j))) { bad++; console.log('FAIL shape salt ' + s + ' ' + j.slice(0, 120)); } });
if (J(run(loadMap())) !== J(base)) { bad++; console.log('FAIL not deterministic'); }
if (new Set(base).size < 2) { bad++; console.log('FAIL salts do not differ'); }
for (const [name, from, to] of C.faults) {
  const s = rd(C.src);
  if (!s.includes(from)) { bad++; console.log('FAIL fault anchor missing: ' + name); continue; }
  if (J(run(loadMap({ [C.src]: s.replace(from, to) }))) !== J(base)) breaks++; else { bad++; console.log('NOT CAUGHT ' + name); }
}
console.log(`maplane ${part}: ${C.salts} salts, ${bad} divergences, ${breaks} breaks caught (engine lane; server compare via pilot)`);
process.exit(bad ? 1 : 0);
