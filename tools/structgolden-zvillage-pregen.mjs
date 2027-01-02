#!/usr/bin/env node
// structgolden-zvillage-pregen.mjs — #14752: the REAL 1.18.2 server's zombie villages of all five types on FLAT ground (seed 1337).
// Flat world, one biome per server run, so vanilla's heights are the constant the engine can be given exactly and every piece's
// template, rotation and box must match. Candidates: chunks where the engine starts a zombie village; the server confirms them.
// Writes tools/golden/structgolden-zvillage-1.18.2.json. Needs java and jars/1.18.2/server.jar (`node tools/pregen-fetch.mjs`).
import { existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readNBT, writeNBT, TAG } from './nbt.mjs';
import { flatVillages, VARIANTS, TOP } from './zvillage-engine.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const JAR = join(ROOT, 'jars', '1.18.2', 'server.jar');
const SEED = 1337, PER = 4;
const rows = [];
let port = 25640;
for (const [v, biome] of VARIANTS) {
  const F = flatVillages(SEED, biome), cands = [];
  for (let r = 1; r < 60 && cands.length < PER; r++) for (let rz = -r; rz <= r && cands.length < PER; rz++) for (let rx = -r; rx <= r && cands.length < PER; rx++) {
    if (Math.max(Math.abs(rx), Math.abs(rz)) !== r) continue;
    const s = F.start(rx, rz); if (s && s.zombie) cands.push({ rx, rz, cx: s.cx, cz: s.cz });
  }
  const dir = join(process.env.TMPDIR || '/tmp', 'sgzv-' + v); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'eula.txt'), 'eula=true\n');
  writeFileSync(join(dir, 'server.properties'), ['level-seed=' + SEED, 'level-type=flat', 'level-name=world', 'online-mode=false',
    'server-port=' + port++, 'max-tick-time=-1', 'view-distance=4', 'simulation-distance=4', 'generate-structures=true', 'sync-chunk-writes=true', ''].join('\n'));
  // server.properties' generator-settings cannot name a biome in 1.18.2 ("Not a registry ops"): boot once, rewrite the flat settings in level.dat, boot again
  let srv, exited, wait;
  const boot = async () => {
    srv = spawn('java', ['-Xmx2G', '-jar', JAR, 'nogui'], { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] });
    let log = ''; exited = false; const waiters = [];
    const onD = (d) => { log += d; for (const w of waiters.slice()) if (w.re.test(log)) { waiters.splice(waiters.indexOf(w), 1); clearTimeout(w.t); w.res(); log = ''; } };
    srv.stdout.on('data', onD); srv.stderr.on('data', onD); srv.on('exit', () => { exited = true; });
    wait = (re, ms) => new Promise((res, rej) => { const w = { re, res }; w.t = setTimeout(() => rej(new Error('timeout ' + re)), ms); waiters.push(w); });
    await wait(/Done \(/, 300000);
  };
  const stop = async () => { srv.stdin.write('stop\n'); await new Promise((r) => (exited ? r() : srv.on('exit', r))); };
  await boot(); await stop();
  const lp = join(dir, 'world', 'level.dat'), lv = readNBT(readFileSync(lp));
  const set = lv.value.Data.WorldGenSettings.dimensions['minecraft:overworld'].generator.settings;
  set.biome = 'minecraft:' + biome; set.structure_overrides = ['minecraft:villages'].slice(0, 1); set.structure_overrides.__et = TAG.STRING;
  set.layers = [['bedrock', 1], ['stone', TOP + 64 - 1], ['grass_block', 1]].map(([b, h]) => ({ block: 'minecraft:' + b, height: { __t: TAG.INT, v: h } })); set.layers.__et = TAG.COMPOUND;
  writeFileSync(lp, writeNBT(lv.name, lv.value, { gzip: true }));
  for (const d of ['region', 'level.dat_old', 'data']) rmSync(join(dir, 'world', d), { recursive: true, force: true });
  await boot();
  const chunkNBT = (x, z) => {
    const p = join(dir, 'world', 'region', `r.${x >> 5}.${z >> 5}.mca`); if (!existsSync(p)) return null;
    const raw = readFileSync(p), i = ((x & 31) + (z & 31) * 32) * 4, off = (raw[i] << 16 | raw[i + 1] << 8 | raw[i + 2]) * 4096; if (!off) return null;
    try { return readNBT(raw.subarray(off + 5, off + 4 + raw.readInt32BE(off)), { plain: true }).value; } catch { return null; }
  };
  for (const c of cands) srv.stdin.write(`forceload add ${c.cx * 16} ${c.cz * 16}\n`);
  for (let t = 0; t < 30; t++) {
    await new Promise((r) => setTimeout(r, 3000)); const w = wait(/Saved the game/, 300000); srv.stdin.write('save-all flush\n'); await w;
    if (cands.every((c) => String((chunkNBT(c.cx, c.cz) || {}).Status).endsWith('full'))) break;
  }
  await stop();
  for (const c of cands) {
    const ch = chunkNBT(c.cx, c.cz); if (!ch) throw new Error('no chunk ' + c.cx + ',' + c.cz);
    const st = (ch.structures || {}).starts || {};
    const here = Object.keys(st).filter((k) => st[k] && st[k].id !== 'INVALID').map((k) => ({ id: k.replace(/^minecraft:/, ''),
      pieces: (st[k].Children || []).map((p) => ({ tpl: p.pool_element ? String(p.pool_element.location || '').replace(/^minecraft:/, '') : null, rot: p.rotation === undefined ? null : String(p.rotation), bb: Array.from(p.BB) })) }));
    rows.push({ variant: v, biome, rx: c.rx, rz: c.rz, cx: c.cx, cz: c.cz, starts: here });
  }
  console.log(v, cands.length, 'candidates,', rows.filter((r) => r.variant === v && r.starts.length).length, 'server starts');
}
writeFileSync(join(ROOT, 'tools', 'golden', 'structgolden-zvillage-1.18.2.json'), JSON.stringify({ seed: SEED, minecraft: '1.18.2', top: TOP, rows }) + '\n');
