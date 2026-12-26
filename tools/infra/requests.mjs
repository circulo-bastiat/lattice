// tools/infra/requests.mjs - #7686: the REQUEST contract (Dan's phone -> the `requests` role). One module for the brain half
// (go.mjs request ...) and the phone app's parser, so the two cannot drift. Pure: no network, no fs.
export const LABELS = { request: 'request', waiting: 'req:waiting', working: 'req:working', owed: 'req:owed', done: 'req:done', archived: 'req:archived' };
export const STATUS = ['req:waiting', 'req:working', 'req:owed', 'req:done'];
export const MARK = '<!-- request -->';
export const DASH_MAX = 60000;

/** Issue title: the first line of Dan's words, max 80 chars. */
export const titleOf = (text) => (String(text).trim().split('\n')[0] || 'request').slice(0, 80);
/** Issue body: Dan's words verbatim, then the marker as the last line. */
export const bodyOf = (text) => `${String(text).replace(/\s+$/, '')}\n${MARK}`;
/** A comment: `from: <who>`, blank line, Markdown. */
export const commentOf = (who, md) => `from: ${who}\n\n${String(md).replace(/^\n+/, '')}`;
/** The bus mail that wakes the role. */
export const mailOf = (n) => `to: requests\nfrom: dan\ntype: info\n\n#${n}`;
/** A fenced block of a given kind. */
export const block = (kind, body) => '```' + kind + '\n' + body + '\n```';
export const undoBlock = (id, what, undo) => block('undo', JSON.stringify({ id, what, undo }));
export const resultBlock = (md) => block('result', md);

/** The comment's `from:` and Markdown body; null when the first line is not `from: x` + blank line. */
export function parseComment(body) {
  const m = /^from: ([^\r\n]+)\r?\n\r?\n([\s\S]*)$/.exec(String(body));
  return m ? { from: m[1].trim(), md: m[2] } : null;
}
/** Every fenced dashboard/result/undo block in a comment's Markdown. undo blocks that are not valid JSON with id/what/undo are dropped;
 *  dashboards over DASH_MAX chars or not a full HTML document are dropped. */
