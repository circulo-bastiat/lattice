// phaselane.mjs - #3948 (Dan, 6 Oct: "only one worker works on the phases, in order, G17 then G18"). The PHASE LANE is one
// fill worker (run tagged `@phase`, env MCLITE_LANE=phase) that claims only phase-milestone issues, lowest milestone first.
// Pure rules shared by go.mjs queue() and brain.mjs fill(); phaselanecheck proves them.
const lab = (i, l) => (i.labels || []).some((x) => (x.name || x) === l);
const ms = (i) => (i.milestone && i.milestone.title) || '';
export const LANE = 'phase';                       // the account tag of a lane run (`brain worker @phase`) and its noclaim-<tag> marker
export const isLaneRun = (title) => new RegExp(`^brain worker @${LANE}$`).test(title || '');
export const isPhase = (i) => !!ms(i) && !/^(00 INFRA|01 BUGS)/.test(ms(i));
// the body shows the whole ask is done: ✅ marks and nothing owed (no ◐ / ☐ / OWED)
export const doneOnMaster = (i) => { const b = i.body || ''; return /✅/.test(b) && !/[◐☐⬜]|\bOWED\b/i.test(b); };
const skipLabels = ['needs-pc', 'pc-gpu', 'env-fault', 'blocked'];
// #10724: a `tracking` phase umbrella ("whole phase - split it into issues") is the lane's job to SPLIT: it is a candidate while it has no open child
// (an issue whose body says "Part of #N"); once children exist it is skipped again. `all` = every open item (children are not in the claimable list).
export const hasChild = (i, all) => (all || []).some((j) => j !== i && j.number !== i.number && !j.pull_request && new RegExp(`\\bPart of #${i.number}\\b`).test(j.body || ''));
export const splittable = (i, all) => isPhase(i) && lab(i, 'tracking') && !doneOnMaster(i) && !hasChild(i, all);
export const laneCandidate = (i, all) => isPhase(i) && !doneOnMaster(i) && !skipLabels.some((l) => lab(i, l)) && (!lab(i, 'tracking') || (!!all && !hasChild(i, all)));
/** 11 Oct (Dan: "divert any two of the workers to the lockstep"): lockstep issues (the gold-standard comparison against the real server, G17-L*) go first for the next (cap - busy) claims.
 *  busy = lockstep issues with a live work/ branch that is not waiting in review. Pure: list = go.mjs queue() list, refs = 'work/<n>-slug' names, inReview = Set of PR head refs. Stable. */
export const isLockstep = (i) => /lockstep/i.test(i.title || '') && !lab(i, 'tracking') && !skipLabels.some((l) => lab(i, l));
export function lockstepFront(list, refs, inReview, cap, pilotCap = 0) {
  const live = (n) => (refs || []).some((r) => r.startsWith('work/' + n + '-') && !(inReview && inReview.has(r)));
  const busy = list.filter((i) => isLockstep(i) && live(i.number)).length;
  // #7579: pilotCap > 0 also caps how many lockstep issues are held AT ONCE: each one runs a real-server pilot, and the brain VM serves 3 servers
  // (server.mjs serverSlots). With 6 pilots queued each took ~6x as long and workers died at the 100-minute limit. The rest stay hidden until one finishes.
  const room = pilotCap > 0 ? Math.max(0, pilotCap - busy) : Infinity;
  // 16 Oct: an issue whose branch waits in review (not bounced) is finished work, not a free claim: it must not take the pilot slot (go.mjs freeQueue drops it, workers saw 0 claimable)
  const waiting = (n) => !!inReview && [...inReview].some((r) => r.startsWith('work/' + n + '-') && !(inReview.rebase && inReview.rebase.has(r)));
  const unheld = list.filter((i) => isLockstep(i) && !live(i.number) && !waiting(i.number));
  const free = unheld.slice(0, Math.max(0, Math.min(cap - busy, room)));
  const allowed = pilotCap > 0 ? new Set(unheld.slice(0, room)) : null;
  return [...free, ...list.filter((i) => !free.includes(i) && !(allowed && isLockstep(i) && !live(i.number) && !waiting(i.number) && !allowed.has(i)))];
}
/** go.mjs queue(): the lane's list (go.mjs sorts it by milestone number, then its usual order). */
export const laneFilter = (list, all) => list.filter((i) => laneCandidate(i, all || list));
/** #13301 (Dan, 5 Dec): how many of N worker slots go to the phase lane, from where the claimable work is. P = claimable phase candidates, B = all other
 *  claimable issues. P=0 -> 0; B=0 -> up to P; N=1 with both -> alternate (lane only if the last worker run was not a lane run); N>=2 -> round(N*P/(P+B)) clamped to 1..N-1, never above P. */
export function laneShare(N, P, B, lastWasLane = false) {
  N = Math.max(0, N | 0); if (N === 0 || !(P > 0)) return 0;
  if (!(B > 0)) return Math.min(N, P);
  if (N === 1) return lastWasLane ? 0 : 1;
  return Math.min(P, Math.max(1, Math.min(N - 1, Math.round(N * P / (P + B)))));
}
/** brain fill(): lane workers to dispatch now. Without `ask` (old callers): 0|1 - lane configured, none runs, hold off. With ask = { n, P, B, lastWasLane }: the adaptive
 *  share minus the lane runs already up (a lane worker claims the next phase issue itself; GitHub refuses a duplicate branch). */
export const laneSlots = (cfg, runTitles, held, ask) => {
  if (!(((cfg.fill || {}).phaseLane || {}).workers) || held) return 0;
  const up = runTitles.filter(isLaneRun).length;
  if (!ask) return up ? 0 : 1;
  return Math.max(0, laneShare(ask.n, ask.P, ask.B, ask.lastWasLane) - up);
};
