#!/usr/bin/env node
// lockstep_map_banner_server -- #14279 (part of #13616): the engine's banner map markers against the REAL 1.18.2 server (referee/runmapbanner.mjs: a growbot
// right-clicks a coloured/named banner with a filled map; map_N.dat `banners` read back). Per salt the engine's addBanner -> bannerNbt must equal the
// server's {Pos, Color, Name?} entry, and the icon must be the colour's banner type at rotation 180. Injected engine faults must break it.
// No server.jar: not run, exit 0.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMap, SRC } from './referee/lockstep/maplane.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const jarsDir = process.env.MCLITE_JARS || (process.env.MCLITE_ROOT ? join(process.env.MCLITE_ROOT, 'jars') : join(ROOT, 'jars'));
if (!existsSync(join(jarsDir, '1.18.2', 'server.jar')) && !existsSync(join(jarsDir, '1.18.2.server.jar'))) { console.log('lockstep_map_banner_server: no 1.18.2 server.jar, not run'); process.exit(0); }
const { runBannerSalts } = await import('./referee/runmapbanner.mjs');
const rows = await runBannerSalts([0, 1, 2, 3]);
const J = JSON.stringify, rd = (k) => readFileSync(join(ROOT, SRC[k]), 'utf8');
function compare(NS) {
  const out = [], MM = NS.MapMarkers;
  for (const r of rows) {
    const bad = (m) => out.push(`salt ${r.salt ?? rows.indexOf(r)} (${r.color}${r.name ? ' "' + r.name + '"' : ''}): ${m}`);
    if (!r.banners || r.banners.length !== 1) { bad('server banners: ' + J(r.banners)); continue; }
    const sv = r.banners[0], st = MM.newIconState(r.scale, r.xCenter, r.zCenter, false);
    // the banner block entity sits on the clicked block's top face: server Pos is the banner block itself (y of the banner)
    const m = { pos: { x: sv.Pos.X, y: sv.Pos.Y, z: sv.Pos.Z }, color: r.color, name: r.name || null };
    if (!MM.addBanner(st, m, m.pos.x, m.pos.z)) { bad('engine addBanner refused'); continue; }
    const mine = MM.bannerNbt(st.banners[MM.bannerKey(m.pos)]);
    if (J(mine) !== J(sv) && J({ P: mine.Pos, C: mine.Color, N: mine.Name }) !== J({ P: sv.Pos, C: sv.Color, N: sv.Name })) bad(`server ${J(sv)} engine ${J(mine)}`);
    if (mine.Color !== sv.Color || mine.Name !== sv.Name) bad(`colour/name server ${sv.Color}/${sv.Name} engine ${mine.Color}/${mine.Name}`);
    if (sv.Pos.X !== r.x || sv.Pos.Z !== r.z + 2 || sv.Pos.Y !== r.y) bad(`Pos server ${J(sv.Pos)} expected ${r.x},${r.y},${r.z + 2}`);
    const ic = st.icons[MM.bannerKey(m.pos)];
    if (!ic || ic.type !== MM.typeId('banner_white') + MM.DYES.indexOf(sv.Color) || ic.rotation !== 8) bad('icon ' + J(ic));
    // toggle: a second use removes it (server toggles the same way)
    if (!MM.addBanner(st, m, m.pos.x, m.pos.z) || st.banners[MM.bannerKey(m.pos)]) bad('second use did not toggle off');
  }
  return out;
}
const base = compare(loadMap());
for (const d of base) console.log('DIVERGENCE ' + d);
const FAULTS = [
  ['color', "Color: m.color }", "Color: 'white' }"],
  ['pos', "var o = { Pos: { X: m.pos.x, Y: m.pos.y, Z: m.pos.z }, Color", "var o = { Pos: { X: m.pos.x, Y: m.pos.y + 1, Z: m.pos.z }, Color"],
  ['icon', "MM.typeId('banner_white') + i", "MM.typeId('banner_white')"],
];
let breaks = 0, bad = base.length;
for (const [name, from, to] of FAULTS) {
  const s = rd('markers');
  if (!s.includes(from)) { bad++; console.log('FAIL fault anchor missing: ' + name); continue; }
  if (compare(loadMap({ markers: s.replace(from, to) })).length) breaks++; else { bad++; console.log('NOT CAUGHT ' + name); }
}
console.log(`${breaks} breaks caught; ${base.length} divergences over ${rows.length} salts on the real server`);
process.exit(bad ? 1 : 0);
