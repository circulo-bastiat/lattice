#!/usr/bin/env node
// c2meproof.mjs — #13384 C2ME-10 PROOF: chunk generation before the C2ME units vs now.
//   node tools/c2meproof.mjs --base <dir-of-older-checkout> [--pool 3] [--out docs/audits/c2me-proof-<date>.md]
//   node tools/c2meproof.mjs --emit --seeds a,b --slice k/n     (internal: one process, prints JSON)
// 6 fixed seeds x 400 chunks (20x20 around the origin). Every chunk is hashed (sections, biomes, heightmap,
// spawner/entity logs: same FNV-1a as chunkgenprofile.mjs) in BOTH trees; any difference names the chunk.
// "Pool" = N child processes each generating a slice of the chunks (a worker pool's job split; genColumn is a pure
// function of (seed,cx,cz), D-61). Peak memory = the largest child's peak RSS.
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
export const SEEDS = [1337, 42, -559038737, 7, 123456789, -2024];
export const R0 = -10, R1 = 9;   // 20 x 20 = 400
function hashColumn(col) {
  let h = 0x811c9dc5;
  const u32 = (v) => { h = Math.imul(h ^ (v & 255), 16777619); h = Math.imul(h ^ ((v >>> 8) & 255), 16777619); h = Math.imul(h ^ ((v >>> 16) & 255), 16777619); h = Math.imul(h ^ ((v >>> 24) & 255), 16777619); };
  const arr = (a) => { u32(a.length); for (let i = 0; i < a.length; i++) u32(a[i]); };
  u32(col.sec.length);
  for (const s of col.sec) { u32(s.u); u32(s.lu); if (s.u < 0) { u32(s.b); u32(s.n); arr(s.p); arr(s.d); } if (s.lu < 0) arr(s.l); }
  arr(col.hmap); arr(col.biome || []);
  const f32 = new Float32Array(1), i32 = new Int32Array(f32.buffer);
  const log = (L) => { L = L || []; u32(L.length); for (const e of L) { u32(e.length); for (const v of e) { if (Number.isInteger(v)) u32(v); else { f32[0] = v; u32(i32[0]); } } } };
  log(col.spawners); log(col.entities);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const has = (n) => process.argv.includes('--' + n);
const here = dirname(fileURLToPath(import.meta.url));

if (has('emit')) {
  const seeds = arg('seeds', SEEDS.join(',')).split(',').map(Number);
  const [k, n] = arg('slice', '0/1').split('/').map(Number);
  const M = loadEngine();
  const out = { hashes: {}, ms: 0, chunks: 0 };
  for (const seed of seeds) {
    M.Gen.init(seed, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
    const a = []; let i = 0;
    const t0 = performance.now();
    for (let cz = R0; cz <= R1; cz++) for (let cx = R0; cx <= R1; cx++, i++) {
      if (i % n !== k) continue;
      a.push(cx + ',' + cz + ':' + hashColumn(M.Gen.genColumn(cx, cz)));
    }
    out.ms += performance.now() - t0; out.chunks += a.length; out.hashes[seed] = a;
  }
  out.rssMB = process.resourceUsage().maxRSS / 1024;
  process.stdout.write('@@' + JSON.stringify(out) + '\n');
} else {
  const base = arg('base'); const pool = +arg('pool', 3);
  if (!base) throw new Error('--base <older checkout> required');
  const run = (root, n) => {
    const script = join(root, 'tools', 'c2meproof.mjs');
    const t0 = performance.now();
    const kids = [];
    for (let k = 0; k < n; k++) kids.push(new Promise((res) => {
      import('node:child_process').then(({ spawn }) => {
        const p = spawn(process.execPath, ['--max-old-space-size=4096', script, '--emit', '--slice', k + '/' + n]);
        let s = ''; p.stdout.on('data', (d) => (s += d)); p.stderr.on('data', (d) => process.stderr.write(d));
        p.on('close', () => { const m = s.split('\n').find((l) => l.startsWith('@@')); res(m ? JSON.parse(m.slice(2)) : null); });
      });
    }));
    return Promise.all(kids).then((rs) => {
      if (rs.some((r) => !r)) throw new Error('a generator process failed in ' + root);
      const hashes = {};
      for (const r of rs) for (const s in r.hashes) (hashes[s] = hashes[s] || []).push(...r.hashes[s]);
      const chunks = rs.reduce((a, r) => a + r.chunks, 0);
      return { hashes, wall: performance.now() - t0, cpuMs: rs.reduce((a, r) => a + r.ms, 0), chunks, rss: Math.max(...rs.map((r) => r.rssMB)) };
    });
  };
  const here_root = join(here, '..');
  (async () => {
    const res = {};
    // interleave A/B twice per mode and keep the faster, to damp host noise
    for (const n of [1, pool]) for (let rep = 0; rep < 2; rep++) for (const [name, root] of [['before', base], ['after', here_root]]) {
      const r = await run(root, n); const key = name + n;
      if (!res[key] || r.wall < res[key].wall) res[key] = r;
    }
    const cmp = (n) => {
      let bad = [], total = 0;
      const A = res['before' + n].hashes, B = res['after' + n].hashes;
      for (const s of SEEDS) {
        const ma = new Map(A[s].map((x) => x.split(':'))), mb = new Map(B[s].map((x) => x.split(':')));
        for (const [c, h] of mb) { total++; if (ma.get(c) !== h) bad.push(s + '@' + c); }
        if (ma.size !== mb.size) bad.push('seed ' + s + ' chunk count');
      }
      return { bad, total };
    };
    const c1 = cmp(1), cp = cmp(pool);
    const f = (x) => x.toFixed(2);
    const row = (label, n) => { const a = res['before' + n], b = res['after' + n]; return `| ${label} | ${f(a.wall / a.chunks * (n))} / ${f(a.wall / a.chunks)} | ${f(b.wall / b.chunks * n)} / ${f(b.wall / b.chunks)} | ${(a.wall / b.wall).toFixed(3)}x | ${Math.round(a.rss)} | ${Math.round(b.rss)} |`; };
    const same = !c1.bad.length && !cp.bad.length;
    const md = `# C2ME proof (#13384)\n\nDate: ${new Date().toISOString().slice(0, 10)}. ${SEEDS.length} seeds x 400 chunks = ${c1.total} chunks, each hashed (sections, biomes, heightmap, spawner/entity logs).\n\n` +
      `## Verdict: ${same ? 'IDENTICAL' : 'DIFFERENT'}\n\n- single process: ${c1.total - c1.bad.length}/${c1.total} chunks identical${c1.bad.length ? '; first differing: ' + c1.bad.slice(0, 10).join(' ') : ''}\n- pool of ${pool} processes: ${cp.total - cp.bad.length}/${cp.total} identical${cp.bad.length ? '; first differing: ' + cp.bad.slice(0, 10).join(' ') : ''}\n\n` +
      `## Speed (best of 2 interleaved runs)\n\n| mode | before cpu-ms/chunk / wall-ms/chunk | after cpu-ms/chunk / wall-ms/chunk | speedup (wall) | before peak RSS MB | after peak RSS MB |\n|---|---|---|---|---|---|\n${row('single', 1)}\n${row('pool ' + pool, pool)}\n\n` +
      `(cpu-ms/chunk shown as wall*n/chunks; peak RSS = largest child process.)\n`;
    const out = arg('out', join(here_root, 'docs', 'audits', 'c2me-proof-' + new Date().toISOString().slice(0, 10) + '.md'));
    mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, md); console.log(md);
    process.exit(same ? 0 : 2);
  })();
}
