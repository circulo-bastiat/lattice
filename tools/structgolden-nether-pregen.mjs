#!/usr/bin/env node
// structgolden-nether-pregen.mjs — #13604: writes tools/golden/structgolden-nether-1.18.2.json (the nether/end sets via forceload in each dimension; derived from structgolden-pregen.mjs)
// the sets at seed 1337. For a sample of candidate chunks (RandomSpreadStructurePlacement.getStartChunk, which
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
const OUT = join(process.env.TMPDIR || '/tmp', 'sgnpregen');
const SETS = ['nether_complexes', 'nether_fossils', 'end_cities', 'ruined_portals'];   // ruined_portals: asked in the Nether (its nether member)
const DIM = { nether_complexes: ['minecraft:the_nether', 'DIM-1'], nether_fossils: ['minecraft:the_nether', 'DIM-1'], end_cities: ['minecraft:the_end', 'DIM1'], ruined_portals: ['minecraft:the_nether', 'DIM-1'] };
const SEED = 1337;
const M = loadEngine({ dom: false }); M.Gen.init(SEED, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const ST = M.Structures;
M.Dim.cur = 'the_nether';   // only ruined_portals is dimension-mixed; the other sets are Nether/End-only and ignore it
// ── candidates: where the engine's biome allows a member (the interesting ones), plus a few that it does not (negatives)
const cands = [], tiles = [];
for (const set of ST.sets) {
  const nm = String(set.name).replace(/^minecraft:/, ''); if (!SETS.includes(nm)) continue;
  const pl = set.placement, o = [0, 0, 0, 0]; let pos = 0, neg = 0;
  const allow = () => true;
  if (nm === 'buried_treasures') {   // spacing 1: every chunk is a candidate, 1 % start: force-load the two beachiest 16x16 tiles
    const cnt = new Map();
    for (let cz = -200; cz < 200; cz++) for (let cx = -200; cx < 200; cx++) if (allow(cx, cz)) { const k = (cx >> 4) + ',' + (cz >> 4); cnt.set(k, (cnt.get(k) || 0) + 1); }
    const top = [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 2).map((e) => e[0].split(',').map(Number));
    for (const [tx, tz] of top) { tiles.push([tx * 16, tz * 16]); for (let cz = tz * 16; cz < tz * 16 + 16; cz++) for (let cx = tx * 16; cx < tx * 16 + 16; cx++) cands.push({ nm, si: set.index, rx: cx, rz: cz, cx, cz, allowed: allow(cx, cz), tile: true }); }
    continue;
  }
  const withStart = [], other = [];
  for (let rz = -16; rz <= 16; rz++) for (let rx = -16; rx <= 16; rx++) {
    pl.candidateOfRegion(SEED, rx, rz, o); const c = { nm, si: set.index, rx, rz, cx: o[0], cz: o[1] };
    if (ST.startsOfRegion(set.index, rx, rz).length) withStart.push(c); else if (allow(c.cx, c.cz)) { c.allowed = true; other.push(c); } else if ((rx + rz * 7) % 17 === 0) { c.allowed = false; other.push(c); }
  }
  withStart.forEach((c) => { c.allowed = true; });
  const dist = (c) => Math.abs(c.cx) + Math.abs(c.cz); withStart.sort((a, b) => dist(a) - dist(b)); other.sort((a, b) => dist(a) - dist(b));   // nearest the origin first: the cheapest chunks to generate
  const pick = withStart.slice(0, 16).concat(other.filter((c) => c.allowed).slice(0, 6));
  for (const c of pick) cands.push(c);
}
console.log('candidates', cands.length, SETS.map((s) => s + ':' + cands.filter((c) => c.nm === s).length).join(' '));
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'eula.txt'), 'eula=true\n');
writeFileSync(join(OUT, 'server.properties'), ['level-seed=' + SEED, 'level-type=minecraft\\:normal', 'level-name=world', 'online-mode=false', 'server-port=25613',
  'max-tick-time=-1', 'view-distance=4', 'simulation-distance=4', 'generate-structures=true', 'sync-chunk-writes=true', 'enable-query=false', 'enable-rcon=false', ''].join('\n'));
