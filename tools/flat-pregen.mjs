#!/usr/bin/env node
// flat-pregen.mjs — #13607: runs the REAL 1.18.2 server (level-type flat, generator-settings = the preset as FlatChunkGeneratorConfig JSON)
// for each PresetsScreen preset and one custom string, force-loads a 7x7 chunk area at the origin to Status full and writes
// tools/golden/flat-golden-1.18.2.json: per chunk the block names (run-length, y-major) and the structure start keys.
//   node tools/flat-pregen.mjs [seed]      (needs jars/1.18.2/server.jar + java>=17; ~1 min per preset)
import * as fs from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readNBT, writeNBT } from './nbt.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const JAR = join(ROOT, 'jars', '1.18.2', 'server.jar');
const SEED = +((process.argv[1] && process.argv[1].endsWith('flat-pregen.mjs') ? process.argv[2] : '') || 1337), H0 = 3;   // seed arg only when run directly (flatnoise.mjs imports run())
// #14146: the 7x7 areas hold no structure start at all (village spacing is 34 chunks), so one wide scan of the all-structures preset records starts only.
export const SCAN_H = 24, SCAN_KEY = 'startscan';
const bare = (n) => (n.startsWith('minecraft:') ? n.slice(10) : n);
// [key, layers top-first [[h, block]], biome, structure_overrides|null, features, lakes]  (read from .decomp PresetsScreen; checked by flatpresetscheck)
export const CASES = {
  classic: [[[1, 'grass_block'], [2, 'dirt'], [1, 'bedrock']], 'plains', ['villages'], false, false],
  tunnelers: [[[1, 'grass_block'], [5, 'dirt'], [230, 'stone'], [1, 'bedrock']], 'windswept_hills', ['mineshafts', 'strongholds'], true, false],
  water: [[[90, 'water'], [5, 'gravel'], [5, 'dirt'], [5, 'stone'], [64, 'deepslate'], [1, 'bedrock']], 'deep_ocean', ['ocean_ruins', 'shipwrecks', 'ocean_monuments'], false, false],
  overworld: [[[1, 'grass_block'], [3, 'dirt'], [59, 'stone'], [1, 'bedrock']], 'plains', ['villages', 'mineshafts', 'pillager_outposts', 'ruined_portals', 'strongholds'], true, true],
  snowy: [[[1, 'snow'], [1, 'grass_block'], [3, 'dirt'], [59, 'stone'], [1, 'bedrock']], 'snowy_plains', ['villages', 'igloos'], false, false],
  pit: [[[1, 'grass_block'], [3, 'dirt'], [2, 'cobblestone']], 'plains', ['villages'], false, false],
  desert: [[[8, 'sand'], [52, 'sandstone'], [3, 'stone'], [1, 'bedrock']], 'desert', ['villages', 'desert_pyramids', 'mineshafts', 'strongholds'], true, false],
  redstone: [[[116, 'sandstone'], [3, 'stone'], [1, 'bedrock']], 'desert', [], false, false],
  void: [[[1, 'air']], 'the_void', [], true, false],
  custom: [[[2, 'oak_planks'], [3, 'red_sand'], [4, 'gold_block'], [1, 'bedrock']], 'badlands', null, false, false]
};
function unpack(data, plen, cells, minBits) {
  const out = new Uint16Array(cells); if (!data || plen <= 1) return out;
  const bits = Math.max(minBits, 32 - Math.clz32(plen - 1)), per = Math.floor(64 / bits), B = BigInt(bits), mask = (1n << B) - 1n; let i = 0;
  for (let w = 0; w < data.length && i < cells; w++) { let v = BigInt.asUintN(64, BigInt(data[w])); for (let k = 0; k < per && i < cells; k++) { out[i++] = Number(v & mask); v >>= B; } }
  return out;
}
// blocks: [[name,count],...] over y (world -64..319) major, then z, then x
function decode(nb, cx, cz) {
  const names = new Array(384 * 256).fill('air');
  for (const s of nb.sections) {
    const bs = s.block_states; if (!bs || s.Y < -4 || s.Y > 19) continue;
    const pal = bs.palette.map((p) => bare(p.Name)), cells = unpack(bs.data, pal.length, 4096, 4);
    for (let i = 0; i < 4096; i++) names[((s.Y + 4) * 16 << 8) + i] = pal[pal.length === 1 ? 0 : cells[i]];
  }
  const runs = []; for (const n of names) { const l = runs[runs.length - 1]; if (l && l[0] === n) l[1]++; else runs.push([n, 1]); }
  const st = nb.structures && nb.structures.starts ? Object.keys(nb.structures.starts).map(bare).sort() : [];
  return { cx, cz, runs, starts: st };
}
export async function run(key, port) {
  const scan = key === SCAN_KEY, H = scan ? SCAN_H : H0;
  const [layers, biome, sets, feat, lakes] = CASES[scan ? 'overworld' : key];
  const featOn = scan ? false : feat;
  const json = { biome: 'minecraft:' + biome, layers: layers.slice().reverse().map(([h, b]) => ({ block: 'minecraft:' + b, height: h })), features: featOn, lakes: scan ? false : lakes };
  if (sets) json.structure_overrides = sets.map((s) => 'minecraft:' + s);
  const OUT = join(process.env.TMPDIR || '/tmp', 'flatpregen-' + key);
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(join(OUT, 'eula.txt'), 'eula=true\n');
  fs.writeFileSync(join(OUT, 'server.properties'), ['level-seed=' + SEED, 'level-type=flat', 'level-name=world', 'online-mode=false', 'server-port=' + port,
    'max-tick-time=-1', 'view-distance=4', 'simulation-distance=4', 'generate-structures=true', 'sync-chunk-writes=true', 'enable-query=false', 'enable-rcon=false', ''].join('\n'));
  const start = () => {
    const srv = spawn('java', ['-Xmx2G', '-jar', JAR, 'nogui'], { cwd: OUT, stdio: ['pipe', 'pipe', 'pipe'] });
    let log = '', exited = false; const waiters = [];
    const onD = (d) => { log += d; for (const w of waiters.slice()) if (w.re.test(log)) { waiters.splice(waiters.indexOf(w), 1); w.res(); log = ''; } };
    srv.stdout.on('data', onD); srv.stderr.on('data', onD); srv.on('exit', () => { exited = true; });
    const wait = (re, ms) => new Promise((res, rej) => { waiters.push({ re, res }); setTimeout(() => rej(new Error('timeout ' + re)), ms); });
    const cmd = (c) => srv.stdin.write(c + '\n');
    return { srv, wait, cmd, isExited: () => exited };
  };
  // JsonOps cannot parse the biome / structure_overrides registry codecs ("Not a registry ops"), so the preset goes in through level.dat:
  // boot once to let the server write a default flat world, stop, patch the overworld generator settings, wipe the chunks, boot again.
  let sv = start(); await sv.wait(/Done \(/, 600000); sv.cmd('stop'); await new Promise((r) => (sv.isExited() ? r() : sv.srv.on('exit', r)));
  const ldp = join(OUT, 'world', 'level.dat'), ld = readNBT(fs.readFileSync(ldp)), st = ld.value.Data.WorldGenSettings.dimensions['minecraft:overworld'].generator.settings;
  st.biome = json.biome; st.layers = json.layers.map((l) => ({ block: l.block, height: { __t: 3, v: l.height } }));
  st.features = { __t: 1, v: featOn ? 1 : 0 }; st.lakes = { __t: 1, v: json.lakes ? 1 : 0 };
  if (sets) st.structure_overrides = json.structure_overrides; else { delete st.structure_overrides; if (st.__order) st.__order.splice(st.__order.indexOf('structure_overrides'), 1); }
  fs.writeFileSync(ldp, writeNBT(ld.name, ld.value, { gzip: true }));
  for (const d of ['region', 'entities', 'poi']) fs.rmSync(join(OUT, 'world', d), { recursive: true, force: true });
  sv = start(); const { srv, wait, cmd } = sv; const exited_ = sv.isExited;
  const REG = join(OUT, 'world', 'region');
  const chunk = (x, z) => {
    const p = join(REG, `r.${x >> 5}.${z >> 5}.mca`); if (!fs.existsSync(p)) return null;
    const raw = fs.readFileSync(p), i = ((x & 31) + (z & 31) * 32) * 4, off = (raw[i] << 16 | raw[i + 1] << 8 | raw[i + 2]) * 4096; if (!off) return null;
    try { return readNBT(raw.subarray(off + 5, off + 4 + raw.readInt32BE(off)), { plain: true }).value; } catch { return null; }
  };
  const want = []; for (let x = -H; x <= H; x++) for (let z = -H; z <= H; z++) want.push([x, z]);
  await wait(/Done \(/, 600000);
  // forceload caps one command at 256 chunks: tile the area in 15x15-chunk squares
  for (let x0 = -H; x0 <= H; x0 += 15) for (let z0 = -H; z0 <= H; z0 += 15) {
    const x1 = Math.min(H, x0 + 14), z1 = Math.min(H, z0 + 14); cmd(`forceload add ${x0 * 16} ${z0 * 16} ${x1 * 16 + 15} ${z1 * 16 + 15}`);
  }
  const isFull = (c) => c && String(c.Status || '').replace(/^minecraft:/, '') === 'full';
  for (let t = 0; t < (scan ? 200 : 40); t++) {
    await new Promise((r) => setTimeout(r, 5000)); const w = wait(/Saved the game/, 300000); cmd('save-all flush'); await w;
    const n = want.filter(([x, z]) => isFull(chunk(x, z))).length; console.log(key, 'full', n, '/', want.length); if (n >= want.length) break;
  }
  cmd('stop'); await new Promise((r) => (exited_() ? r() : srv.on('exit', r)));
  return { json, chunks: want.map(([x, z]) => chunk(x, z)).map((c, i) => (isFull(c) ? decode(c, want[i][0], want[i][1]) : null)).filter(Boolean).map((c) => (scan ? { cx: c.cx, cz: c.cz, starts: c.starts } : c)).filter((c) => !scan || c.starts.length), H, total: want.length };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const gp = join(ROOT, 'tools', 'golden', 'flat-golden-1.18.2.json');
  const out = fs.existsSync(gp) ? JSON.parse(fs.readFileSync(gp, 'utf8')) : { minecraft: '1.18.2', seed: SEED, cases: {} };
  let port = 25640; for (const k of [...Object.keys(CASES), SCAN_KEY]) { if (out.cases[k] && out.seed === SEED) continue; out.cases[k] = await run(k, port++); console.log(k, out.cases[k].chunks.length, 'chunks'); fs.writeFileSync(gp, JSON.stringify(out) + '\n'); }
  console.log('wrote golden');
}
