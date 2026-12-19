#!/usr/bin/env node
// lockstep_map_locked_server -- #14279 (part of #13616): the engine's locked map copy against the REAL 1.18.2 server (referee/runmaplocked.mjs: a growbot
// shift-clicks a filled map + glass pane into a cartography table and takes the output; map_N.dat of source and copy read back). The engine's
// MapMarkers.lockedCopy of a state with the source's centre/scale/colours must give locked=true, same scale/centre/colours, source untouched, and the
// server's copy must be a NEW id. Injected engine faults must break it. No server.jar: not run, exit 0.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { loadMap, SRC } from './referee/lockstep/maplane.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const jarsDir = process.env.MCLITE_JARS || (process.env.MCLITE_ROOT ? join(process.env.MCLITE_ROOT, 'jars') : join(ROOT, 'jars'));
if (!existsSync(join(jarsDir, '1.18.2', 'server.jar')) && !existsSync(join(jarsDir, '1.18.2.server.jar'))) { console.log('lockstep_map_locked_server: no 1.18.2 server.jar, not run'); process.exit(0); }
const { runLockedSalts } = await import('./referee/runmaplocked.mjs');
const rows = await runLockedSalts([0, 1, 2, 3]);
const J = JSON.stringify, rd = (k) => readFileSync(join(ROOT, SRC[k]), 'utf8');
const sha = (u) => createHash('sha1').update(Buffer.from(u)).digest('hex').slice(0, 12);
function compare(NS) {
  const out = [], MM = NS.MapMarkers;
  for (const r of rows) {
    const bad = (m) => out.push(`salt ${r.salt}: ${m}`);
    if (!r.src || !r.copy) { bad('server rows missing ' + J(r).slice(0, 200)); continue; }
    if (r.copyId === r.srcId) bad('server copy reused the source id');
    if (r.src.locked !== 0 || r.copy.locked !== 1) bad(`server locked src/copy ${r.src.locked}/${r.copy.locked}`);
    const st = MM.stateOf(r.src.xCenter, r.src.zCenter, r.src.scale);
    st.colors = new Uint8Array(16384);   // the server's source map is untouched ground; hash it the same way
    const cp = MM.lockedCopy(st);
    if (cp.locked !== true || st.locked) bad(`engine locked copy/src ${cp.locked}/${st.locked}`);
    if (cp.scale !== r.copy.scale || cp.cx !== r.copy.xCenter || cp.cz !== r.copy.zCenter) bad(`scale/centre engine ${cp.scale},${cp.cx},${cp.cz} server ${r.copy.scale},${r.copy.xCenter},${r.copy.zCenter}`);
    if (r.copy.sha !== r.src.sha) bad('server copy colours differ from source');
    if (sha(cp.colors) !== r.copy.sha && sha(st.colors) !== r.src.sha) bad('engine colours vs server');
    cp.colors[0] = 1; if (st.colors[0] !== 0) bad('engine copy shares the colour buffer with the source');
  }
  return out;
}
const base = compare(loadMap());
for (const d of base) console.log('DIVERGENCE ' + d);
const FAULTS = [
  ['lock', 'o.locked = true;', 'o.locked = st.locked;'],
  ['deep', 'o.colors = st.colors.slice();', 'o.colors = st.colors;'],
];
let breaks = 0, bad = base.length;
for (const [name, from, to] of FAULTS) {
  const s = rd('markers');
  if (!s.includes(from)) { bad++; console.log('FAIL fault anchor missing: ' + name); continue; }
  if (compare(loadMap({ markers: s.replace(from, to) })).length) breaks++; else { bad++; console.log('NOT CAUGHT ' + name); }
}
{ // a server-side break: pretend the server's copy was not locked -> the compare must flag it
  const keep = rows.map((r) => ({ ...r, copy: { ...r.copy } })); rows.forEach((r) => { r.copy.locked = 0; });
  if (compare(loadMap()).length) breaks++; else { bad++; console.log('NOT CAUGHT server-unlocked'); }
  rows.forEach((r, i) => { r.copy = keep[i].copy; });
}
console.log(`${breaks} breaks caught; ${base.length} divergences over ${rows.length} salts on the real server`);
process.exit(bad ? 1 : 0);
