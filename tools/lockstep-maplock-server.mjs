#!/usr/bin/env node
// lockstep_map_lock_server -- #13616: LOCKED maps against the REAL 1.18.2 server (referee/runmaplock.mjs: a fake player shift-clicks a looted monument
// map and a glass pane into a real cartography table and takes the output; the new map_N.dat is read back). Compared with MapMarkers.lockedCopy of a state
// built from the source map_M.dat: locked=1, scale, xCenter/zCenter, colours byte-for-byte, unlimitedTracking, empty banners/frames, a NEW map id.
// Each injected engine fault is re-evaluated against the SAME server data and must diverge ("breaks caught"). No server.jar: SKIP, exit 0.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMap, SRC } from './referee/lockstep/maplane.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const jarsDir = process.env.MCLITE_JARS || (process.env.MCLITE_ROOT ? join(process.env.MCLITE_ROOT, 'jars') : join(ROOT, 'jars'));
if (!existsSync(join(jarsDir, '1.18.2', 'server.jar')) && !existsSync(join(jarsDir, '1.18.2.server.jar'))) { console.log('lockstep_map_lock_server: SKIP (no 1.18.2 server.jar)'); process.exit(0); }
const { runMapLock } = await import('./referee/runmaplock.mjs');
const srv = await runMapLock();
const rd = (k) => readFileSync(join(ROOT, SRC[k]), 'utf8');
const bytes = (c) => Buffer.from(c.buffer ? new Uint8Array(c.buffer, c.byteOffset, c.length) : c);
function compare(NS) {
  const out = [], MM = NS.MapMarkers, bad = (m) => out.push(m), s = srv.srcAfter, c = srv.copy;
  if (!c) return ['the server produced no locked copy (ids ' + JSON.stringify(srv.ids) + ')'];
  const st = MM.newIconState(s.scale, s.xCenter, s.zCenter, !!s.unlimitedTracking);
  st.locked = !!s.locked; st.colors = Uint8Array.from(s.colors);
  const e = MM.lockedCopy(st);
  if (!c.locked) bad('server copy not locked');
  if (srv.ids.length !== 1 || srv.ids[0] === srv.mapId) bad('server copy should be a NEW map id: ' + JSON.stringify(srv.ids) + ' vs ' + srv.mapId);
  if (e.locked !== !!c.locked) bad(`locked: server ${c.locked} engine ${e.locked}`);
  if (e.scale !== c.scale || e.cx !== c.xCenter || e.cz !== c.zCenter) bad(`centre/scale: server ${c.xCenter},${c.zCenter},${c.scale} engine ${e.cx},${e.cz},${e.scale}`);
  if (!e.colors || e.colors.length !== c.colors.length || !bytes(e.colors).equals(bytes(c.colors))) bad('colour bytes differ from the server copy');
  if (e.colors === st.colors) bad('colours aliased');
  if (Object.keys(e.banners || {}).length !== (c.banners || []).length || Object.keys(e.frames || {}).length !== (c.frames || []).length) bad('markers differ');
  if (!!e.unlimited !== !!c.unlimitedTracking) bad(`unlimitedTracking: server ${c.unlimitedTracking} engine ${e.unlimited}`);
  return out;
}
const base = compare(loadMap());
for (const d of base) console.log('DIVERGENCE ' + d);
let bad = base.length;
const FAULTS = [
  ['locked', 'o.locked = true', 'o.locked = false'],
  ['colours', 'o.colors = st.colors.slice()', 'o.colors = new Uint8Array(16384).fill(1)'],
  ['centre', 'o.locked = true;', 'o.locked = true; o.cx += 1;'],
  ['alias', 'o.colors = st.colors.slice()', 'o.colors = st.colors'],
];
let breaks = 0;
for (const [name, from, to] of FAULTS) {
  const s = rd('markers');
  if (!s.includes(from)) { bad++; console.log('FAIL fault anchor missing: ' + name); continue; }
  if (compare(loadMap({ markers: s.replace(from, to) })).length) breaks++; else { bad++; console.log('NOT CAUGHT ' + name); }
}
console.log(`${breaks} breaks caught; ${base.length} divergences (locked copy of map ${srv.mapId} -> ${JSON.stringify(srv.ids)} on the real server)`);
if (bad) process.exit(1);
process.exit(0);
