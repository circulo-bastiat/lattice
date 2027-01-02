#!/usr/bin/env node
// lockstep_map_markers_server -- #13616: map MARKERS against the REAL 1.18.2 server (referee/runmapmark.mjs: a fake player right-clicks named/coloured
// banners with the map in hand, item frames hold the map; map_N.dat banners[] / frames[] read back). Compared: the set of banner entries
// {Pos, Color, Name (Text.Serializer JSON)} after the same add / rename-free / toggle-off sequence through MapMarkers.addBanner, and the frame entries
// {Pos, Rotation, EntityId} through MapMarkers.updateFrame, plus the icon type the engine derives (banner colour -> BANNER_<colour>, frame -> frame).
// Each injected engine fault is then re-evaluated against the SAME server data and must diverge ("breaks caught"). No server.jar: SKIP, exit 0.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMap, SRC } from './referee/lockstep/maplane.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const jarsDir = process.env.MCLITE_JARS || (process.env.MCLITE_ROOT ? join(process.env.MCLITE_ROOT, 'jars') : join(ROOT, 'jars'));
if (!existsSync(join(jarsDir, '1.18.2', 'server.jar')) && !existsSync(join(jarsDir, '1.18.2.server.jar'))) { console.log('lockstep_map_markers_server: SKIP (no 1.18.2 server.jar)'); process.exit(0); }
const { runMapMarkers, BANNERS, FRAMES } = await import('./referee/runmapmark.mjs');
const srv = process.env.MCLITE_MAPMARK_ROWS ? JSON.parse(readFileSync(process.env.MCLITE_MAPMARK_ROWS, 'utf8')) : await runMapMarkers();
const key = (e) => `${e.Pos.X},${e.Pos.Y},${e.Pos.Z}`, norm = (a) => (a || []).map((e) => JSON.stringify({ ...e, Pos: e.Pos })).sort();
const SERVER_ORDER = (o) => JSON.stringify(o, Object.keys(o).sort());
const rd = (k) => readFileSync(join(ROOT, SRC[k]), 'utf8');
function compare(NS) {
  const out = [], MM = NS.MapMarkers, bad = (m) => out.push(m);
  const st = MM.newIconState(srv.scale, srv.xCenter, srv.zCenter, true);
  const mk = (b) => ({ pos: { x: srv.xCenter + b.dx, y: 101, z: srv.zCenter + b.dz }, color: b.color, name: b.name });
  for (const b of BANNERS) { const m = mk(b); if (!MM.addBanner(st, m, m.pos.x, m.pos.z)) bad(`engine refused banner ${JSON.stringify(b)}`); }
  { const m = mk(BANNERS[0]); MM.addBanner(st, m, m.pos.x, m.pos.z); }   // the toggle-off click
  const eb = Object.keys(st.banners).map((k) => MM.bannerNbt(st.banners[k])), sb = srv.banners || [];
  const flat = (e) => JSON.stringify([key(e), e.Color, e.Name ?? null]);
  const A = eb.map(flat).sort(), B = sb.map(flat).sort();
  if (JSON.stringify(A) !== JSON.stringify(B)) bad(`banners differ: server ${JSON.stringify(B)} engine ${JSON.stringify(A)}`);
  for (const b of BANNERS) { const m = mk(b), ic = st.icons[MM.bannerKey(m.pos)]; if (ic && ic.type !== MM.typeId('banner_' + b.color)) bad(`banner icon type ${ic.type} for ${b.color}`); }
  const HOR = { north: 2, east: 3 }, sf = srv.frames || [], ef = [];
  const fs = MM.newIconState(srv.scale, srv.xCenter, srv.zCenter, true);
  FRAMES.forEach((f, i) => {
    const pos = { x: srv.xCenter + f.dx, y: 102, z: srv.zCenter + f.dz }, s = sf.find((e) => key(e) === `${pos.x},${pos.y},${pos.z}`);
    MM.updateFrame(fs, { pos, facing: HOR[f.facing], id: s ? s.EntityId : 1000 + i });
  });
  for (const k of Object.keys(fs.frames)) ef.push(MM.frameNbt(fs.frames[k]));
  const F = (e) => JSON.stringify([key(e), e.Rotation, e.EntityId]);
  if (JSON.stringify(ef.map(F).sort()) !== JSON.stringify(sf.map(F).sort())) bad(`frames differ: server ${JSON.stringify(sf.map(F).sort())} engine ${JSON.stringify(ef.map(F).sort())}`);
  if (Object.values(fs.icons).some((i) => i.type !== MM.typeId('frame'))) bad('frame icon type');
  if (srv.locked) bad('server map locked');
  return out;
}
const base = compare(loadMap());
for (const d of base) console.log('DIVERGENCE ' + d);
let bad = base.length;
if (!(srv.banners || []).length || !(srv.frames || []).length) { bad++; console.log('FAIL: the server returned no banners/frames - nothing was compared'); }
const FAULTS = [
  ['name-json', 'markers', 'o.Name = JSON.stringify({ text: m.name })', 'o.Name = m.name'],
  ['banner-colour', 'markers', "MM.typeId('banner_white') + i", "MM.typeId('banner_white') + i + 1"],
  ['frame-rot', 'markers', "rotation: frame.facing * 90, entityId: frame.id", "rotation: frame.facing * 45, entityId: frame.id"],
  ['toggle', 'markers', 'delete st.banners[k]; MM.removeIcon(st, k); return true; }', 'return true; }'],
];
let breaks = 0;
for (const [name, k, from, to] of FAULTS) {
  const s = rd(k);
  if (!s.includes(from)) { bad++; console.log('FAIL fault anchor missing: ' + name); continue; }
  if (compare(loadMap({ [k]: s.replace(from, to) })).length) breaks++; else { bad++; console.log('NOT CAUGHT ' + name); }
}
console.log(`${breaks} breaks caught; ${base.length} divergences (${(srv.banners || []).length} banners, ${(srv.frames || []).length} frames on the real server)`);
if (bad) process.exit(1);
process.exit(0);
