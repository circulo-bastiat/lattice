#!/usr/bin/env node
// lithiumbench.mjs — #13378 LITHIUM-6 PROOF: whole-tick before/after on identical worlds.
//   node tools/lithiumbench.mjs [--ticks N] [--reps R] [--md docs/audits/lithium-proof-<date>.md]
// BEFORE = a git worktree of the commit before the first Lithium src change (bd992dd84^, LITHIUM-3: the first landing that touches src/);
// AFTER = this tree. Both run tools/lithiumbenchrun.mjs (copied into the worktree) on three worlds with the same seeds and ticks:
// flat200 (the LITHIUM-1 world), terrain (rolling hills, trees, a pond, 120 mobs) and many (600 mobs in a pen, LITHIUM-7's world).
// Runs alternate before/after R times; a subsystem's number is the median over reps. The world fingerprint must be byte-identical.
import { execSync, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { MCLITE_ROOT } from './loadsrc.mjs';

export const BASE = 'bd992dd84^';
export const WORLDS = ['flat200', 'terrain', 'many'];
export const SUBS = ['pathfinding', 'goal/sensor ticking', 'POI search', 'entity-vs-block collision', 'VoxelShape lookup (shapeAt)', 'entity-vs-entity lookup',
  'block entities (hopper/furnace)', 'redstone updates', 'explosions', 'other entity ticking', 'random ticks', 'spawning', 'fluid ticks', 'scheduled tick queue'];
// which subsystems each landed LITHIUM unit is accountable for (the verdict is read off these rows)
export const UNITS = [
  ['LITHIUM-1 measure (#13344)', [], 'instrumentation only, no engine change'],
  ['LITHIUM-2 entity collisions (#13345)', ['entity-vs-entity lookup', 'entity-vs-block collision', 'VoxelShape lookup (shapeAt)']],
  ['LITHIUM-3 pathfinding node-type cache (#13346)', ['pathfinding']],
  ['LITHIUM-4 block-entity sleeping (#13347)', ['block entities (hopper/furnace)']],
  ['LITHIUM-5 tick bookkeeping (#13348)', ['scheduled tick queue', 'fluid ticks', 'POI search', 'random ticks']],
];
/** true when the BEFORE commit is in this clone (a shallow clone, e.g. the lander's, may lack it; one fetch attempt is made). */
export function baseAvailable() {
  const ok = () => { try { execSync('git rev-parse --verify --quiet ' + BASE + '^{commit}', { cwd: MCLITE_ROOT, stdio: 'pipe' }); return true; } catch (e) { return false; } };
  if (ok()) return true;
  try { execSync('git fetch --unshallow --quiet origin', { cwd: MCLITE_ROOT, stdio: 'pipe', timeout: 120000 }); } catch (e) { /* offline or already complete */ }
  return ok();
}
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };

