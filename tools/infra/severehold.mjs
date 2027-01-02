// tools/infra/severehold.mjs - #14870 (Dan, 25 Dec: severe issues are not one-and-done). A landing or `done --already-fixed` does not close a `severe`
// issue: it gets the label `verify-severe` and a `wait-for: full-run after <sha>` line (waitfor.mjs: no claims until a later full run is published).
// The next claim is the VERIFY pass: `done --already-fixed --msg "... class: <how it was searched, what was found>"` closes it; a problem that persists is
// handed off with the evidence, and any new landing arms the wait again.
import { setWait } from './waitfor.mjs';
import { parseWait } from './claimfilter.mjs';
export const VERIFY = 'verify-severe';
// filed, reopened and closed by the full suite itself: no second mechanism
const AUTO = ['red-check', 'master-red'];
const names = (labels) => (labels || []).map((l) => l.name || l);
export const holdable = (labels) => names(labels).includes('severe') && !names(labels).some((l) => AUTO.includes(l));
export const inVerify = (labels) => names(labels).includes(VERIFY);
const masterSha = async (gh) => (await gh('GET', '/repos/{repo}/git/ref/heads/master')).object.sha;

/** Keeps issue `num` open (reopens it if GitHub's "Closes #N" got there first) until a full run after today's master. */
export async function hold(gh, num, how) {
  const i = await gh('GET', `/repos/{repo}/issues/${num}`), sha = await masterSha(gh);
  await gh('PATCH', `/repos/{repo}/issues/${num}`, { body: setWait(i.body, 'full-run', sha), state: 'open' });
  await gh('POST', `/repos/{repo}/issues/${num}/labels`, { labels: [VERIFY] });
  await gh('DELETE', `/repos/{repo}/issues/${num}/labels/blocked`).catch(() => {});
  await gh('POST', `/repos/{repo}/issues/${num}/comments`, { body: `${how} **Severe: not closed yet (#14870).** It waits for a full run containing ${sha.slice(0, 9)}; then a separate verify pass closes it, or keeps it open with the evidence.` }).catch(() => {});
}

/** Asked by the lander before it closes: true = leave it open (severe, now held; or unreadable / the hold failed, so never closed on a guess). */
export async function heldSevere(gh, num, how) {
  try {
    if (!holdable((await gh('GET', `/repos/{repo}/issues/${num}`)).labels)) return false;
    await hold(gh, num, how);
  } catch (e) { console.log(`severe hold of #${num} failed, left open: ${String(e.message).slice(0, 120)}`); }
  return true;
}

/** `done --already-fixed` on a severe issue: {action: 'close'} | {action: 'hold'} | {action: 'refuse', why} */
export function alreadyFixedVerdict(issue, msg) {
  if (!holdable(issue.labels)) return { action: 'close' };
  if (!inVerify(issue.labels)) return { action: 'hold' };
  if (parseWait(issue.body)) return { action: 'refuse', why: 'the full run it waits for is not published yet (wait-for line in the issue)' };
  if (!/\bclass:\s*\S.{15,}/i.test(msg || '')) return { action: 'refuse', why: '--msg needs "class: <how you searched for the same kind of fault elsewhere and what you found>"' };
  return { action: 'close' };
}

export const verifyBrief = (num) => `▶ VERIFY PASS (#14870): a fix for this severe issue already landed; another run made it. Do not trust its claim. (1) Read the latest full run and the hand-off comments.
  (2) Reproduce the original problem through the real path (referee / lockstep / built game). (3) Search for the same CLASS of fault elsewhere, not just this instance.
  Gone and not back: node tools/go.mjs done --already-fixed --msg "<what you ran and its output; landing commit> class: <search and result>"
  Persists: fix it and done --finished (it waits and is verified again), or, changing nothing, done (no --finished) --msg "<the evidence>": it stays open.
`;