export function parseBlocks(md) {
  const out = [], re = /```(dashboard|result|undo)\r?\n([\s\S]*?)\r?\n```/g;
  let m;
  while ((m = re.exec(String(md)))) {
    const [, kind, text] = m;
    if (kind === 'undo') {
      try { const j = JSON.parse(text); if (j && typeof j.id === 'string' && typeof j.what === 'string' && typeof j.undo === 'string') out.push({ kind, ...j }); } catch { /* not a block */ }
    } else if (kind === 'dashboard') { if (text.length < DASH_MAX && /<html[\s>]/i.test(text) && !/(src|href)\s*=\s*["']?https?:/i.test(text)) out.push({ kind, html: text }); }
    else out.push({ kind, text });
  }
  return out;
}
/** Issue -> {status, isRequest}: exactly one status label is required. */
export function parseIssue(labels, body) {
  const ls = labels.map((l) => (typeof l === 'string' ? l : l.name));
  const st = STATUS.filter((s) => ls.includes(s));
  return { isRequest: ls.includes('request') && st.length === 1 && String(body).trimEnd().endsWith(MARK), status: st.length === 1 ? st[0] : null };
}
/** Dan's `undo <id>` comment -> id or null. */
export const undoIdOf = (md) => (/^undo (\S+)\s*$/.exec(String(md).trim()) || [])[1] || null;
/** The undo command recorded in the thread for <id> (the last block with that id), or null. */
export function findUndo(comments, id) {
  let found = null;
  for (const c of comments) { const p = parseComment(c.body); if (p && p.from !== 'dan') for (const b of parseBlocks(p.md)) if (b.kind === 'undo' && b.id === id) found = b; }
  return found;
}

// ---- #14780 (Dan, 25 Dec: "app requests being marked done but not really"): DONE IS DECIDED HERE, never by the session that answers. A request is done only when nothing it asked
// for is still open: no open issue or PR that names it, no word of his left unanswered, and - when it is about the phone app - the published app is the one on master.
// Anything else is `req:owed` ("Not finished" on the phone); the brain's health pass (settle) turns owed into done by itself when the work is really in, and takes a false done back.
const names = (i) => (i.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
const PLUMBING = /^(bus|push-log|push-subs|dan-questions|request)$/;
export const isAppRequest = (text) => /\b(phone|app|apps)\b/i.test(String(text));
/** timeline of the request issue -> the open issues and PRs that name it (GitHub's own cross-references), without the message board and other requests */
export function stillOpen(timeline, n) {
  const by = new Map();
  for (const e of timeline || []) { const i = e && e.event === 'cross-referenced' && e.source && e.source.issue; if (i && i.number !== n && i.state === 'open' && !names(i).some((l) => PLUMBING.test(l))) by.set(i.number, { n: i.number, title: i.title || '', pr: !!i.pull_request }); }
  return [...by.values()].sort((a, b) => a.n - b.n);
}
/** did Dan write again after the last thing anyone answered? (an `undo` is a button, not a question) */
export function unanswered(comments) {
  let open = false;
  for (const c of comments || []) { const p = parseComment(c.body); if (!p) continue; if (p.from === 'dan') { if (!undoIdOf(p.md)) open = true; } else open = false; }
  return open;
}
/** #14821: a work/<n>- branch nobody has a PR for yet is invisible to the timeline. It counts while it holds changes, or is a claim under 12 h old. */
export async function openBranches(gh, n, now = Date.now()) {
  const out = [];
  for (const r of (await gh('GET', `/repos/{repo}/git/matching-refs/heads/work/${n}-`)) || []) {
    const name = r.ref.replace('refs/heads/', ''), x = await gh('GET', `/repos/{repo}/compare/master...${name}`);
    const last = (x.commits || []).at(-1);
    if (x.ahead_by > 0 && ((x.files || []).length || now - Date.parse(last?.commit?.committer?.date || '') < 12 * 3600e3)) out.push(name);
  }
  return out;
}
/** in: {n, text, timeline, comments, branches, live} (live = true / false / null: does the published app equal master) -> {done, why: [plain sentences]} */
export function doneVerdict({ n, text, timeline, comments, branches = [], live }) {
  const why = stillOpen(timeline, n).map((i) => `#${i.n} ${i.pr ? 'is waiting to be tested and merged' : 'is not finished'}: ${i.title.replace(/^#\d+:?\s*/, '').slice(0, 90)}`);
  if (branches.length) why.push('Work on this has been started and is not merged yet.');
  if (unanswered(comments)) why.push('You wrote again and that has not been answered yet.');
  if (isAppRequest(text) && live !== true) why.push(live === false ? 'The new version of the app is merged but not published to your phone yet.' : 'The published app could not be checked just now.');
  return { done: why.length === 0, why };
}
export const owedNote = (why) => `**Not finished yet. Still open:**\n${why.map((w) => `- ${w}`).join('\n')}\n\nThis changes to Done by itself when all of it is in.`;
/** GitHub reads for one request. `live` is a function so the site is only fetched for a request about the app. */
export async function judge(gh, issue, live) {
  const n = issue.number, get = (p) => gh('GET', `/repos/{repo}/issues/${n}${p}`), tl = [];
  for (let p = 1; p <= 5; p++) { const x = (await get(`/timeline?per_page=100&page=${p}`)) || []; tl.push(...x); if (x.length < 100) break; }
  const comments = []; for (let p = 1; p <= 5; p++) { const x = (await get(`/comments?per_page=100&page=${p}`)) || []; comments.push(...x); if (x.length < 100) break; }
  return doneVerdict({ n, text: issue.body, timeline: tl, comments, branches: await openBranches(gh, n), live: isAppRequest(issue.body) ? await live() : null });
}
export async function setStatus(gh, n, st) { for (const l of STATUS) if (l !== st) await gh('DELETE', `/repos/{repo}/issues/${n}/labels/${encodeURIComponent(l)}`).catch(() => {}); await gh('POST', `/repos/{repo}/issues/${n}/labels`, { labels: [st] }); }
/** the health pass: owed -> done when it is all in (Dan is told), done -> owed when something it needs is still open. One comment per change, never one per pass. */
export async function settle({ gh, live, tell }) {
  const out = [];
  for (const [from, want] of [[LABELS.owed, true], [LABELS.done, false]]) {
    for (const i of ((await gh('GET', `/repos/{repo}/issues?labels=${LABELS.request},${encodeURIComponent(from)}&state=open&per_page=50`)) || []).filter((x) => !x.pull_request && !names(x).includes(LABELS.archived))) {
      const v = await judge(gh, i, live); if (v.done !== want) continue;
      await gh('POST', `/repos/{repo}/issues/${i.number}/comments`, { body: commentOf('brain', resultBlock(want ? 'Finished: everything this needed is merged and live.' : owedNote(v.why))) });
      await setStatus(gh, i.number, want ? LABELS.done : LABELS.owed); out.push(`#${i.number} ${want ? 'done' : 'owed'}`);
      if (want && tell) await tell(`Finished: "${titleOf(i.body)}"`);
    }
  }
  return out;
}
