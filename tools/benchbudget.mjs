// tools/benchbudget.mjs — performance budget (#7770). Pure rules + a small CLI; with no args it is the check.
//   node tools/benchbudget.mjs record <bench.json> <store.json> <sha> [pr]   append one landing's numbers
//   node tools/benchbudget.mjs spread <store.json>                          run-to-run spread per benchmark (10-run file)
//   node tools/benchbudget.mjs gate <store.json>                            exit 3 + print regressions of the newest entry
//   node tools/benchbudget.mjs streak <store.json> <sha>...             exit 5 when any listed landing has no entry (#11386)
//   node tools/benchbudget.mjs fresh <store.json> <sha>                    exit 5 when the newest landing has no entry (#11386)
//   node tools/benchbudget.mjs plan <store.json> <open-issues.json> [old.json]  #12852: one issue per regressed bench, updated not duplicated; prints JSON actions
//   node tools/benchbudget.mjs oldsha <store.json>                           #14760: sha to re-measure on this runner when a micro.* bench regressed (else nothing)
//   node tools/benchbudget.mjs trend <store.json>                           latest value + 7-day trend (go.mjs status)
// Lower is better for every benchmark. Alerts only: the caller opens a `perf-regression` issue, never blocks the lander.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import _os from 'node:os';

export const BENCHES = ['meanMs', 'p95Ms', 'drawsPerFrame', 'trisPerFrame', 'worldMB', 'arenaMB', 'genMsPerChunk', 'remeshMsPerSection', 'entityTickMs60'];   // CPU frame prep, stalls, submitted geometry, memory
export const MIN_BUDGET = 0.10, SPREAD_MULT = 3, WINDOW = 5, MAX_SPREAD = 0.10, STALE_DAYS = 14, STATUS_STALE_DAYS = 2;   // #12852: go.mjs status goes red after 2 days without an entry

export const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// relative spread of repeated runs of one benchmark: (max-min)/median
export const spread = (runs) => { const m = median(runs); return m ? (Math.max(...runs) - Math.min(...runs)) / m : 0; };
// a benchmark whose spread exceeds 10% must be rewritten or dropped
export const unstable = (spreads) => Object.keys(spreads).filter((k) => spreads[k] > MAX_SPREAD);

// entry = { sha, pr, t, v:{bench:number} }; store = { spread:{bench:rel}, entries:[...] } oldest first
// #13141: numbers depend on the machine (and, for the STREAMING benches, on how far streaming got), so only same-runner priors count
export const runnerKey = (os = _os) => `${os.platform()}/${os.cpus().length}/${(os.cpus()[0] || {}).model || '?'}`;
export const STREAMING = ['drawsPerFrame', 'trisPerFrame', 'worldMB', 'arenaMB'];   // wall-clock streaming progress: gated only once a 10-run spread exists for them
const priors = (store, entry) => store.entries.filter((e) => e !== entry && e.t <= entry.t && e.runner === entry.runner).slice(-WINDOW);
export function regressions(store, entry = store.entries[store.entries.length - 1]) {
  const prior = priors(store, entry), out = [];
  if (prior.length < 3) return out;
  // #13111: runner load moves every bench at once (store spread is empty); divide out the common-mode move (median relative change over all benches, >=3 of them)
  const rels = {};
  for (const k of Object.keys(entry.v)) { const base = median(prior.map((e) => e.v[k]).filter((x) => typeof x === 'number')); if (base > 0 && typeof entry.v[k] === 'number') rels[k] = { base, rel: entry.v[k] / base - 1 }; }
  const all = Object.values(rels).map((r) => r.rel), common = all.length >= 3 ? Math.max(0, median(all)) : 0;
  for (const k of Object.keys(rels)) {
    if (STREAMING.includes(k.split('.').pop()) && (store.spread || {})[k] === undefined) continue;
    const { base } = rels[k], sp = (store.spread || {})[k] ?? 0, limit = Math.max(SPREAD_MULT * sp, MIN_BUDGET), rel = (1 + rels[k].rel) / (1 + common) - 1;
    if (rel > limit) out.push({ bench: k, base, now: entry.v[k], rel, limit, sha: entry.sha, pr: entry.pr });
  }
  return out;
}
// #14760: the same CPU name is not the same speed (9V45 runners slowed, #14744/#14745 were false). Before a micro.* alert, the oldest
// sha of the baseline window is measured again on THIS runner; if today's number is within the limit of that, it is the host, not the code.
export const oldSha = (store) => { const e = store.entries[store.entries.length - 1]; return e && regressions(store, e).some((r) => r.bench.startsWith('micro.')) ? priors(store, e)[0].sha : ''; };
// `here` = flatten()ed numbers of that old sha on this runner; anything missing keeps the alert
export const confirm = (regs, here = {}) => regs.filter((r) => !(r.bench.startsWith('micro.') && here[r.bench] > 0 && r.now / here[r.bench] - 1 <= r.limit));

