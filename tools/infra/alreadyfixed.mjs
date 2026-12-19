// #13718: `done --already-fixed` closes an issue with no PR, so the merged-PR reviewer (#7768) never saw it. Two halves, both pure here:
// admitsUndone() - the closing --msg admits part of the ask was not done (8 Dec, #13573: "Not tested against the real server ... not found in src") -> go.mjs refuses;
// afReviewCandidates() - recently closed `already-fixed` issues become reviewer candidates (brain.mjs), always sampled inside the reviewer caps.
export const AF_LABEL = 'already-fixed';
const UNDONE = [
  /\bnot (?:yet )?(?:tested|run|measured|compared|verified|driven|refereed|ported|implemented|done)\b/i,
  /\b(?:did ?n[o']?t|never|could ?n[o']?t|was ?n[o']?t able to|wasn't able to|unable to) (?:run|test|drive|compare|measure|verify|referee|port|implement|do)\b/i,
  /\bnot found in (?:src|the engine)\b/i,
  /\b(?:is|are|remains?|still) (?:owed|absent|untested)\b|\b(?:still|remains?) missing\b/i,   // bare "is missing" is ordinary prose (#13736)
];
/** #13851: an issue the reviewer labelled `review-mismatch` cannot be closed again by `done --already-fixed` (9 Dec: reopen -> re-close loop). labels = names or {name}. */
export const mismatchBlocks = (labels) => (labels || []).some((l) => (l && l.name || l) === 'review-mismatch');
/** The phrases in msg that admit unfinished work ([] = none). */
export function admitsUndone(msg) {
  // #13736: text inside '..', ".." or `..` quotes quotes the issue / code, it is not an admission
  const t = String(msg || '').replace(/`[^`]*`|"[^"]*"|(?<![\w])'[^']*'(?![\w])/g, ' ');
  return UNDONE.map((re) => (re.exec(t) || [])[0]).filter(Boolean);
}
/** issues = GET /issues?state=closed&labels=already-fixed result. -> [{number, issue, labels}] for reviewtick.plan (issue numbers never collide with PR numbers). */
export function afReviewCandidates(issues, now = Date.now(), maxAgeH = 48) {
  return (issues || []).filter((i) => !i.pull_request && i.state === 'closed' && (i.labels || []).some((l) => (l.name || l) === AF_LABEL) && now - Date.parse(i.closed_at || 0) < maxAgeH * 3600e3)
    .map((i) => ({ number: i.number, issue: i.number, labels: [AF_LABEL], workerTurns: null }));
}

/** A branch with no commits, or only commits that change no file (takeover, merge of master), has nothing for the lander: an empty PR would close the issue unproven. Pure. */
export const nothingToHandIn = (count, names) => String(count).trim() === '0' || !String(names || '').trim();
