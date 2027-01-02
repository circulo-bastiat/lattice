// tools/infra/waste.mjs - #14869: worker $ and runs that produced nothing, over a window. Pure measure(); collect() reads GitHub.
// A worker run is EMPTY when no `land #PR: #<issue>` commit followed it (whatever its bus line claimed). It is REWORK when code did land,
// but the run before it on that issue had handed in "finished" and not landed (a lander bounce). Runs younger than GRACE are not judged yet.
export const LIMIT = 0.12, GRACE_MS = 6 * 3600e3;
export function measure({ runs, lands, handoffs, now, ms }) {
  const byIssue = {}, causes = {};
  const w = runs.filter((r) => r.role === 'worker');
  for (const r of w) if (r.issue) (byIssue[r.issue] ||= []).push(r);
  for (const l of Object.values(byIssue)) l.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const start = (r) => Date.parse(r.at) - (r.min + 2) * 60e3, end = (r) => Date.parse(r.at) + 3 * 60e3;
  let n = 0, usd = 0, wasted = 0, wastedUsd = 0;
  for (const r of w) {
    const t = Date.parse(r.at); if (t < now - ms || t > now - GRACE_MS) continue;
    n++; usd += r.usd;
    const l = byIssue[r.issue] || [], L = (lands[r.issue] || []), H = (handoffs[r.issue] || []);
    const outcomeIn = (x) => H.filter((h) => h.at >= start(x) && h.at <= end(x)).sort((a, b) => a.at - b.at).pop()?.o;
    let cause = null;
    if (!L.some((x) => x >= start(r))) cause = outcomeIn(r) === 'already-fixed' ? 'already fixed' : outcomeIn(r) ? 'handed off, never landed' : r.issue ? 'no hand-off' : 'no claim';
    else { const p = l[l.indexOf(r) - 1]; if (p && outcomeIn(p) === 'landed' && !L.some((x) => x >= start(p) && x < start(r))) cause = 'rework after a lander bounce'; }
    if (!cause) continue;
    wasted++; wastedUsd += r.usd; const c = (causes[cause] ||= { runs: 0, usd: 0 }); c.runs++; c.usd = +(c.usd + r.usd).toFixed(2);
  }
  const all = runs.filter((r) => Date.parse(r.at) >= now - ms), total = all.reduce((a, r) => a + r.usd, 0);
  const share = usd ? +(wastedUsd / usd).toFixed(3) : null;
  return { runs: n, usd: +usd.toFixed(2), wastedRuns: wasted, wastedUsd: +wastedUsd.toFixed(2), runShare: n ? +(wasted / n).toFixed(3) : null, costShare: share,
    commanderShare: total ? +(all.filter((r) => r.role === 'commander').reduce((a, r) => a + r.usd, 0) / total).toFixed(3) : null, causes, red: share !== null && share > LIMIT };
}
const pct = (x) => (x == null ? '-' : `${Math.round(x * 100)}%`);
export const line = (w, label) => `waste ${label}: ${w.red ? 'RED' : 'ok'} - ${pct(w.costShare)} of worker $ (${w.wastedUsd}/${w.usd}), ${pct(w.runShare)} of runs (${w.wastedRuns}/${w.runs}), limit ${pct(LIMIT)} of $; commander ${pct(w.commanderShare)} of all $`
  + (Object.keys(w.causes).length ? `; ${Object.entries(w.causes).sort((a, b) => b[1].usd - a[1].usd).map(([k, v]) => `${k} ${v.runs} runs $${v.usd}`).join(', ')}` : '');
export async function collect(ghAll, now, ms = 7 * 864e5) {
  const since = new Date(now - ms - 864e5).toISOString(), lands = {}, handoffs = {};
  for (const c of await ghAll(`/repos/{repo}/commits?sha=master&since=${since}&per_page=100`)) {
    const m = /^land #\d+: #(\d+)/.exec(c.commit.message); if (m) (lands[m[1]] ||= []).push(Date.parse(c.commit.committer.date));
  }
  for (const c of await ghAll(`/repos/{repo}/issues/comments?since=${since}&per_page=100`)) {
    const m = /<!-- outcome:([a-z-]+) -->/.exec(c.body || ''); if (m) (handoffs[c.issue_url.split('/').pop()] ||= []).push({ at: Date.parse(c.created_at), o: m[1] });
  }
  return { lands, handoffs };
}
