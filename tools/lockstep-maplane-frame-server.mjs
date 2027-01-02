#!/usr/bin/env node
// lockstep_map_frame_server -- #14279 (part of #13616): the engine's item-frame map markers against the REAL 1.18.2 server (referee/runmapframe.mjs: a
// growbot player tracks an item frame holding a filled map; map_N.dat `frames` read back). Per salt (facing 0..3) the engine's updateFrame -> frameNbt
// must equal the server's {Pos:{X,Y,Z}, Rotation, EntityId} entry exactly, and the frame icon must carry the same rotation. Injected engine faults must break it.
// No server.jar: not run, exit 0.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMap, SRC } from './referee/lockstep/maplane.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const jarsDir = process.env.MCLITE_JARS || (process.env.MCLITE_ROOT ? join(process.env.MCLITE_ROOT, 'jars') : join(ROOT, 'jars'));
if (!existsSync(join(jarsDir, '1.18.2', 'server.jar')) && !existsSync(join(jarsDir, '1.18.2.server.jar'))) { console.log('lockstep_map_frame_server: no 1.18.2 server.jar, not run'); process.exit(0); }
const { runFrameSalts } = await import('./referee/runmapframe.mjs');
const rows = await runFrameSalts([0, 1, 2, 3]);
const J = JSON.stringify, rd = (k) => readFileSync(join(ROOT, SRC[k]), 'utf8');
function compare(NS) {
  const out = [], MM = NS.MapMarkers;
  for (const r of rows) {
    const bad = (m) => out.push(`salt ${r.salt} (facing ${r.facing}): ${m}`);
    if (!r.frames || r.frames.length !== 1) { bad('server frames: ' + J(r.frames)); continue; }
    const sv = r.frames[0], st = MM.newIconState(2, 0, 0, true);
    MM.updateFrame(st, { pos: { x: r.x, y: r.y, z: r.z }, facing: r.facing, id: sv.EntityId });
    const mine = Object.keys(st.frames).map((k) => MM.frameNbt(st.frames[k]));
    const norm = (f) => J({ X: f.Pos.X, Y: f.Pos.Y, Z: f.Pos.Z, R: f.Rotation, E: f.EntityId });
    if (mine.length !== 1 || norm(mine[0]) !== norm(sv)) bad(`frame server ${norm(sv)} engine ${mine.map(norm)}`);
    const ic = st.icons['frame-' + sv.EntityId];   // an icon outside the map's range is dropped (st unlimited=true keeps it; absent only if the engine clamps)
    if (ic && (ic.type !== MM.typeId('frame') || ic.rotation !== sv.Rotation * 16 / 360)) bad('icon ' + J(ic));
    if (!ic && Math.max(Math.abs(r.x), Math.abs(r.z)) < 256) bad('no icon');   // beyond the scale-2 map's half-span (256) the icon is legitimately not drawn
  }
  return out;
}
const base = compare(loadMap());
for (const d of base) console.log('DIVERGENCE ' + d);
const FAULTS = [['rot', 'frame.facing * 90, null', 'frame.facing * 45, null'], ['pos', "Pos: { X: m.pos.x, Y: m.pos.y, Z: m.pos.z }, Rotation", "Pos: { X: m.pos.x + 1, Y: m.pos.y, Z: m.pos.z }, Rotation"], ['eid', 'EntityId: m.entityId | 0', 'EntityId: 0']];
let breaks = 0, bad = base.length;
for (const [name, from, to] of FAULTS) {
  const s = rd('markers');
  if (!s.includes(from)) { bad++; console.log('FAIL fault anchor missing: ' + name); continue; }
  if (compare(loadMap({ markers: s.replace(from, to) })).length) breaks++; else { bad++; console.log('NOT CAUGHT ' + name); }
}
console.log(`${breaks} breaks caught; ${base.length} divergences over ${rows.length} salts on the real server`);
process.exit(bad ? 1 : 0);
