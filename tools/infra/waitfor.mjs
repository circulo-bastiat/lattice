// tools/infra/waitfor.mjs - #14862: an issue that only waits on a full run or a GPU run carries a body line `wait-for: <full-run|gpu-run> after <sha>`.
// claimFilter does not hand it out while the line is there; releaseWaits (go.mjs queue) removes it once a PUBLISHED run contains <sha>.
// full-run = data/finalgate-result.json on branch full-state (full.mjs), gpu-run = gpu-run.json on branch gpu-result (gpupublish.mjs).
import { RESULT, GPU_FILE, GPU_BRANCH } from './gateevidence.mjs';
import { parseWait } from './claimfilter.mjs';
export { parseWait };
export const KINDS = ['full-run', 'gpu-run'];
// #14869: `wait-for: date after <ISO>` = a soak ("measure again 48 h after the fix"), released by the clock
const ANY = /(\r?\n)*^wait-for:[ \t]*(?:full-run|gpu-run|date)\b.*$/gim;
export const clearWait = (body) => (body || '').replace(ANY, '');
export function setWait(body, kind, sha) {
  if (kind === 'date') { if (!Number.isFinite(Date.parse(sha))) throw new Error(`wait-for date needs an ISO time, got "${sha}"`); return `${clearWait(body)}\n\nwait-for: date after ${new Date(sha).toISOString()}`; }
  if (!KINDS.includes(kind)) throw new Error(`wait-for: "${kind}" is not one of ${KINDS.join(', ')}`);
  if (!/^[0-9a-f]{7,40}$/i.test(sha || '')) throw new Error(`wait-for needs a commit sha, got "${sha}"`);
  return `${clearWait(body)}\n\nwait-for: ${kind} after ${sha}`;
}
const PATHS = { 'full-run': `data/${RESULT}?ref=full-state`, 'gpu-run': `${GPU_FILE}?ref=${GPU_BRANCH}` };
/** the sha of the newest published run of this kind, or null (nothing published / unreadable: keep waiting) */
export async function publishedSha(gh, kind) {
  try { const c = await gh('GET', `/repos/{repo}/contents/${PATHS[kind]}`, null, { ok404: true }); return (c && c.content && JSON.parse(Buffer.from(c.content, 'base64').toString('utf8')).sha) || null; } catch { return null; }
}
/** Releases (in place and on GitHub) every waiting issue whose run is published; returns the released numbers.
 *  A hand-written line without `after` is pinned to today's master, so an old result never releases it. */
export async function releaseWaits(issues, gh, now = Date.now()) {
  const released = [], runs = {};
  for (const i of issues) {
    const w = !i.pull_request && parseWait(i.body);
    if (!w) continue;
    try {
      if (!w.sha) {
        i.body = setWait(i.body, w.kind, (await gh('GET', '/repos/{repo}/git/ref/heads/master')).object.sha);
        await gh('PATCH', `/repos/{repo}/issues/${i.number}`, { body: i.body }); continue;
      }
      if (w.kind === 'date') { if (now >= Date.parse(w.sha)) { const body = clearWait(i.body); await gh('PATCH', `/repos/{repo}/issues/${i.number}`, { body }); i.body = body; released.push(i.number); } continue; }
      if (!(w.kind in runs)) runs[w.kind] = await publishedSha(gh, w.kind);
      if (!runs[w.kind]) continue;
      const c = await gh('GET', `/repos/{repo}/compare/${w.sha}...${runs[w.kind]}`);
      if (c.status !== 'ahead' && c.status !== 'identical') continue;
      const body = clearWait(i.body);
      await gh('PATCH', `/repos/{repo}/issues/${i.number}`, { body }); i.body = body; released.push(i.number);
      await gh('POST', `/repos/{repo}/issues/${i.number}/comments`, { body: `Released: the ${w.kind} at ${runs[w.kind]} contains ${w.sha.slice(0, 9)}; read its result.` }).catch(() => {});
    } catch { /* unreadable: it stays waiting */ }
  }
  return released;
}