// a dead bench must not look green: the newest landing has to be in the store
export const hasEntry = (store, sha) => !!sha && store.entries.some((e) => e.sha === sha);
export const stale = (store, now = Date.now()) => !store.entries.length || now - store.entries[store.entries.length - 1].t > STALE_DAYS * 864e5;

// #12852: one perf-regression issue per regressed bench (title carries no sha); an open one is updated with a comment, never duplicated.
// openTitles = titles of open perf-regression issues -> [{action:'create'|'comment', title, body}]
export function plan(regs, openTitles) {
  return regs.map((x) => { const title = `perf-regression: ${x.bench}`, body = `${x.bench}: ${x.base} -> ${x.now} (+${(x.rel * 100).toFixed(1)}% > ${(x.limit * 100).toFixed(1)}%) sha ${x.sha} PR #${x.pr}`;
    return { action: openTitles.includes(title) ? 'comment' : 'create', title, body }; });
}

export function trend(store, now = Date.now()) {
  const last = store.entries[store.entries.length - 1]; if (!last) return ['perf: BENCH DEAD - no data yet'];
  if (now - last.t > STATUS_STALE_DAYS * 864e5) return [`perf: BENCH DEAD - newest entry ${last.sha.slice(0, 9)} is ${((now - last.t) / 864e5).toFixed(1)} days old (limit ${STATUS_STALE_DAYS}); numbers withheld`];
  // only the same runner (#13141): one week-old run on a faster CPU read as "+25% slower" when nothing had moved
  const prior = store.entries.filter((e) => e !== last && e.runner === last.runner && now - e.t <= 7 * 864e5);
  return Object.keys(last.v).map((k) => {
    const xs = prior.map((e) => e.v[k]).filter((x) => typeof x === 'number'), base = xs.length ? median(xs) : 0;
    return `${k} ${last.v[k]} (${base ? `${((last.v[k] / base - 1) * 100).toFixed(1)}% vs 7d, same CPU, n=${xs.length}` : 'n/a vs 7d: no earlier run on this CPU'})`;
  });
}

const here = (f) => { try { return flatten(JSON.parse(readFileSync(f, 'utf8'))); } catch { return {}; } };   // no / broken re-measure keeps the alert
const load = (f) => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { spread: {}, entries: [] };
export const flatten = (j) => { const v = {}; for (const r of j.runs || []) for (const k of BENCHES) if (typeof r[k] === 'number') v[`${r.label || r.preset}.${k}`] = r[k]; return v; };

