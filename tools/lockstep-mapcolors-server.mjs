#!/usr/bin/env node
// lockstep_mapcolors_server -- #13616: MC.updateColors (FilledMapItem.updateColors) vs the REAL 1.18.2 server. A fake player holds unlocked blank maps (scale 0,1,2)
// on a flat scripted world (referee/lockstep/mapcolorsscene.mjs); the server's map_N.dat colour bytes are compared with the engine's updateColors over the SAME
// scene, byte for byte (all 16384 pixels per map). Then each injected engine fault must produce a divergence ("breaks caught").
// No server.jar: SKIP, exit 0.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { makeEnv } from './referee/lockstep/mapcolorsscene.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const jarsDir = process.env.MCLITE_JARS || (process.env.MCLITE_ROOT ? join(process.env.MCLITE_ROOT, 'jars') : join(ROOT, 'jars'));
if (!existsSync(join(jarsDir, '1.18.2', 'server.jar')) && !existsSync(join(jarsDir, '1.18.2.server.jar'))) { console.log('lockstep_mapcolors_server: SKIP (no 1.18.2 server.jar)'); process.exit(0); }
const { runMapColors } = await import('./referee/runmapcolors.mjs');
let rows = await runMapColors();
const A = readFileSync(join(ROOT, 'src/07pm_mapcontent.js'), 'utf8'), B = readFileSync(join(ROOT, 'src/07pq_mapblockcolor.js'), 'utf8');
const load = (b) => { const NS = { sineIdx: () => 0 }; vm.runInNewContext(A + '\n' + b, { MCL: NS }); return NS.MapContent; };
const BOT = { x: 5.5, z: 5.5 };
function compare(MC) {
  const out = [];
  for (const r of rows) {
    const srv = Buffer.from(r.colors, 'base64'), env = makeEnv(MC), m = { scale: r.scale, centerX: 0, centerZ: 0, colors: new Uint8Array(16384) }, t = { n: 0 };
    for (let i = 0; i < 48; i++) MC.updateColors(env, m, t, BOT.x, BOT.z);
    let n = 0, first = -1; for (let i = 0; i < 16384; i++) if (m.colors[i] !== srv[i]) { n++; if (first < 0) first = i; }
    if (n) out.push(`map ${r.id} scale ${r.scale}: ${n} of 16384 pixel bytes differ (first x ${first % 128} z ${first >> 7}: server ${srv[first]} engine ${m.colors[first]})`);
    if (r.locked) out.push(`map ${r.id} unexpectedly locked`);
  }
  return out;
}
let base = compare(load(B));
if (base.length) { console.log('(server timing under load? re-running once) ' + base[0]); rows = await runMapColors(); base = compare(load(B)); }
for (const d of base) console.log('DIVERGENCE ' + d);
let bad = base.length;
if (rows.some((r) => r.nonzero < 1000)) { bad++; console.log('FAIL: a server map is nearly blank - nothing was compared'); }
const FAULTS = [
  ['high', 'd > 0.6 ? 2 : d < -0.6 ? 0 : 1; }\n        prevH', 'd > 0.6 ? 0 : d < -0.6 ? 2 : 1; }\n        prevH'],
  ['water', 'e < 0.5 ? 2 : e > 0.9 ? 0 : 1; }\n        else', 'e < 0.5 ? 1 : e > 0.9 ? 0 : 1; }\n        else'],
  ['depth', 'depth++; } while', 'depth += 2; } while'],
  ['prev', 'prevH = hsum;', 'prevH = 0;'],
  ['checker', '!edge || ((x + z) & 1) !== 0', 'true'],
  ['edge', '(r - 2) * (r - 2)', '(r - 3) * (r - 3)'],
  ['avg', 'hsum += y / (sc * sc);', 'hsum += y / sc;'],
];
let breaks = 0;
for (const [name, from, to] of FAULTS) {
  if (!B.includes(from)) { bad++; console.log('FAIL fault anchor missing: ' + name); continue; }
  if (compare(load(B.replace(from, to))).length) breaks++; else { bad++; console.log('NOT CAUGHT ' + name); }
}
console.log(`${breaks} breaks caught; ${base.length} divergences over ${rows.length} maps on the real server`);
if (bad) process.exit(1);
process.exit(0);
