// #13738 apipushcheck: the git-data API fallback against a fake gh, on a real temp repo (add, modify, delete, 100755).
import { apiPush } from './infra/apipush.mjs';
import * as Real from './infra/apipush.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
let fails = 0, caught = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
const d = mkdtempSync(join(tmpdir(), 'apipush-'));
const g = (...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@x.invalid', ...a], { cwd: d, encoding: 'utf8' });
g('init', '-q', '-b', 'master');
writeFileSync(join(d, 'a.txt'), 'one\n'); writeFileSync(join(d, 'gone.txt'), 'bye\n'); writeFileSync(join(d, 'run.sh'), '#!/bin/sh\n'); chmodSync(join(d, 'run.sh'), 0o755);
g('add', '-A'); g('commit', '-q', '-m', 'base'); g('update-ref', 'refs/remotes/origin/master', 'HEAD');
writeFileSync(join(d, 'a.txt'), 'two\n'); writeFileSync(join(d, 'new.bin'), Buffer.from([0, 1, 2, 255])); chmodSync(join(d, 'new.bin'), 0o755);
g('rm', '-q', 'gone.txt'); g('add', '-A'); g('commit', '-q', '-m', 'work\n\nbody line');
const run = async (M, remoteRef) => {
  const calls = []; const objs = new Map();
  // the fake gh really builds trees in a scratch object store so tree shas are comparable
  const gh = async (m, p, b) => {
    calls.push([m, p, b]);
    if (m === 'GET') { if (remoteRef) return { object: { sha: remoteRef } }; throw new Error('404'); }
    if (p.endsWith('/git/blobs')) return { sha: execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: d, input: Buffer.from(b.content, 'base64'), encoding: 'utf8' }).trim() };
    if (p.endsWith('/git/trees')) {
      const idx = join(d, '.git', 'fake-index');
      const env = { ...process.env, GIT_INDEX_FILE: idx };
      rmSync(idx, { force: true });
      execFileSync('git', ['read-tree', b.base_tree], { cwd: d, env });
      for (const e of b.tree) execFileSync('git', e.sha ? ['update-index', '--add', '--cacheinfo', `${e.mode},${e.sha},${e.path}`] : ['update-index', '--force-remove', e.path], { cwd: d, env });
      return { sha: execFileSync('git', ['write-tree'], { cwd: d, env, encoding: 'utf8' }).trim() };
    }
    if (p.endsWith('/git/commits')) return { sha: 'c'.repeat(40) };
    return {};
  };
  const r = await M.apiPush({ gh, git: (a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }), blob: (s) => execFileSync('git', ['cat-file', 'blob', s], { cwd: d }) }, 'work/1-x');
  return { r, calls };
};
const bad = async (M) => {
  const out = [];
  const { r, calls } = await M.run();
  if (!r.ok) out.push('not ok');
  const kinds = calls.filter((c) => c[0] !== 'GET').map((c) => c[1].split('/').pop());
  if (kinds.join() !== 'blobs,blobs,trees,commits,refs') out.push('call order ' + kinds);
  const tr = calls.find((c) => c[1].endsWith('/trees'))[2].tree;
  const del = tr.find((e) => e.path === 'gone.txt'); if (!del || del.sha !== null) out.push('deletion not null');
  const x = tr.find((e) => e.path === 'new.bin'); if (!x || x.mode !== '100755') out.push('mode lost');
  const cm = calls.find((c) => c[1].endsWith('/commits'))[2];
  if (cm.parents[0] !== g('rev-parse', 'origin/master').trim()) out.push('parent');
  if (!cm.message.startsWith('work\n\nbody line')) out.push('message');
  if (calls.find((c) => c[1].endsWith('/refs'))[0] !== 'POST') out.push('ref create');
  const { r2 } = await M.run2();
  if (r2.ok || !r2.moved) out.push('takeover overwritten');
  return out;
};
const mk = (A) => ({ run: () => run(A), run2: async () => { const x = await run(A, 'f'.repeat(40)); return { r2: x.r }; } });
const real = await bad(mk(Real)); ok(real.length === 0, 'real: ' + real);
const wrap = (f) => ({ apiPush: f });
const breaks = {
  'deletion dropped': wrap((D, r) => Real.apiPush({ ...D, gh: async (m, p, b) => D.gh(m, p, p.endsWith('/trees') ? { ...b, tree: b.tree.filter((e) => e.sha !== null) } : b) }, r)),
  'mode flattened': wrap((D, r) => Real.apiPush({ ...D, gh: async (m, p, b) => D.gh(m, p, p.endsWith('/trees') ? { ...b, tree: b.tree.map((e) => ({ ...e, mode: '100644' })) } : b) }, r)),
  'wrong parent': wrap((D, r) => Real.apiPush({ ...D, gh: async (m, p, b) => D.gh(m, p, p.endsWith('/commits') ? { ...b, parents: ['0'.repeat(40)] } : b) }, r)),
  'message dropped': wrap((D, r) => Real.apiPush({ ...D, gh: async (m, p, b) => D.gh(m, p, p.endsWith('/commits') ? { ...b, message: 'x' } : b) }, r)),
  'takeover overwritten': wrap(async (D, r) => { const ref = await D.gh('GET', 'x').catch(() => null); return Real.apiPush({ ...D, gh: async (m, p, b) => m === 'GET' ? Promise.reject(new Error('404')) : D.gh(m, p, b) }, r); }),
};
for (const [k, A] of Object.entries(breaks)) {
  let found = false;
  try { found = (await bad(mk(A))).length > 0; } catch { found = true; }
  if (found) caught++; else { fails++; console.log('NOT CAUGHT ' + k); }
}
rmSync(d, { recursive: true, force: true });
console.log(`apipushcheck: ${fails ? 'FAIL' : 'ok'}; ${caught} breaks caught`);
process.exit(fails ? 1 : 0);