const srv = spawn('java', ['-Xmx3G', '-jar', JAR, 'nogui'], { cwd: OUT, stdio: ['pipe', 'pipe', 'pipe'] });
let log = '', exited = false; const waiters = [];
const onD = (d) => { require_fs.appendFileSync(join(OUT, 'srv.log'), d); log += d; for (const w of waiters.slice()) if (w.re.test(log)) { waiters.splice(waiters.indexOf(w), 1); w.res(); log = ''; } };
srv.stdout.on('data', onD); srv.stderr.on('data', onD); srv.on('exit', () => { exited = true; });
const wait = (re, ms) => new Promise((res, rej) => { waiters.push({ re, res }); setTimeout(() => rej(new Error('timeout ' + re)), ms); });
const cmd = (c) => srv.stdin.write(c + '\n');
const REG = join(OUT, 'world', 'region');
const chunkNBT = (x, z, cache, nm) => {
  const p = join(OUT, 'world', DIM[nm][1], 'region', `r.${x >> 5}.${z >> 5}.mca`); if (!existsSync(p)) return null;
  let raw = cache.get(p); if (!raw) { raw = readFileSync(p); cache.set(p, raw); }
  const i = ((x & 31) + (z & 31) * 32) * 4, off = (raw[i] << 16 | raw[i + 1] << 8 | raw[i + 2]) * 4096; if (!off) return null;
  const len = raw.readInt32BE(off);
  try { return readNBT(raw.subarray(off + 5, off + 4 + len), { plain: true }).value; } catch { return null; }
};
await wait(/Done \(/, 600000); console.log('server booted');
for (const c of cands) cmd(`execute in ${DIM[c.nm][0]} run forceload add ${c.cx * 16} ${c.cz * 16}`);
for (const [x, z] of tiles) cmd(`forceload add ${x * 16} ${z * 16} ${x * 16 + 255} ${z * 16 + 255}`);
let n = 0;
for (let t = 0; t < 40; t++) {
  await new Promise((r) => setTimeout(r, 10000)); const w = wait(/Saved the game/, 1500000); cmd('save-all flush'); await w;
  const cache = new Map(); n = cands.filter((c) => { const t = String((chunkNBT(c.cx, c.cz, cache, c.nm) || {}).Status || 'empty').replace('minecraft:', ''); return t !== 'empty'; }).length;   // a chunk's starts are final from structure_starts on
  console.log('full', n, '/', cands.length); if (n >= cands.length) break;
}
cmd('stop'); await new Promise((r) => (exited ? r() : srv.on('exit', r)));
const cache = new Map(); const rows = [];
for (const c of cands) {
  const ch = chunkNBT(c.cx, c.cz, cache, c.nm); if (!ch) { console.log('MISSING', c.cx, c.cz); continue; }
  const st = ch.structures || ch.Level?.Structures || {}, starts = st.starts || st.Starts || {};
  const here = []; for (const k of Object.keys(starts)) {
    const s = starts[k]; if (!s || s.id === 'INVALID') continue;
    here.push({ id: k.replace(/^minecraft:/, ''), cx: Number(s.ChunkX), cz: Number(s.ChunkZ), pieces: (s.Children || []).map((p) => ({ id: String(p.id), bb: Array.from(p.BB) })) });
  }
  rows.push({ status: String(ch.Status || ''), set: c.nm, rx: c.rx, rz: c.rz, cx: c.cx, cz: c.cz, starts: here });
}
writeFileSync(join(ROOT, 'tools', 'golden', 'structgolden-nether-1.18.2.json'), JSON.stringify({ seed: SEED, minecraft: '1.18.2', rows }) + '\n');
console.log('wrote', rows.length, 'rows,', rows.filter((r) => r.starts.length).length, 'with starts');
process.exit(0);