function selfcheck() {
  let breaks = 0, bad = 0;
  const ok = (c, m) => { if (!c) { bad++; console.log('FAIL  ' + m); } };
  const mk = (vals, sp) => ({ spread: { x: sp }, entries: vals.map((v, i) => ({ sha: 's' + i, pr: i, t: i * 1000, v: { x: v } })) });
  const base = [100, 101, 99, 100, 100];
  ok(regressions(mk([...base, 100], 0.02)).length === 0, 'steady run flagged');
  // injected slow loop (+25%) must be detected
  ok(regressions(mk([...base, 125], 0.02)).length === 1, 'injected regression missed'); breaks++;
  // spread rule: 3x a 6% spread = 18%, so +15% is noise, +20% is not
  ok(regressions(mk([...base, 115], 0.06)).length === 0, 'spread rule ignored (+15% at 6% spread)'); breaks++;
  ok(regressions(mk([...base, 120], 0.06)).length === 1, 'spread rule too loose'); breaks++;
  // floor: tiny spread still allows 10%
  ok(regressions(mk([...base, 109], 0)).length === 0, '10% floor ignored'); breaks++;
  // baseline is the median of the last 5, not the mean or the oldest
  ok(regressions(mk([300, 300, 100, 100, 100, 100, 100, 125], 0.02)).length === 1, 'baseline not last-5 median'); breaks++;
  ok(unstable({ a: 0.2, b: 0.05 }).join() === 'a', 'unstable bench kept'); breaks++;
  ok(spread([100, 110, 100]) > 0.09 && spread([100, 100]) === 0, 'spread math');
  // chunk-gen microbench (benchmicro.mjs) rows must reach the store, and a slower generator must trip the gate
  const fv = flatten({ runs: [{ label: 'micro', genMsPerChunk: 20 }] });
  ok(fv['micro.genMsPerChunk'] === 20, 'micro bench not recorded'); breaks++;
  const gm = (v) => ({ spread: { g: 0.02 }, entries: [20, 20, 21, 20, 20, v].map((x, i) => ({ sha: 's' + i, pr: i, t: i * 1000, v: { g: x } })) });
  ok(regressions(gm(26)).length === 1 && regressions(gm(21)).length === 0, 'slower chunk gen undetected'); breaks++;
  // #13141: a different runner (or no runner key) must not be compared; same runner +100% must be
  const rk = (vals, last) => ({ spread: { x: 0.02 }, entries: vals.map((v, i) => ({ sha: 's' + i, pr: i, t: i * 1000, runner: i === vals.length - 1 ? last : 'A', v: { x: v } })) });
  ok(regressions(rk([...base, 200], 'B')).length === 0, 'other-runner +100% flagged');
  ok(regressions(rk([...base, 200], 'A')).length === 1, 'same-runner +100% missed'); breaks++;
  const rs = { spread: {}, entries: [...base, 300].map((v, i) => ({ sha: 's' + i, pr: i, t: i * 1000, runner: 'A', v: { 'low.drawsPerFrame': v } })) };
  ok(regressions(rs).length === 0, 'streaming bench gated without a spread'); breaks++;
  // #13111: empty spread + uniform +30% on every bench (runner load) is noise; one bench +30% alone is not
  const ub = (f, hit) => ({ spread: {}, entries: [0, 1, 2, 3, 4, 5].map((i) => ({ sha: 's' + i, pr: i, t: i * 1000, runner: 'A', v: { meanMs: 60, p95Ms: 90, 'low.worldMB': 6.4, genMsPerChunk: 5, ...(i === 5 ? { meanMs: 60 * f, p95Ms: 90 * f, 'low.worldMB': 6.4 * f, genMsPerChunk: 5 * (hit ? 1.3 : f) } : {}) } })) });
  ok(regressions(ub(1.3, false)).length === 0, 'uniform +30% under empty spread flagged'); breaks++;
  ok(regressions(ub(1, true)).length === 1, 'single-bench +30% hidden by common-mode'); breaks++;
  // stale baseline
  ok(stale(mk(base, 0.02), 40 * 864e5) && !stale(mk(base, 0.02), 2000), 'stale baseline undetected'); breaks++;
  // #11386: a store without the newest landing (dead bench) must fail the freshness rule
  const fs0 = mk(base, 0.02);
  ok(hasEntry(fs0, 's3') && !hasEntry(fs0, 'newsha') && !hasEntry({ entries: [] }, 's0') && !hasEntry(fs0, ''), 'freshness rule: missing landing accepted'); breaks++;
  // #11386 done-when: three consecutive landings must each have an entry; one hole anywhere in the run fails
  ok(streakMissing(fs0, ['s3', 's2', 's1']).length === 0 && streakMissing(fs0, ['s3', 'x9', 's1']).join() === 'x9' && streakMissing(fs0, []).length === 1, 'streak rule: hole accepted'); breaks++;
  ok(cleanPr('123') === 123 && cleanPr('{"message":"Resource not accessible"}') === null && cleanPr('') === null && cleanPr(undefined) === null, 'pr field accepts an API error body'); breaks++;
  // #12852: stale store must read DEAD in status, not "0.0% vs 7d"; one issue per bench, comment when already open
  const ts = { spread: {}, entries: [{ sha: 'abcdefghijk', t: 0, v: { x: 1 } }] };
  ok(/BENCH DEAD/.test(trend(ts, 3 * 864e5)[0]) && !/vs 7d/.test(trend(ts, 3 * 864e5).join()) && /vs 7d/.test(trend(ts, 864e5).join()) && /DEAD/.test(trend({ entries: [] })[0]), 'stale store not shown dead in status'); breaks++;
  const tr = (r) => trend({ entries: [{ sha: 's0', t: 0, runner: r, v: { x: 10 } }, { sha: 's1', t: 1000, runner: 'A', v: { x: 20 } }] }, 2000)[0];
  ok(/no earlier run on this CPU/.test(tr('B')) && /100\.0% vs 7d/.test(tr('A')), 'status trend compares across CPUs'); breaks++;
  const rg = [{ bench: 'a', base: 1, now: 2, rel: 1, limit: .1, sha: 's1', pr: 1 }, { bench: 'b', base: 1, now: 2, rel: 1, limit: .1, sha: 's1', pr: 1 }];
  const pl = plan(rg, ['perf-regression: a']);
  ok(pl.length === 2 && pl[0].action === 'comment' && pl[1].action === 'create' && pl[0].title === 'perf-regression: a' && !/s1/.test(pl[0].title), 'issue plan: not one-per-bench-and-updated'); breaks++;
  // #14760: old sha also slow here = dropped; old sha still fast here = kept; no re-measure = kept; low.* never dropped
  const cs = (k) => ({ spread: {}, entries: [...base, 125].map((v, i) => ({ sha: 's' + i, pr: i, t: i * 1000, runner: 'A', v: { [k]: v } })) });
  const cr = regressions(cs('micro.genMsPerChunk'));
  ok(cr.length === 1 && confirm(cr, { 'micro.genMsPerChunk': 122 }).length === 0, 'host slowdown (old sha slow here too) still alerted'); breaks++;
  ok(confirm(cr, { 'micro.genMsPerChunk': 100 }).length === 1, 'real regression dropped (old sha fast here)'); breaks++;
  ok(confirm(cr).length === 1 && confirm(cr, {}).length === 1 && confirm(cr, { 'micro.genMsPerChunk': 0 }).length === 1, 'missing re-measure dropped the alert'); breaks++;
  ok(confirm(regressions(cs('low.meanMs')), { 'low.meanMs': 125 }).length === 1, 'browser bench dropped by the micro re-measure'); breaks++;
  const long = cs('micro.genMsPerChunk'); long.entries.unshift({ sha: 'before', pr: 0, t: -1, runner: 'A', v: { 'micro.genMsPerChunk': 100 } }, { sha: 'other', pr: 0, t: -1, runner: 'B', v: {} });
  ok(oldSha(long) === 's0' && oldSha(cs('low.meanMs')) === '' && oldSha(mk(base, 0)) === '' && oldSha({ entries: [] }) === '', 'old sha is not the oldest of the baseline window'); breaks++;
  console.log(bad ? `FAIL  benchbudget: ${bad} problem(s)` : `ok    benchbudget: ${breaks} breaks caught`);
  process.exit(bad ? 1 : 0);
}

