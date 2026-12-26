#!/usr/bin/env node
// lockstep_map_explorer_server -- #13616: cartographer EXPLORER MAPS (SellMapFactory) against the REAL 1.18.2 server. referee/runmapexplorer.mjs summons
// NoAI cartographers (level 2 = ocean explorer/monument, level 3 = woodland explorer/mansion) at 6 positions of a seeded default world and reads each
// villager's Offers + the map_N.dat. Compared with the engine's Trade.locateStructure / rollMap / MapContent.center:
//   target   decoration x/z (the structure the real locateStructure(tag, villagerPos, 100, true) found) = the engine's located position
//   centre   map xCenter/zCenter = MapContent.center(target, 2), scale 2
//   flags    decoration type (monument 9 / mansion 8), rot 180, display.MapColor tint, map NOT locked, unlimitedTracking + trackingPosition, overworld
// Injected engine faults are re-run against the SAME server rows and must diverge ("breaks caught"). SKIPs without jars/1.18.2/server.jar.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const jarsDir = process.env.MCLITE_JARS || (process.env.MCLITE_ROOT ? join(process.env.MCLITE_ROOT, 'jars') : join(ROOT, 'jars'));
if (!existsSync(join(jarsDir, '1.18.2', 'server.jar')) && !existsSync(join(jarsDir, '1.18.2.server.jar'))) { console.log('lockstep_map_explorer_server: SKIP (no 1.18.2 server.jar)'); process.exit(0); }
const { runMapExplorer } = await import('./referee/runmapexplorer.mjs');
const rows = await runMapExplorer({ seed: 14279 });
const KW = { 2: 'monument', 3: 'mansion' }, TYPE = { 2: 9, 3: 8 }, TINT = { 2: 3830373, 3: 5393476 };
const EXTRA = ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07i_entitylist.js', '07ox_enchhelper.js', '07pm_mapcontent.js', '07pn_mapmarkers.js', '07p_trade.js'];
const rd = (f) => readFileSync(join(ROOT, 'src', f), 'utf8');
function compare(patch) {
  const M = loadEngine({ extra: EXTRA, patch });
  M.Gen.init(14279, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const out = []; let seen = 0;
  for (const r of rows) {
    const bad = (m) => out.push(`villager (${r.x},${r.z}) level ${r.level}: ${m}`);
    const m = r.maps[0];
    if (!m || !m.data) { if (r.maps.length === 0) continue; bad('map_N.dat missing'); continue; }
    seen++;
    const dm = /x:\s*(-?[\d.]+)d.*?z:\s*(-?[\d.]+)d.*?type:\s*(-?\d+)b.*?rot:\s*(-?[\d.]+)d/s.exec(m.dec || '');
    if (!dm) { bad('no decoration'); continue; }
    // mansion TARGETS depend on the dark-forest biome grid = worldgen, which is cheap by ruling (docs/DECISIONS.md D-8xx "nearest mansion refused"): the engine's
    // biomes place no mansion where the server did. So for level 3 the located position is fed in from the server and everything downstream of it is compared.
    if (r.level === 3) { const ST = M.Structures, real = ST.locateStructure; ST.locateStructure = (tag, x, z, rad) => ({ x: +dm[1], z: +dm[2] }); ST._real = real; }
    const offers = M.Trade.resolveOffers(M.Trade.offersForLevel('cartographer', r.level).filter((o) => o.kind === 'sell_map_for_emerald'), { type: 'villager', profession: 'cartographer', x: r.x, y: 120, z: r.z }, Math.random);
    if (M.Structures._real) { M.Structures.locateStructure = M.Structures._real; M.Structures._real = null; }
    const o = offers[0], t = o && o.tag && o.tag.target;
    if (!t) { bad(`engine found no ${KW[r.level]} (server target ${dm[1]},${dm[2]})`); continue; }
    if (t.x !== +dm[1] || t.z !== +dm[2]) bad(`target server ${dm[1]},${dm[2]} engine ${t.x},${t.z}`);
    const c = M.MapContent ? M.MapContent.center(+dm[1], +dm[2], 2) : null;
    if (c && (c.x !== m.data.xCenter || c.z !== m.data.zCenter)) bad(`centre server ${m.data.xCenter},${m.data.zCenter} engine ${c.x},${c.z}`);
    if (m.data.scale !== o.tag.scale) bad(`scale server ${m.data.scale} engine ${o.tag.scale}`);
    if (+dm[3] !== TYPE[r.level] || +dm[3] !== o.tag.decorationType) bad(`decoration type server ${dm[3]} engine ${o.tag.decorationType}`);
    if (+dm[4] !== o.tag.decorationRot) bad(`rot server ${dm[4]} engine ${o.tag.decorationRot}`);
    if (m.color !== o.tag.mapColor || m.color !== TINT[r.level]) bad(`MapColor server ${m.color} engine ${o.tag.mapColor}`);
    if (m.data.locked !== !!o.tag.locked) bad(`locked server ${m.data.locked} engine ${!!o.tag.locked}`);
    if (!m.data.unlimitedTracking !== !o.tag.unlimitedTracking || !m.data.trackingPosition || m.data.dimension !== 'minecraft:overworld') bad('flags ' + JSON.stringify(m.data));
  }
  if (seen < 6) out.push(`only ${seen} server maps read back (need >= 6)`);
  return out;
}
const base = compare(undefined);
for (const d of base) console.log('DIVERGENCE ' + d);
const FAULTS = [
  ['locked', '07p_trade.js', 'locked: false, dimension', 'locked: true, dimension'],
  ['rot', '07p_trade.js', 'decorationRot: 180.0', 'decorationRot: 0.0'],
  ['scale', '07p_trade.js', 'tag: { scale: 2,', 'tag: { scale: 3,'],
  ['mansion-tint', '07pn_mapmarkers.js', "['mansion', 1, 5393476, 0]", "['mansion', 1, 5393477, 0]"],
  ['tag2', '07p_trade.js', "monument: 'on_ocean_explorer_maps'", "monument: 'on_woodland_explorer_maps'"],
];
let breaks = 0, bad = base.length;
for (const [name, f, from, to] of FAULTS) {
  const s = rd(f);
  if (!s.includes(from)) { if (base.length) continue; bad++; console.log('FAIL fault anchor missing: ' + name); continue; }
  if (compare((file, src) => (file === f ? src.replace(from, to) : src)).length) breaks++; else { bad++; console.log('NOT CAUGHT ' + name); }
}
console.log(`${breaks} breaks caught; ${base.length} divergences over ${rows.length} server villagers`);
if (bad) process.exit(1);
process.exit(0);
