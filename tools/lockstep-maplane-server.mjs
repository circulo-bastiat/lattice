#!/usr/bin/env node
// lockstep_map_server -- #14279 (part of #13616): the engine's map lane against the REAL 1.18.2 server. One server run (referee/runmap.mjs) makes
// 10 salts of exploration_map loot (woodland mansion / ocean monument x scale 0-4) in a seeded default world and reads map_N.dat back. Compared:
//   pixels   scale, xCenter/zCenter = MapContent.center(target, scale) (the target-centred, grid-snapped map), every interior colour byte (the biome grid is recovered from the server's own map, then the engine's fillExploration must reproduce the bytes)
//   explorer decoration type = MapMarkers.typeId(mansion|monument), rot 180, unlimitedTracking + trackingPosition, not locked, overworld
// Then each injected engine fault is re-evaluated against the SAME server rows and must produce a divergence ("breaks caught").
// No server.jar (jars/1.18.2/server.jar or MCLITE_JARS): SKIP, exit 0 - the full suite runs where the jar exists.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMap, SRC } from './referee/lockstep/maplane.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const jarsDir = process.env.MCLITE_JARS || (process.env.MCLITE_ROOT ? join(process.env.MCLITE_ROOT, 'jars') : join(ROOT, 'jars'));
if (!existsSync(join(jarsDir, '1.18.2', 'server.jar')) && !existsSync(join(jarsDir, '1.18.2.server.jar'))) { console.log('lockstep_map_server: SKIP (no 1.18.2 server.jar)'); process.exit(0); }
const { runMapSalts } = await import('./referee/runmap.mjs');
const SALTS = Array.from({ length: 10 }, (_, i) => i);
const rows = await runMapSalts(SALTS);
const rd = (k) => readFileSync(join(ROOT, SRC[k]), 'utf8');
// the server's map IS the engine's fill of the biome grid, so the grid is recoverable: a cell is aquatic iff it is orange, or clear with orange above/below
// (an interior odd-row cell: a non-aquatic cell next to an aquatic one is brown, never clear). The outer ring is never painted: treat it as dry. The engine
// fill over that grid must reproduce every interior byte (rows/cols 2..125; the ring only changes cells 1 and 126).
function gridOf(colors) {
  const orange = (i) => (colors[i] >> 2) === 15, g = new Uint8Array(16384);
  for (let y = 1; y < 127; y++) for (let x = 1; x < 127; x++) { const i = y * 128 + x; g[i] = orange(i) || (colors[i] === 0 && (orange(i - 128) || orange(i + 128))) ? 1 : 0; }
  return g;
}
function pixelDiff(NS, r) {
  const colors = Buffer.from(r.colors, 'base64'), g = gridOf(colors), sc = 1 << r.scale, x0 = Math.trunc(r.xCenter / sc) - 64, z0 = Math.trunc(r.zCenter / sc) - 64;
  const mine = NS.MapContent.fillExploration(r.scale, r.xCenter, r.zCenter, (x, z) => g[(z / sc - z0) * 128 + (x / sc - x0)] ? 'ocean' : 'plains');
  let n = 0, first = -1;
  for (let y = 2; y < 126; y++) for (let x = 2; x < 126; x++) if (mine[y * 128 + x] !== colors[y * 128 + x]) { n++; if (first < 0) first = y * 128 + x; }
  return n ? `${n} interior pixel bytes differ (first at x ${first % 128} y ${first >> 7}: server ${colors[first]} engine ${mine[first]})` : '';
}
function compare(NS) {
  const out = [], MM = NS.MapMarkers;
  for (const r of rows) {
    const bad = (m) => out.push(`salt ${r.salt} (${r.kind} scale ${r.scale}): ${m}`);
    if (r.missing || !r.decoration) { bad('no map / decoration read back from the server'); continue; }
    const c = NS.MapContent.center(r.decoration.x, r.decoration.z, r.scale);
    if (r.scaleNbt !== r.scale) bad('scale ' + r.scaleNbt);
    if (c.x !== r.xCenter || c.z !== r.zCenter) bad(`centre server ${r.xCenter},${r.zCenter} engine ${c.x},${c.z}`);
    const pd = pixelDiff(NS, r); if (pd) bad(pd);
    if (MM.typeId(r.kind) !== r.decoration.type) bad(`decoration type server ${r.decoration.type} engine ${MM.typeId(r.kind)}`);
    if (r.decoration.rot !== 180) bad('rot ' + r.decoration.rot);
    if (!r.unlimitedTracking || !r.trackingPosition || r.locked || r.dimension !== 'minecraft:overworld') bad('flags ' + [r.unlimitedTracking, r.trackingPosition, r.locked, r.dimension]);
  }
  return out;
}
const base = compare(loadMap());
for (const d of base) console.log('DIVERGENCE ' + d);
if (rows.every((r) => !r.nonzero)) { base.push('x'); console.log('FAIL: every server map is blank - nothing was compared'); }
const FAULTS = [
  ['snap', 'content', 's / 2 - 64', 's / 2 - 60'], ['orange', 'content', 'MC.ORANGE = 15', 'MC.ORANGE = 14'], ['hatch', 'content', 'py % 2 === 0', 'py % 2 === 1'], ['brown', 'content', 'br = n > 3 ? 1 : 3', 'br = n > 3 ? 3 : 1'],
  ['mansion-type', 'markers', "['mansion', 1, 5393476, 0]", "['mansionx', 1, 5393476, 0]"],
];
let breaks = 0, bad = base.length;
for (const [name, k, from, to] of FAULTS) {
  const s = rd(k);
  if (!s.includes(from)) { bad++; console.log('FAIL fault anchor missing: ' + name); continue; }
  if (compare(loadMap({ [k]: s.replace(from, to) })).length) breaks++; else { bad++; console.log('NOT CAUGHT ' + name); }
}
console.log(`${breaks} breaks caught; ${base.length} divergences over ${rows.length} salts on the real server`);
if (bad) process.exitCode = 1;
process.exit(bad ? 1 : 0);
