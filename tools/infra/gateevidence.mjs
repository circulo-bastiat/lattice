// #14796: the FINAL GATE's evidence rule, shared by finalgatecheck (a local full run), full.mjs (the hosted aggregate, which
// publishes it on branch full-state) and `go.mjs status`. EVERY listed stage of an R/V area must be green. A stage is green
// when it ran (or was credited from stored lockstep results), did not fail or time out, was not skipped and printed no SKIP.
// GPU-only stages (tools/hosted-unfit.json) are judged from the newest gpu-run result, never from the hosted one.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const RESULT = 'finalgate-result.json';
export const GPU_BRANCH = 'gpu-result', GPU_FILE = 'gpu-run.json';
/** a line that says SKIP (upper case, a whole word) and is not an anti-vacuity "caught" row */
export const printedSkip = (out) => /^(?![^\n]*(?:✓|caught))[^\n]*(?<![.\w-])SKIP(?![\w.-])/m.test(String(out || ''));

const names = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : x && x.id)).filter(Boolean) : v && typeof v === 'object' ? Object.keys(v) : []);
/** null when green, else why not */
export function notGreen(id, led) {
  if (!led) return 'no result';
  if (led.unusable) return led.unusable;
  // #14803: a count ({failed: 1}) names no stage, so it could hide a red one: unreadable, never green
  if (['failedStages', 'failed', 'timedOut', 'printedSkip', 'skipped'].some((k) => led[k] != null && typeof led[k] !== 'object')) return 'unreadable result';
  if (names(led.failedStages || led.failed).includes(id)) return 'failed';
  if (names(led.timedOut).includes(id)) return 'timed out';
  if (names(led.printedSkip).includes(id)) return 'printed SKIP';
  if (names(led.skipped).includes(id)) return 'did not run';
  if (![...names(led.stageSec), ...names(led.credited), ...names(led.passed)].includes(id)) return 'did not run';
  return null;
}
/** gpupublish: the result file to publish, the most recently written gpu-run-<sha>.json (not the last by name), or null. files: [{name, mtimeMs}] */
export const newestGpuRun = (files) => files.filter((f) => /^gpu-run-.*\.json$/.test(f.name)).sort((a, b) => b.mtimeMs - a.mtimeMs)[0]?.name || null;
/** gpupublish: each "──── <stage> FAILED ────" block of the run's .log (header + up to 45 lines), so the failing line is readable off the PC (#1924) */
export function failBlocks(log) {
  const L = String(log).split(/\r?\n/), out = [];
  for (let i = 0; i < L.length; i++) {
    if (!/^──── \S+ FAILED ────/.test(L[i])) continue;
    let j = i + 1; while (j < L.length && j <= i + 45 && !/^(────|=====)/.test(L[j])) j++;
    out.push(L.slice(i, j).join('\n'));
  }
  return out;
}
export const GPU_MAX_DAYS = 14;
/** what gpupublish uploads: the result plus when its file was written (runAt) and the commit in its name */
export const stampGpuRun = (text, name, mtimeMs) => ({ ...JSON.parse(text), sha: name.slice('gpu-run-'.length, -'.json'.length), runAt: new Date(mtimeMs).toISOString() });
/** null when the published result is recent enough to count, else why not (a run that died republishes the older file) */
export function gpuStale(gpu, now = Date.now()) {
  const t = Date.parse(gpu?.runAt);
  if (!Number.isFinite(t)) return 'result is undated';
  return now - t > GPU_MAX_DAYS * 864e5 ? `result older than ${GPU_MAX_DAYS} days` : null;
}
/** gpu: the newest gpu-run result, or null. gpuOnly: {stageId: reason} */
export function evidence(areas, ledger, gpu = null, gpuOnly = {}) {
  const f = [];
  for (const a of areas) {
    if (!/[RV]/.test(a.proof || '')) continue;
    const bad = [];
    for (const s of a.stages || []) {
      const onGpu = Object.prototype.hasOwnProperty.call(gpuOnly, s);
      const why = notGreen(s, onGpu ? gpu : ledger);
      if (why) bad.push(`${s} (${onGpu ? 'gpu-run: ' : ''}${why})`);
    }
    if (bad.length) f.push(`${a.id}: not green: ${bad.join(', ')}`);
  }
  return f;
}
const rd = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
/** full.mjs: evaluate the merged ledger and write <dir>/finalgate-result.json (dir = MCLITE_DATA, saved to branch full-state). */
export async function publishEvidence({ root, dir, ledger, gh, head }) {
  const areas = rd(join(root, 'tools', 'finalgate.json'), {}).areas || [];
  let gpu = null;
  try { const c = await gh('GET', `/repos/{repo}/contents/${GPU_FILE}?ref=${GPU_BRANCH}`, null, { ok404: true }); if (c && c.content) gpu = JSON.parse(Buffer.from(c.content, 'base64').toString('utf8')); } catch { /* no result: the GPU stages stay red */ }
  if (gpu) gpu.unusable = gpuStale(gpu);
  const red = evidence(areas, ledger, gpu, rd(join(root, 'tools', 'hosted-unfit.json'), {}));
  const rec = { at: new Date().toISOString(), sha: head, gpuSha: (gpu && (gpu.sha || gpu.head)) || null, areas: areas.filter((a) => /[RV]/.test(a.proof || '')).length, red };
  mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, RESULT), JSON.stringify(rec, null, 1));
  return rec;
}
/** go.mjs status: the published result as printable lines */
export function resultLines(rec) {
  if (!rec || !Array.isArray(rec.red)) return ['final gate evidence: no published result yet (branch full-state)'];
  return [`final gate evidence @${rec.sha || '?'} ${rec.at}: ${rec.red.length} of ${rec.areas} R/V row(s) red`, ...rec.red.map((r) => '  RED ' + r)];
}
