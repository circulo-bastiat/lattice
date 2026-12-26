// #12214: fullStale honours the once-a-day same-sha rule (#11387). Feeds it cases, then breaks it.
import { readFileSync } from 'node:fs';
import { fullStale } from './infra/runnerguard.mjs';
import { all, sameShaHeld } from './staleness.mjs';
const H = 3600e3, now = Date.parse('2026-11-17T12:00:00Z'), at = new Date(now - 17 * H).toISOString();
const run = (c, sha = 'aaa') => [{ status: 'completed', conclusion: c, updated_at: at, head_sha: sha }];
const gpu = [{ name: 'g', status: 'online', labels: ['gpu'] }];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const cases = (f) => [
  f(run('success'), gpu, now, 6, true, { masterSha: 'aaa' }) === null,
  f(run('success'), gpu, now, 6, true, { sameSha: true }) === null,
  /no full-suite result for 17 h/.test(f(run('success'), gpu, now, 6, true, { masterSha: 'bbb' }) || ''),
  f([{ status: 'in_progress', conclusion: null, created_at: new Date(now - 20 * 60e3).toISOString() }, ...run('success')], gpu, now, 6, true, { masterSha: 'bbb' }) === null,   // #12888
  /no full-suite result/.test(f([{ status: 'in_progress', conclusion: null, created_at: new Date(now - 4 * H).toISOString() }, ...run('success')], gpu, now, 6, true, { masterSha: 'bbb' }) || ''),
  /no full-suite result for 17 h/.test(f(run('failure'), gpu, now, 6, true, { masterSha: 'aaa', sameSha: true }) || ''),
  /no full-suite result/.test(f(run('success'), gpu, now + 8 * H, 6, true, { masterSha: 'aaa' }) || ''),
];
ok(cases(fullStale).every(Boolean), 'cases: ' + cases(fullStale).join(','));
const brks = { 'ignores sameSha': (r, g, n, h, o) => fullStale(r, g, n, h, o), 'always null': () => null, 'ignores in-flight': (r, g, n, h, o, x) => fullStale(r.filter((y) => y.status === 'completed'), g, n, h, o, x), 'exempts failures': (r, g, n, h, o, x) => fullStale(r.map((y) => ({ ...y, conclusion: 'success' })), g, n, h, o, x), 'no day limit': (r, g, n, h, o, x) => fullStale(r, g, n - 8 * H, h, o, x) };
let n = 0; for (const [k, f] of Object.entries(brks)) { if (cases(f).every(Boolean)) { bad++; console.log('NOT caught: ' + k); } else n++; }
const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
ok(/masterSha: msha0/.test(src('brain/brain.mjs')), 'wired in brain');
// #14797, the hosted shape: private full-suite.yml runs are all 'skipped', so only the full-state and master commit dates are known
const state = now - 3.5 * H, hosted = (held) => {
  const at = (state0, master, over = state0) => all('/nonexistent', now, () => null, { matrix: over, 'tia map': state0, metrics: now - 5 * H }, held(state0, master, now));
  const st = (J, k) => J.find((j) => j.name === k).stale;
  return [
    !st(at(state, now - 5 * H), 'matrix') && !st(at(state, now - 5 * H), 'tia map'),
    st(at(state, now - 5 * H), 'metrics'),
    st(at(state, now - H), 'matrix') && st(at(state, now - H), 'tia map'),   // master moved after the full run
    st(at(now - 25 * H, now - 30 * H), 'tia map'),   // over a day old
    st(at(0, now - 5 * H, state), 'matrix'),   // no full-state branch
  ];
};
ok(hosted(sameShaHeld).every(Boolean), 'hosted cases: ' + hosted(sameShaHeld).join(','));
const hbrks = { 'never holds': () => 0, 'always holds': () => now, 'ignores master': (s, m, t) => sameShaHeld(s, 1, t), 'no day limit': (s, m, t) => sameShaHeld(s, m, Math.min(t, s + H)) };
for (const [k, f] of Object.entries(hbrks)) { if (hosted(f).every(Boolean)) { bad++; console.log('NOT caught: ' + k); } else n++; }
ok(/S\.sameShaHeld\(stateAt, masterAt\)/.test(src('go.mjs')), 'wired in go.mjs status');
console.log(`fullstalesameshacheck: ${bad ? 'FAILED' : 'ok'}, ${n} breaks caught`); process.exit(bad ? 1 : 0);