function runOne(root, world, ticks) {
  const out = execFileSync(process.execPath, [join(root, 'tools', 'lithiumbenchrun.mjs'), '--world', world, '--ticks', String(ticks)], { cwd: root, maxBuffer: 1 << 26 }).toString().trim().split('\n').pop();
  return JSON.parse(out);
}
/** results: {before:{world:{fp,entities,mean,p95,sub:{},subP95:{}}}, after:{...}} */
export function bench(ticks, reps, log = () => {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'lithbase-'));
  const wt = join(tmp, 'wt');
  execSync(`git worktree add --detach "${wt}" ${BASE}`, { cwd: MCLITE_ROOT, stdio: 'pipe' });
  try {
    symlinkSync(join(MCLITE_ROOT, 'assets'), join(wt, 'assets'));
    copyFileSync(join(MCLITE_ROOT, 'tools', 'lithiumbenchrun.mjs'), join(wt, 'tools', 'lithiumbenchrun.mjs'));
    const sha = execSync('git rev-parse --short ' + BASE, { cwd: MCLITE_ROOT }).toString().trim();
    const res = { baseSha: sha, headSha: execSync('git rev-parse --short HEAD', { cwd: MCLITE_ROOT }).toString().trim(), ticks, reps, before: {}, after: {} };
    for (const w of WORLDS) {
      const B = [], A = [];
      for (let r = 0; r < reps; r++) { B.push(runOne(wt, w, ticks)); A.push(runOne(MCLITE_ROOT, w, ticks)); log(w + ' rep ' + (r + 1)); }
      for (const [name, L, dst] of [['before', B, res.before], ['after', A, res.after]]) {
        dst[w] = { fps: [...new Set(L.map((x) => x.fp))], fp: L[0].fp, entities: L[0].entities, mean: med(L.map((x) => x.mean)), p95: med(L.map((x) => x.p95)), sub: {}, subP95: {} };
        for (const k of SUBS) { dst[w].sub[k] = med(L.map((x) => x.sub[k])); dst[w].subP95[k] = med(L.map((x) => x.subP95[k])); }
      }
    }
    return res;
  } finally {
    try { execSync(`git worktree remove --force "${wt}"`, { cwd: MCLITE_ROOT, stdio: 'pipe' }); } catch (e) { /* best effort */ }
    rmSync(tmp, { recursive: true, force: true });
  }
}
export function verdict(b, a) { // faster / no change / slower; under 0.05 ms/tick absolute or 5% relative is noise
  const d = a - b; if (Math.abs(d) < 0.05 || Math.abs(d) < 0.05 * b) return 'no change';
  return d < 0 ? 'faster' : 'slower';
}
export function unitVerdicts(res) {
  return UNITS.map(([name, subs, note]) => {
    if (!subs.length) return { name, v: 'no change', detail: note };
    const parts = [];
    let bSum = 0, aSum = 0;
    for (const w of WORLDS) { let b = 0, a = 0; for (const s of subs) { b += res.before[w].sub[s]; a += res.after[w].sub[s]; } bSum += b; aSum += a; parts.push(`${w} ${b.toFixed(3)}→${a.toFixed(3)} ms (${verdict(b, a)})`); }
    const vs = WORLDS.map((w) => { let b = 0, a = 0; for (const s of subs) { b += res.before[w].sub[s]; a += res.after[w].sub[s]; } return verdict(b, a); });
    const v = vs.includes('slower') ? 'slower' : vs.includes('faster') ? 'faster' : 'no change';
    return { name, v, detail: parts.join('; ') };
  });
}
const f = (x) => (x === undefined || x === null || Number.isNaN(x) ? 'n/a' : x.toFixed(3));
export function renderMd(res, fingerprintsEqual, date) {
  const L = [];
  L.push(`# Lithium proof — whole-tick before/after (#13378)`, '',
    `Date: ${date}. BEFORE = \`${res.baseSha}\` (parent of the first Lithium src landing, LITHIUM-3 bd992dd84; the brief's 4ed750181^ is an unrelated turtle audit commit from 5 Dec, before any Lithium work, so it is the same engine for these subsystems). AFTER = \`${res.headSha}\`.`,
    `Tool: \`node tools/lithiumbench.mjs --ticks ${res.ticks} --reps ${res.reps}\` (before/after alternate; each number is the median of ${res.reps} runs; headless node, this runner's absolute ms, one thread). Worlds: **flat200** = the LITHIUM-1 world (200 mobs, hoppers, redstone, pond, explosion); **terrain** = rolling hills with trees, a pond and 120 mobs; **many** = 600 mobs in a 16x16 pen (LITHIUM-7's "many entities" case).`,
    `Same seeds, same ${res.ticks} ticks, Math.random pinned. Verdict threshold: a change under 5% or 0.05 ms/tick counts as noise.`, '');
  L.push('## World fingerprints (blocks + entities + block-entity items)', '', '| world | before | after | identical |', '|---|---|---|---|');
  for (const w of WORLDS) L.push(`| ${w} | ${res.before[w].fp} | ${res.after[w].fp} | ${res.before[w].fp === res.after[w].fp ? 'YES' : '**NO**'} |`);
  L.push('', fingerprintsEqual ? '**All fingerprints byte-identical: the optimisations changed no game state.**' : '**FINGERPRINTS DIFFER — a Lithium unit changed behaviour.**', '');
  for (const w of WORLDS) {
    const b = res.before[w], a = res.after[w];
    L.push(`## ${w} (${a.entities} entities)`, '', `Whole tick: mean ${f(b.mean)} → ${f(a.mean)} ms (${verdict(b.mean, a.mean)}), p95 ${f(b.p95)} → ${f(a.p95)} ms.`, '',
      '| subsystem | before mean | after mean | before p95 | after p95 | verdict |', '|---|---:|---:|---:|---:|---|');
    for (const s of SUBS) L.push(`| ${s} | ${f(b.sub[s])} | ${f(a.sub[s])} | ${f(b.subP95[s])} | ${f(a.subP95[s])} | ${verdict(b.sub[s], a.sub[s])} |`);
    L.push('');
  }
  L.push('## Verdict per LITHIUM unit', '', '| unit | verdict | evidence (summed accountable subsystems, mean ms/tick) |', '|---|---|---|');
  for (const u of unitVerdicts(res)) L.push(`| ${u.name} | **${u.v}** | ${u.detail} |`);
  return L.join('\n') + '\n';
}
export function fpsEqual(res) { return WORLDS.every((w) => res.before[w].fp === res.after[w].fp && res.before[w].fps.length === 1 && res.after[w].fps.length === 1); }

if (process.argv[1] && process.argv[1].endsWith('lithiumbench.mjs')) {
  const argv = process.argv.slice(2); const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const res = bench(+arg('--ticks', 150), +arg('--reps', 3), (m) => console.error(m));
  const eq = fpsEqual(res);
  const md = renderMd(res, eq, '2026-12-06');
  console.log(md);
  const out = arg('--md', null);
  if (out) { writeFileSync(out, md); writeFileSync(out.replace(/\.md$/, '.json'), JSON.stringify(res, null, 1)); console.error('wrote ' + out); }
  process.exit(eq ? 0 : 1);
}
