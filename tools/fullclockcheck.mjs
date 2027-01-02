#!/usr/bin/env node
// fullclockcheck.mjs - #9180: GitHub drops the full suite's 2-hourly cron ticks, so the brain tick (its own clock) dispatches it when
// the newest run is over 130 min old. fullDispatchDue decides; the brain health pass and tick.sh are wired to it. Then anti-vacuity.
import { readFileSync } from 'node:fs';
import { fullDispatchDue } from './infra/runnerguard.mjs';
const N = Date.parse('2026-10-21T04:00:00Z'), M = 60e3;
const run = (minAgo, status = 'completed') => ({ created_at: new Date(N - minAgo * M).toISOString(), status });
function cases(due) {
  const bad = [], t = (n, c) => { let r = false; try { r = !!c(); } catch {} if (!r) bad.push(n); };
  t('a run 3 h old is overdue', () => due([run(180)], N) === true);
  t('a run 100 min old is not', () => due([run(100)], N) === false);
  t('no run ever is overdue', () => due([], N) === true);
  t('a run in progress blocks it', () => due([run(10, 'in_progress'), run(300)], N) === false);
  t('a queued run blocks it', () => due([run(10, 'queued'), run(300)], N) === false);
  t('FULL_MODE=off never dispatches', () => due([run(300)], N, { mode: 'off' }) === false);
  t('a disabled workflow never dispatches', () => due([run(300)], N, { state: 'disabled_manually' }) === false);
  t('not twice within 45 min', () => due([run(300)], N, { lastDispatch: N - 20 * M }) === false);
  t('again after 45 min', () => due([run(300)], N, { lastDispatch: N - 50 * M }) === true);
  t('the newest run counts, not the first listed', () => due([run(300), run(30)], N) === false);
  t('#9721: a run whose jobs were all skipped (a push) is no full run', () => due([{ ...run(30), conclusion: 'skipped' }, run(300)], N) === true);
  t('#9721: a cancelled run is no full run', () => due([{ ...run(30), conclusion: 'cancelled' }, run(300)], N) === true);
  t('#11387: the same master sha already ran: not again within a day', () => due([run(180)], N, { lastDispatch: N - 185 * M, sameSha: true }) === false);
  t('#11387: the same sha a day later runs once more', () => due([run(1500)], N, { lastDispatch: N - 1505 * M, sameSha: true }) === true);
  t('#11387: same sha but the dispatched run was cancelled: retried', () => due([{ ...run(180), conclusion: 'cancelled' }, run(400)], N, { lastDispatch: N - 185 * M, sameSha: true }) === true);
  t('#14936: same sha but the dispatched run failed: retried', () => due([{ ...run(180), conclusion: 'failure' }, { ...run(400), conclusion: 'success' }], N, { lastDispatch: N - 185 * M, sameSha: true }) === true);
  t('#14936: a failed run is still not retried before 130 min', () => due([{ ...run(100), conclusion: 'failure' }], N, { lastDispatch: N - 105 * M, sameSha: true }) === false);
  t('#11387: a new master sha is due as before', () => due([run(180)], N, { lastDispatch: N - 185 * M, sameSha: false }) === true);
  return bad;
}
let asserts = 0, fails = 0, breaks = 0;
const ok = (c, m) => { asserts++; if (!c) { fails++; console.log('  FAIL ' + m); } };
const b = cases(fullDispatchDue); ok(!b.length, 'cases: ' + b.join('; '));
const brain = readFileSync(new URL('./brain/brain.mjs', import.meta.url), 'utf8'), tick = readFileSync(new URL('./brain/tick.sh', import.meta.url), 'utf8');
ok(/fullDispatchDue\(fr2, now/.test(brain) && /full-suite\.yml\/dispatches/.test(brain) && /lastFullDispatch/.test(brain) && /sameSha: !!msha && msha === h1\.lastFullSha/.test(brain) && /h1\.lastFullSha = msha/.test(brain), 'wired: the health pass dispatches the full suite when overdue');
ok(/FULL_MODE/.test(tick), 'wired: tick.sh passes FULL_MODE');
for (const [name, d] of [['counts skipped runs (#9721)', (r, n, o = {}) => fullDispatchDue((r || []).map((x) => ({ ...x, conclusion: 'success' })), n, o)], ['never dispatches', () => false], ['always dispatches', () => true], ['ignores a running run', (r, n, o = {}) => fullDispatchDue([], n, o)], ['ignores FULL_MODE=off', (r, n, o = {}) => fullDispatchDue(r, n, { ...o, mode: 'on' })], ['no 45-min gap', (r, n, o = {}) => fullDispatchDue(r, n, { ...o, lastDispatch: 0 })], ['re-runs an unchanged master (#11387)', (r, n, o = {}) => fullDispatchDue(r, n, { ...o, sameSha: false })], ['never re-runs the same sha, even a day later', (r, n, o = {}) => fullDispatchDue(r, n, { ...o, sameShaMin: 1e9 })], ['a failed run counts as tested (#14936)', (r, n, o = {}) => fullDispatchDue((r || []).map((x) => (x.conclusion === 'failure' ? { ...x, conclusion: 'success' } : x)), n, o)], ['uses the oldest run', (r, n, o = {}) => fullDispatchDue(r.slice().reverse().slice(0, 1), n, o)]]) {
  const c = cases(d).length > 0; ok(c, `break "${name}" must be caught`); if (c) { breaks++; console.log(`  ✓ break "${name}" caught`); }
}
console.log(`fullclockcheck: ${asserts} assertions, ${fails} failures, ${breaks} breaks caught`);
process.exit(fails ? 1 : 0);
