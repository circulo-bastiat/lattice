#!/usr/bin/env node
// mappalettereal13616check.mjs — #13616: MapColor base RGB table + brightness shading + map byte packing, measured against the REAL
// 1.18.2 server (tools/referee/lockstep/MapPalette.java: MaterialColor.getColorFromPackedId for all 256 map bytes, and every MapColor's rgb + packed byte per brightness)
// vs src/07pq_mapblockcolor.js (PALETTE, renderColor, mapByte).
import './referee/lockstep/jdk.mjs';
import { readFileSync, mkdtempSync, existsSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const JAR = join(ROOT, 'jars/1.18.2/server.jar');
if (!existsSync(JAR)) { console.log('SKIP no jars/1.18.2/server.jar'); process.exit(0); }
const T = mkdtempSync(join(tmpdir(), 'mappal-'));
const sh = (c, a) => { const r = spawnSync(c, a, { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.status !== 0) { console.log('FAIL ' + c + ' ' + (r.stderr || '').slice(0, 400)); process.exit(1); } return r.stdout; };
sh('unzip', ['-qo', JAR, '-d', T + '/x']);
copyFileSync(T + '/x/META-INF/versions/1.18.2/server-1.18.2.jar', T + '/s.jar');
spawnSync('zip', ['-qd', T + '/s.jar', 'META-INF/*.SF', 'META-INF/*.RSA', 'META-INF/*.DSA']);
const libs = sh('find', [T + '/x/META-INF/libraries', '-name', '*.jar']).trim().split('\n');
const CP = [...libs, T + '/s.jar'].join(':');
sh('javac', ['-cp', CP, '-d', T + '/out', join(ROOT, 'tools/referee/lockstep/MapPalette.java')]);
const out = sh('java', ['-cp', T + '/out:' + CP, 'MapPalette']).split('\n').map((l) => l.replace(/^\[[^\]]*\] \[[^\]]*\]: \[STDOUT\]: /, ''));
const packed = [], cols = [];
for (const l of out) { const p = l.split('\t'); if (p[0] === 'C') cols.push(p.slice(1).map(Number)); else if (p.length === 2 && /^\d+$/.test(p[0])) packed[+p[0]] = +p[1]; }
const SRC = readFileSync(join(ROOT, 'src/07pq_mapblockcolor.js'), 'utf8');
const load = (code) => { const MC = {}; vm.runInNewContext(code, { MCL: { MapContent: MC } }); return MC; };
const bad = (MC) => {
  const f = [];
  for (let b = 0; b < 256; b++) if ((MC.renderColor(b) | 0) !== packed[b]) f.push('byte ' + b + ' engine ' + (MC.renderColor(b) | 0) + ' server ' + packed[b]);
  for (const [id, rgb, , byte] of cols) { if (MC.PALETTE[id] !== undefined && MC.PALETTE[id] !== rgb && id) f.push('rgb ' + id); if (id && id < MC.PALETTE.length && MC.mapByte(id, byte & 3) !== byte) f.push('byte pack ' + id); }
  return f;
};
let fails = 0, breaks = 0;
if (packed.length !== 256 || cols.length < 4 * 60) { console.log('FAIL server rows ' + packed.length + ' / ' + cols.length); process.exit(1); }
const f0 = bad(load(SRC));
if (f0.length) { fails++; console.log('FAIL ' + f0.length + ' differ, e.g. ' + f0.slice(0, 5).join(' | ')); }
for (const [name, a, b] of [['palette', '8368696,16247203', '8368697,16247203'], ['brightness', 'BRI = [180, 220, 255, 135]', 'BRI = [180, 220, 255, 136]'], ['pack', '(id << 2) | (bri & 3)', '(id << 2) | (bri & 1)'], ['alpha', '0xFF000000 |', '0xFE000000 |']]) {
  if (!SRC.includes(a)) { fails++; console.log('FAIL break anchor ' + name); continue; }
  if (bad(load(SRC.replace(a, b))).length > 0) breaks++; else { fails++; console.log('FAIL break not caught: ' + name); }
}
console.log(`${packed.length} map bytes (real server), ${fails} fails, ${breaks} breaks caught`);
process.exit(fails ? 1 : 0);