// #11386: `gh api` prints its 403 JSON on stdout, which landed in the first real entry as the PR; keep digits only
function cleanPr(x) { return /^\d+$/.test(String(x ?? '').trim()) ? Number(x) : null; }

// shas newest-first; returns the ones with no entry (an empty list is itself a failure)
function streakMissing(s, shas) { return shas.length ? shas.filter((x) => !hasEntry(s, x)) : ['(no landings given)']; }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, a, b, sha, pr] = process.argv.slice(2);
  if (!cmd) selfcheck();
  else if (cmd === 'record') { const s = load(b); s.entries.push({ sha, pr: cleanPr(pr), t: Date.now(), runner: runnerKey(), v: flatten(JSON.parse(readFileSync(a, 'utf8'))) }); s.entries = s.entries.slice(-200); writeFileSync(b, JSON.stringify(s)); }
  else if (cmd === 'spread') { const s = load(a), keys = Object.keys(s.entries[0]?.v || {}); s.spread = {}; for (const k of keys) s.spread[k] = spread(s.entries.map((e) => e.v[k])); writeFileSync(a, JSON.stringify(s)); console.log(JSON.stringify(s.spread)); const u = unstable(s.spread); if (u.length) { console.log('UNSTABLE (>10%, rewrite or drop): ' + u.join(', ')); process.exit(4); } }
  else if (cmd === 'gate') { const s = load(a), r = regressions(s); if (stale(s)) console.log('STALE baseline'); for (const x of r) console.log(`perf-regression ${x.bench}: ${x.base} -> ${x.now} (+${(x.rel * 100).toFixed(1)}% > ${(x.limit * 100).toFixed(1)}%) sha ${x.sha} PR #${x.pr}`); process.exit(r.length ? 3 : 0); }
  else if (cmd === 'plan') console.log(JSON.stringify(plan(confirm(regressions(load(a)), here(sha)), JSON.parse(readFileSync(b, 'utf8')))));
  else if (cmd === 'oldsha') console.log(oldSha(load(a)));
  else if (cmd === 'fresh') { const ok = hasEntry(load(a), b); console.log(ok ? `ok    bench entry for ${b}` : `FAIL  bench: no entry for newest landing ${b} (bench dead?)`); process.exit(ok ? 0 : 5); }
  else if (cmd === 'streak') { const m = streakMissing(load(a), process.argv.slice(4)); console.log(m.length ? `FAIL  bench: no entry for ${m.join(' ')}` : 'ok    every listed landing has a bench entry'); process.exit(m.length ? 5 : 0); }
  else if (cmd === 'trend') console.log(trend(load(a)).join('\n'));
}
