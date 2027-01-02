// tools/requestdonecheck.mjs - #14780: a request of Dan's says Done only when it is. Drives doneVerdict / judge / settle (tools/infra/requests.mjs) and phoneLive on a fake GitHub that replays
// request #14772 of 25 Dec 2026 (marked done while the redesign was unwritten, two fixes were unmerged and nothing was published), plus the wiring in go.mjs, brain.mjs and land.mjs.
import { readFileSync } from 'node:fs';
import * as REAL from './infra/requests.mjs';
import * as LIVE from './infra/phonelive.mjs';
const rd = (p) => readFileSync(new URL(p, import.meta.url), 'utf8'), SRC = { go: rd('./go.mjs'), brain: rd('./brain/brain.mjs'), land: rd('./infra/land.mjs') };
const ref = (number, state, title, o = {}) => ({ event: 'cross-referenced', source: { issue: { number, state, title, labels: (o.labels || []).map((name) => ({ name })), ...(o.pr ? { pull_request: {} } : {}) } } });
const TL = [ref(14780, 'open', 'phone app: full renewal'), ref(14775, 'open', '#14772: fresh data', { pr: true }), ref(14773, 'closed', 'duplicate'), ref(14331, 'open', 'bus', { labels: ['bus'] }), { event: 'labeled' }];
const c = (from, md) => ({ body: REAL.commentOf(from, md) });
async function run(R, S, L) {
  const f = [], ok = (x, m) => { if (!x) f.push(m); }, V = (o) => R.doneVerdict({ n: 14772, text: 'This app does not refresh', timeline: [], comments: [c('requests', 'ok')], live: true, ...o });
  const v = V({ timeline: TL });
  ok(!v.done && v.why.length === 2 && /#14775 is waiting to be tested and merged/.test(v.why[0]) && /#14780 is not finished/.test(v.why[1]), `open work keeps it open, the bus and closed issues do not (got ${JSON.stringify(v.why)})`);
  ok(V({}).done, 'nothing open, answered and published = done');
  ok(!V({ comments: [c('requests', 'ok'), c('dan', 'and the talk button?')] }).done && V({ comments: [c('requests', 'ok'), c('dan', 'undo u1')] }).done, 'a later word of his keeps it open, a tapped Undo does not');
  ok(!V({ live: false }).done && !V({ live: null }).done && V({ live: null, text: 'Why are worker runs shorter?' }).done, 'an app request needs the published app to be the new one; others do not');
  // settle on a fake GitHub
  const mk = (n, st, tl) => ({ number: n, state: 'open', body: 'Fix the app\n<!-- request -->', labels: [{ name: 'request' }, { name: st }], tl });
  const db = [mk(1, 'req:owed', []), mk(2, 'req:owed', TL), mk(3, 'req:done', TL), mk(4, 'req:done', []), { ...mk(5, 'req:done', TL), labels: [{ name: 'request' }, { name: 'req:done' }, { name: 'req:archived' }] }], said = [], posts = [];
  const gh = async (m, p, b) => {
    const q = /issues\?labels=request,([^&]+)/.exec(p); if (q) return db.filter((i) => i.labels.some((l) => l.name === decodeURIComponent(q[1])));
    const n = Number((/issues\/(\d+)/.exec(p) || [])[1]), i = db.find((x) => x.number === n);
    if (/matching-refs/.test(p)) return []; if (/timeline/.test(p)) return i.tl; if (m === 'GET') return [c('requests', 'answered')];
    if (m === 'DELETE') { i.labels = i.labels.filter((l) => l.name !== decodeURIComponent(p.split('/labels/')[1])); return null; }
    if (/labels$/.test(p)) { i.labels.push(...b.labels.map((name) => ({ name }))); return null; } posts.push([n, b.body]); return null;
  };
  const st = (n) => db.find((x) => x.number === n).labels.map((l) => l.name).filter((l) => l !== 'request').join();
  await R.settle({ gh, live: async () => true, tell: async (t) => said.push(t) });
  ok(st(1) === 'req:done' && st(2) === 'req:owed' && st(3) === 'req:owed' && st(4) === 'req:done' && st(5) === 'req:done,req:archived', `settle: finished ones become done, false dones go back, archived ones are left (got ${[1, 2, 3, 4, 5].map(st)})`);
  ok(posts.length === 2 && said.length === 1 && /Fix the app/.test(said[0]), `one comment per change and Dan told once (posts ${posts.length}, told ${said.length})`);
  await R.settle({ gh, live: async () => true, tell: async (t) => said.push(t) }); ok(posts.length === 2, 'a second pass with nothing new says nothing');
  // #14821: a claimed or unmerged work branch with no PR keeps it open; a merged one and an old empty claim do not
  const br = (ahead_by, files, h) => R.judge(async (m, p) => (/matching-refs/.test(p) ? [{ ref: 'refs/heads/work/9-x' }] : /compare/.test(p) ? { ahead_by, files, commits: [{ commit: { committer: { date: new Date(Date.now() - h * 3600e3).toISOString() } } }] } : []), { number: 9, body: 'why?' }, async () => true);
  ok(!(await br(1, [], 0)).done && !(await br(2, [{}], 99)).done, 'a fresh claim or unmerged changes are not done');
  ok((await br(0, [], 0)).done && (await br(1, [], 13)).done, 'a merged branch or an old empty claim does not hold it');
  // the published version
  const site = (b, good = true) => async () => ({ ok: good, text: async () => `const BUILD = '${b}';` });
  ok(await L.phoneLive({ fetchFn: site('mclite-new'), want: 'mclite-new' }) === true && await L.phoneLive({ fetchFn: site('mclite-old'), want: 'mclite-new' }) === false && await L.phoneLive({ fetchFn: site('x', false), want: 'x' }) === null, 'phoneLive: same / older / unreadable');
  ok(/^mclite-[0-9a-f]{10}$/.test(await L.expected()), 'the version of master is computed from every phone-web file');
  // wiring
  ok(/v = await R\.judge\(gh, [^\n]*phoneLive\)/.test(S.go) && !/resultBlock\(text\)\); await setStatus\(R\.LABELS\.done\)/.test(S.go), 'go.mjs request done asks the judge');
  ok(/settle\(\{ gh, live: phoneLive/.test(S.brain), 'the health pass settles requests');
  ok(/cwd: join\(HERE, '..', '..'\)/.test(S.brain) && /await phoneLive\(\) !== false\) return; const r = spawnSync\('node', \['tools\/phone-web\/deploy\.mjs'\]/.test(S.brain), 'the health pass publishes an app that is behind master');
  ok(/else if \(issue && isReq\)/.test(S.land) && S.land.indexOf('else if (issue && isReq)') < S.land.indexOf('else if (issue) await gh(\'PATCH\''), 'one landed PR does not close a request');
  return f;
}
const fails = await run(REAL, SRC, LIVE), rep = (k, a, b) => ({ ...SRC, [k]: SRC[k].split(a).join(b) });
const BREAKS = [
  ['open work is ignored', [{ ...REAL, doneVerdict: (o) => REAL.doneVerdict({ ...o, timeline: [] }) }, SRC, LIVE]],
  ['an unmerged branch is ignored', [{ ...REAL, judge: (gh, i, live) => REAL.judge(async (m, p, b) => (/matching-refs/.test(p) ? [] : gh(m, p, b)), i, live) }, SRC, LIVE]],
  ['his follow-up is ignored', [{ ...REAL, doneVerdict: (o) => REAL.doneVerdict({ ...o, comments: [] }) }, SRC, LIVE]],
  ['an unpublished app counts as live', [{ ...REAL, doneVerdict: (o) => REAL.doneVerdict({ ...o, live: true }) }, SRC, LIVE]],
  ['settle does nothing', [{ ...REAL, settle: async () => [] }, SRC, LIVE]],
  ['settle believes everything', [{ ...REAL, settle: (o) => REAL.settle({ ...o, gh: async (m, p, b) => (/timeline/.test(p) ? [] : o.gh(m, p, b)) }) }, SRC, LIVE]],
  ['an unreadable site counts as live', [REAL, SRC, { ...LIVE, phoneLive: async (o) => (await LIVE.phoneLive(o)) ?? true }]],
  ['go.mjs marks done by itself', [REAL, rep('go', 'R.judge(gh,', 'R.jx(gh,'), LIVE]], ['a stale app stays online', [REAL, rep('brain', 'await phoneLive() !== false', 'true'), LIVE]], ['the health pass forgets', [REAL, rep('brain', 'settle({ gh, live', 'sx({ gh, live'), LIVE]], ['a PR closes the request', [REAL, rep('land', 'issue && isReq', 'issue && isRex'), LIVE]],
];
let caught = 0; for (const [n, a] of BREAKS) { if ((await run(...a).catch(() => ['threw'])).length) caught++; else console.log(' NOT CAUGHT:', n); }
for (const x of fails) console.log(' FAIL:', x);
console.log(`requestdonecheck: ${caught} breaks caught (of ${BREAKS.length})`);
process.exit(fails.length || caught < BREAKS.length ? 1 : 0);
