#!/usr/bin/env node
// mapstatecolorreal13616check.mjs — #13616: map colour of EVERY block state, measured against the REAL 1.18.2 server classes
// (tools/referee/lockstep/MapDump.java bootstraps the server jar and reads each state's MapColor id), vs src/07pq_mapblockcolor.js stateColor.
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
const T = mkdtempSync(join(tmpdir(), 'mapdump-'));
const sh = (c, a, o = {}) => { const r = spawnSync(c, a, { encoding: 'utf8', maxBuffer: 1 << 28, ...o }); if (r.status !== 0) { console.log('FAIL ' + c + ' ' + (r.stderr || '').slice(0, 400)); process.exit(1); } return r.stdout; };
sh('unzip', ['-qo', JAR, '-d', T + '/x']);
copyFileSync(T + '/x/META-INF/versions/1.18.2/server-1.18.2.jar', T + '/s.jar');
spawnSync('zip', ['-qd', T + '/s.jar', 'META-INF/*.SF', 'META-INF/*.RSA', 'META-INF/*.DSA']);
const libs = sh('find', [T + '/x/META-INF/libraries', '-name', '*.jar']).trim().split('\n');
const CP = [...libs, T + '/s.jar'].join(':');
sh('javac', ['-cp', CP, '-d', T + '/out', join(ROOT, 'tools/referee/lockstep/MapDump.java')]);
const rows = sh('java', ['-cp', T + '/out:' + CP, 'MapDump']).trim().split('\n').map((l) => l.split('\t'));
const SRC = readFileSync(join(ROOT, 'src/07pq_mapblockcolor.js'), 'utf8');
const load = (code) => { const MC = {}; vm.runInNewContext(code, { MCL: { MapContent: MC } }); return MC; };
const bad = (MC) => { const f = []; for (const [id, n, p, c] of rows) if (MC.stateColor(n, p) !== +c) f.push(n + '[' + p + '] engine ' + MC.stateColor(n, p) + ' server ' + c); return f; };
let fails = 0, breaks = 0;
if (rows.length < 20000) { console.log('FAIL only ' + rows.length + ' states from the server'); fails++; }
const f0 = bad(load(SRC));
if (f0.length) { fails++; console.log('FAIL ' + f0.length + ' states differ, e.g. ' + f0.slice(0, 5).join(' | ')); }
for (const [name, a, b] of [['log side', 'spruce_log: 26', 'spruce_log: 34'], ['bed head', "p.part === 'head'", "p.part === 'foot'"], ['table', 'deepslate:59', 'deepslate:11'], ['axis', "p.axis !== 'y'", "p.axis === 'q'"]]) {
  if (!SRC.includes(a)) { fails++; console.log('FAIL break anchor ' + name); continue; }
  if (bad(load(SRC.replace(a, b))).length > 0) breaks++; else { fails++; console.log('FAIL break not caught: ' + name); }
}
console.log(`${rows.length} real-server states, ${fails} fails, ${breaks} breaks caught`);
process.exit(fails ? 1 : 0);
