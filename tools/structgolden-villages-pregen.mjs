#!/usr/bin/env node
// structgolden-villages-pregen.mjs — #13605 (from structgolden-pregen.mjs): writes tools/golden/structgolden-villages-1.18.2.json, the REAL 1.18.2 server's answer for
// the ocean structure sets at seed 1337. For a sample of candidate chunks (RandomSpreadStructurePlacement.getStartChunk, which
// structgolden-ocean.mjs already proves equals java.util.Random's) it force-loads the chunk on the real server, reads
// structures.starts from the saved region file, and records, per candidate, which of the set's structures started and every
// piece's bounding box. The offline check structgolden-ocean.mjs compares the engine against that file.
//   node tools/structgolden-pregen.mjs      (needs jars/1.18.2/server.jar, `node tools/pregen-fetch.mjs`; ~5-10 min)
import * as require_fs from 'node:fs';
import { existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readNBT } from './nbt.mjs';
import { loadEngine } from './loadsrc.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const JAR = join(ROOT, 'jars', '1.18.2', 'server.jar');
const OUT = join(process.env.TMPDIR || '/tmp', 'sgvpregen');
const SEED = 1337;
const M = loadEngine({ dom: false }); M.Gen.init(SEED, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const ST = M.Structures;
// ── candidates: per village variant 6 regions where the engine starts one, plus 8 regions where it does not (negatives)
const cands = [], tiles = [];
{
  const set = ST.sets.find((x) => String(x.name) === 'villages'), pl = set.placement, o = [0, 0, 0, 0];
  const per = {}, neg = [];
  for (let rz = -16; rz <= 16; rz++) for (let rx = -16; rx <= 16; rx++) {
    pl.candidateOfRegion(SEED, rx, rz, o); const c = { nm: 'villages', si: set.index, rx, rz, cx: o[0], cz: o[1] };
    const st = ST.startsOfRegion(set.index, rx, rz);
    if (st.length) { const k = st[0].def.name; (per[k] = per[k] || []).push(c); } else if ((rx * 3 + rz * 5) % 9 === 0) neg.push(c);
  }
  for (const k of Object.keys(per)) for (const c of per[k].slice(0, 6)) cands.push(c);
  for (const c of neg.slice(0, 8)) cands.push(c);
}
console.log('candidates', cands.length);
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'eula.txt'), 'eula=true\n');
writeFileSync(join(OUT, 'server.properties'), ['level-seed=' + SEED, 'level-type=minecraft\\:normal', 'level-name=world', 'online-mode=false', 'server-port=25612',
  'max-tick-time=-1', 'view-distance=4', 'simulation-distance=4', 'generate-structures=true', 'sync-chunk-writes=true', 'enable-query=false', 'enable-rcon=false', ''].join('\n'));
const srv = spawn('java', ['-Xmx3G', '-jar', JAR, 'nogui'], { cwd: OUT, stdio: ['pipe', 'pipe', 'pipe'] });
let log = '', exited = false; const waiters = [];
const onD = (d) => { require_fs.appendFileSync(join(OUT, 'srv.log'), d); log += d; for (const w of waiters.slice()) if (w.re.test(log)) { waiters.splice(waiters.indexOf(w), 1); w.res(); log = ''; } };
srv.stdout.on('data', onD); srv.stderr.on('data', onD); srv.on('exit', () => { exited = true; });
const wait = (re, ms) => new Promise((res, rej) => { waiters.push({ re, res }); setTimeout(() => rej(new Error('timeout ' + re)), ms); });
const cmd = (c) => srv.stdin.write(c + '\n');
const REG = join(OUT, 'world', 'region');
const chunkNBT = (x, z, cache) => {
  const p = join(REG, `r.${x >> 5}.${z >> 5}.mca`); if (!existsSync(p)) return null;
  let raw = cache.get(p); if (!raw) { raw = readFileSync(p); cache.set(p, raw); }
  const i = ((x & 31) + (z & 31) * 32) * 4, off = (raw[i] << 16 | raw[i + 1] << 8 | raw[i + 2]) * 4096; if (!off) return null;
  const len = raw.readInt32BE(off);
  try { return readNBT(raw.subarray(off + 5, off + 4 + len), { plain: true }).value; } catch { return null; }
};
await wait(/Done \(/, 600000); console.log('server booted');
for (const c of cands) if (!c.tile) cmd(`forceload add ${c.cx * 16} ${c.cz * 16}`);
for (const [x, z] of tiles) cmd(`forceload add ${x * 16} ${z * 16} ${x * 16 + 255} ${z * 16 + 255}`);
let n = 0;
for (let t = 0; t < 40; t++) {
  await new Promise((r) => setTimeout(r, 10000)); const w = wait(/Saved the game/, 1500000); cmd('save-all flush'); await w;
  const cache = new Map(); n = cands.filter((c) => (chunkNBT(c.cx, c.cz, cache) || {}).Status === 'full' || ((chunkNBT(c.cx, c.cz, cache) || {}).Status || '').endsWith('full')).length;
  console.log('full', n, '/', cands.length); if (n >= cands.length) break;
}
cmd('stop'); await new Promise((r) => (exited ? r() : srv.on('exit', r)));
const cache = new Map(); const rows = [];
for (const c of cands) {
  const ch = chunkNBT(c.cx, c.cz, cache); if (!ch) { console.log('MISSING', c.cx, c.cz); continue; }
  const st = ch.structures || ch.Level?.Structures || {}, starts = st.starts || st.Starts || {};
  const here = []; for (const k of Object.keys(starts)) {
    const s = starts[k]; if (!s || s.id === 'INVALID') continue;
    here.push({ id: k.replace(/^minecraft:/, ''), cx: Number(s.ChunkX), cz: Number(s.ChunkZ), pieces: (s.Children || []).map((p) => ({ id: String(p.id), bb: Array.from(p.BB), tpl: p.pool_element ? String(p.pool_element.location || '').replace(/^minecraft:/, '') : null, rot: p.rotation === undefined ? null : String(p.rotation), pos: [p.PosX, p.PosY, p.PosZ], gd: p.ground_level_delta })) });   // #13605: template, rotation and origin per piece (a zombie variant is told by its template path)
  }
  rows.push({ set: c.nm, rx: c.rx, rz: c.rz, cx: c.cx, cz: c.cz, starts: here });
}
writeFileSync(join(ROOT, 'tools', 'golden', 'structgolden-villages-1.18.2.json'), JSON.stringify({ seed: SEED, minecraft: '1.18.2', rows }) + '\n');
console.log('wrote', rows.length, 'rows,', rows.filter((r) => r.starts.length).length, 'with starts');
