#!/usr/bin/env node
// worldtype-pregen.mjs — #13606: runs the REAL 1.18.2 server at seed 1337 with level-type amplified, then largebiomes (GeneratorOptions' switch takes ONLY the bare names "amplified"/"largebiomes"; "minecraft:x" silently gives the DEFAULT world),
// force-loads a few small areas to Status full and writes tools/golden/worldtype-golden-1.18.2.json: per chunk, the top
// non-air block y of each of its 256 columns and the biome at that y (quart), as the real game generated them.
//   node tools/worldtype-pregen.mjs      (needs jars/1.18.2/server.jar + java>=17; ~3-6 min)
import * as fs from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readNBT } from './nbt.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const JAR = join(ROOT, 'jars', '1.18.2', 'server.jar');
const SEED = 1337, TYPES = ['amplified', 'large_biomes'];
export const AREAS = [{ cx: 0, cz: 0, h: 3 }, { cx: -40, cz: 30, h: 3 }, { cx: 60, cz: -50, h: 3 }, { cx: 150, cz: 150, h: 3 }];
const bare = (n) => (n.startsWith('minecraft:') ? n.slice(10) : n);
function unpack(data, plen, cells, minBits) {
  const out = new Uint16Array(cells); if (!data || plen <= 1) return out;
  const bits = Math.max(minBits, 32 - Math.clz32(plen - 1)), per = Math.floor(64 / bits), B = BigInt(bits), mask = (1n << B) - 1n; let i = 0;
  for (let w = 0; w < data.length && i < cells; w++) { let v = BigInt.asUintN(64, BigInt(data[w])); for (let k = 0; k < per && i < cells; k++) { out[i++] = Number(v & mask); v >>= B; } }
  return out;
}
const AIR = /^(air|cave_air|void_air)$/;
function decode(nb, cx, cz) {
  const top = new Array(256).fill(-999), bioAt = new Map();
  for (const s of nb.sections.slice().sort((a, b) => b.Y - a.Y)) {
    const bs = s.block_states; if (!bs) continue;
    const pal = bs.palette.map((p) => bare(p.Name)), cells = unpack(bs.data, pal.length, 4096, 4);
    if (s.biomes) { const bp = s.biomes.palette.map(bare), bd = unpack(s.biomes.data, bp.length, 64, 1); for (let q = 0; q < 64; q++) bioAt.set((s.Y << 6) + q, bp[bp.length === 1 ? 0 : bd[q]]); }
    for (let yy = 15; yy >= 0; yy--) for (let i = yy << 8; i < (yy << 8) + 256; i++) {
      const ci = i & 255; if (top[ci] !== -999) continue;
      if (!AIR.test(pal[pal.length === 1 ? 0 : cells[i]])) top[ci] = (s.Y << 4) + yy;
    }
  }
  const bio = top.map((wy, ci) => { const z = ci >> 4, x = ci & 15; return bioAt.get(((wy >> 4) << 6) + (((wy >> 2) & 3) << 4) + ((z >> 2) << 2) + (x >> 2)) || '?'; });
  return { cx, cz, top, bio };
}
async function run(type, port) {
  const OUT = join(process.env.TMPDIR || '/tmp', 'wtpregen-' + type);
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(join(OUT, 'eula.txt'), 'eula=true\n');
  fs.writeFileSync(join(OUT, 'server.properties'), ['level-seed=' + SEED, 'level-type=' + (type === 'large_biomes' ? 'largebiomes' : type), 'level-name=world', 'online-mode=false', 'server-port=' + port,
    'max-tick-time=-1', 'view-distance=4', 'simulation-distance=4', 'generate-structures=true', 'sync-chunk-writes=true', 'enable-query=false', 'enable-rcon=false', ''].join('\n'));
  const srv = spawn('java', ['-Xmx3G', '-jar', JAR, 'nogui'], { cwd: OUT, stdio: ['pipe', 'pipe', 'pipe'] });
  let log = '', exited = false; const waiters = [];
  const onD = (d) => { log += d; for (const w of waiters.slice()) if (w.re.test(log)) { waiters.splice(waiters.indexOf(w), 1); w.res(); log = ''; } };
  srv.stdout.on('data', onD); srv.stderr.on('data', onD); srv.on('exit', () => { exited = true; });
  const wait = (re, ms) => new Promise((res, rej) => { waiters.push({ re, res }); setTimeout(() => rej(new Error('timeout ' + re)), ms); });
  const cmd = (c) => srv.stdin.write(c + '\n');
  const REG = join(OUT, 'world', 'region'), cache = new Map();
  const chunk = (x, z) => {
    const p = join(REG, `r.${x >> 5}.${z >> 5}.mca`); if (!fs.existsSync(p)) return null;
    const raw = fs.readFileSync(p), i = ((x & 31) + (z & 31) * 32) * 4, off = (raw[i] << 16 | raw[i + 1] << 8 | raw[i + 2]) * 4096; if (!off) return null;
    try { return readNBT(raw.subarray(off + 5, off + 4 + raw.readInt32BE(off)), { plain: true }).value; } catch { return null; }
  };
  const want = []; for (const a of AREAS) for (let x = a.cx - a.h; x <= a.cx + a.h; x++) for (let z = a.cz - a.h; z <= a.cz + a.h; z++) want.push([x, z]);
  await wait(/Done \(/, 600000);
  for (const a of AREAS) cmd(`forceload add ${(a.cx - a.h) * 16} ${(a.cz - a.h) * 16} ${(a.cx + a.h) * 16 + 15} ${(a.cz + a.h) * 16 + 15}`);
  const isFull = (c) => c && String(c.Status || '').replace(/^minecraft:/, '') === 'full';
  for (let t = 0; t < 60; t++) {
    await new Promise((r) => setTimeout(r, 8000)); const w = wait(/Saved the game/, 600000); cmd('save-all flush'); await w;
    const n = want.filter(([x, z]) => isFull(chunk(x, z))).length; console.log(type, 'full', n, '/', want.length); if (n >= want.length) break;
  }
  cmd('stop'); await new Promise((r) => (exited ? r() : srv.on('exit', r)));
  const rows = []; for (const [x, z] of want) { const c = chunk(x, z); if (isFull(c)) rows.push(decode(c, x, z)); }
  return rows;
}
const out = { seed: SEED, minecraft: '1.18.2', types: {} };
let port = 25630; for (const t of TYPES) { out.types[t] = await run(t, port++); console.log(t, out.types[t].length, 'chunks'); }
fs.writeFileSync(join(ROOT, 'tools', 'golden', 'worldtype-golden-1.18.2.json'), JSON.stringify(out) + '\n');
console.log('wrote golden');
