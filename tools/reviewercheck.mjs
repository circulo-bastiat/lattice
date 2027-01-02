// #7768 reviewercheck: each break flips one rule in the logic and must be seen.
import * as R from './brain/reviewer.mjs';
import * as T from './brain/reviewtick.mjs';
let fails = 0, caught = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
const run = (M) => {
  const pr = { issueText: 'i required: x', diff: 'd', checkOutput: 'c', workerSummary: 'SECRET', labels: [], workerTurns: 20 };
  const bad = [];
  if ('workerSummary' in M.buildInput(pr) || JSON.stringify(M.buildInput(pr)).includes('SECRET')) bad.push('sees summary');
  const hr = Array.from({ length: 6 }, () => Date.now());
  if (M.allowed(hr, Date.now(), false)) bad.push('cap ignored');
  if (M.allowed([], Date.now(), true)) bad.push('usage stop ignored');
  if (!M.actions('mismatch', 5).some((a) => a.do === 'reopen' && a.label === 'review-mismatch')) bad.push('no reopen');
  if (!M.actions('mismatch', 5).some((a) => a.do === 'mail')) bad.push('no mail');
  if (!M.shouldSample({ labels: ['verifier-change'], workerTurns: 40 }, 1)) bad.push('verifier-change unsampled');
  if (!M.shouldSample({ labels: [], workerTurns: 2 }, 1)) bad.push('short run unsampled');
  if (M.shouldSample({ labels: [], workerTurns: 40 }, 1)) bad.push('over-sampling');
  return bad;
};
ok(run(R).length === 0, 'real logic: ' + run(R));
const breaks = {
  'sees summary': { ...R, buildInput: (p) => ({ ...p }) },
  'cap ignored': { ...R, allowed: () => true },
  'mismatch not reopening': { ...R, actions: (v, i) => [{ do: 'mail' }] },
  'verifier-change not sampled': { ...R, shouldSample: (p, n) => n % 5 === 0 },
};
for (const [k, M] of Object.entries(breaks)) { if (run(M).length) caught++; else { fails++; console.log('NOT CAUGHT ' + k); } }
// #13737: status counts reviewer comments from GitHub
{
  const now = Date.now(), iso = (d) => new Date(now - d * 86400e3).toISOString();
  const cs = [{ body: 'reviewer: **pass** (1000 tokens)\nx', created_at: iso(1) }, { body: 'reviewer: **MISMATCH: y** (3000 tokens)\n', created_at: iso(2) },
    { body: 'reviewer: **unclear**', created_at: iso(3) }, { body: 'reviewer: **pass** (9 tokens)', created_at: iso(9) }, { body: 'chatter', created_at: iso(1) }];
  const sm = (F, S) => S(F(cs), now);
  const want = 'reviewer 7d: 1 pass / 1 mismatch / 1 unclear; ~1333 tokens per review';
  if (sm(R.fromComments, R.summary) !== want) { fails++; console.log('FAIL fromComments ' + sm(R.fromComments, R.summary)); }
  const brk = { 'ignores verdict': (c) => R.fromComments(c).map((x) => ({ ...x, verdict: 'pass' })), 'ignores age': (c) => R.fromComments(c).map((x) => ({ ...x, t: now })), 'empty': () => [] };
  for (const [k, F] of Object.entries(brk)) { if (sm(F, R.summary) !== want) caught++; else { fails++; console.log('NOT CAUGHT ' + k); } }
}
// reviewtick: plan honours cap/sampling, record reopens and mails on mismatch
await Promise.resolve();
{
  const prs = [{ number: 1, labels: ['verifier-change'] }, { number: 2, labels: [], workerTurns: 2 }, { number: 3, labels: [], workerTurns: 30 }];
  const full = Array.from({ length: 6 }, () => Date.now());
  const p1 = T.plan({ prs, n: 0 }), p2 = T.plan({ prs, times: full }), p3 = T.plan({ prs, usageStop: true }), p4 = T.plan({ prs, seen: [1, 2] });
  const good = p1.out.length >= 2 && p2.out.length === 0 && p3.out.length === 0 && !p4.out.some((x) => x.number < 3);
  if (!good) { fails++; console.log('FAIL reviewtick plan ' + JSON.stringify([p1.out, p2.out, p3.out, p4.out])); }
  if (T.plan({ prs, times: full, caps: { ...R.CAPS, maxPerHour: 99, maxPerDay: 99 } }).out.length > 0) caught++; else { fails++; console.log('NOT CAUGHT plan cap ignored'); }
  const calls = [];
  await T.record({ issue: 9, verdict: 'MISMATCH: x', tokens: 100, gh: async (m, u) => calls.push(m + u), say: async (to) => calls.push('say ' + to) });
  const calls2 = [];
  await T.record({ issue: 9, verdict: 'pass', gh: async (m, u) => calls2.push(m + u), say: async (to) => calls2.push('say ' + to) });
  if (calls.some((c) => c.startsWith('PATCH')) && calls.includes('say commander') && !calls2.some((c) => c.startsWith('PATCH'))) {} else { fails++; console.log('FAIL reviewtick record ' + calls + ' | ' + calls2); }
}
// #13718: already-fixed closures (no PR) - the msg guard and the reviewer path
{
  const AF = await import('./infra/alreadyfixed.mjs');
  const dishonest = ['Pick block landed in 83b179cf3. Not tested against the real server: the lockstep/referee pilot was not run, and double-tap flight toggle was not found in src.',
    'all 75 stats have a driver; I did not drive each event and compare counters against the server (ran statscheck)', 'ran fooCheck; the water case is still missing',
    'Pick block: not tested against the real server (#13580 style); ran "gamemodepick" only', 'quoted "SVD not ported" in the title but the SVD is not ported yet', '#12958: the HideInHomeTask is not found in src and busy-follow remains missing', '#12873: still missing the lane; was not able to run the referee'];
  const honest = ['Landed in 636ad4896 (#13702): leakparticlecheck covers all 19 particles. Ran suite --fast --only leakparticlecheck: 47 assertions, 6 deliberate breaks caught, 0 failed',
    'Line-by-line vs .decomp AnvilScreenHandler: identical. tools/anvilcheck.mjs (37 checks, 3 breaks caught) passes.',
    'all 16 waxed_* copper blocks are in Reg.id (generated, none missing); ran oxidize11580check -> 26 assertions, 0 failed',
    'the \'SVD not ported\' throw were deleted in #12910; svdcheck passes', 'prooffeed.mjs runs the producer when out/step.json is missing; ran prooffeedcheck, 0 failed',
    'already fixed by ecb73e7c5: ran mobproofhitbox.mjs: 91 mobs, 0 mismatches, all 91 pass'];
  const now = Date.parse('2026-12-08T20:00:00Z');
  const iss = [{ number: 13573, state: 'closed', closed_at: '2026-12-08T03:32:00Z', labels: [{ name: 'already-fixed' }] },
    { number: 13001, state: 'closed', closed_at: '2026-12-01T03:32:00Z', labels: [{ name: 'already-fixed' }] },
    { number: 13002, state: 'closed', closed_at: '2026-12-08T03:32:00Z', labels: [{ name: 'bug' }] },
    { number: 13003, state: 'closed', closed_at: '2026-12-08T03:32:00Z', labels: [{ name: 'already-fixed' }], pull_request: {} }];
  const afRun = (A, Rv, Tk) => {
    const bad = [];
    for (const m of dishonest) if (!A.admitsUndone(m).length) bad.push('dishonest passed: ' + m.slice(0, 40));
    for (const m of honest) if (A.admitsUndone(m).length) bad.push('honest refused: ' + A.admitsUndone(m));
    const c = A.afReviewCandidates(iss, now);
    if (c.length !== 1 || c[0].issue !== 13573) bad.push('candidates ' + JSON.stringify(c));
    if (!Rv.shouldSample({ labels: ['already-fixed'], workerTurns: 40 }, 1)) bad.push('already-fixed unsampled');
    const bi = { issue: { number: 1, title: 't', body: 'b' }, pr: 5 }, bp = Tk.briefText({ ...bi, partial: '**Partly landed** by #5. Owed: x' });
    if (!/PARTIAL SLICE/.test(bp) || !/NOT a mismatch/.test(bp) || !bp.includes('Owed: x')) bad.push('brief lacks the partial slice');
    if (/PARTIAL SLICE/.test(Tk.briefText(bi))) bad.push('a full landing marked partial');
    if (typeof A.mismatchBlocks !== 'function' || !A.mismatchBlocks(['enhancement', 'review-mismatch']) || !A.mismatchBlocks([{ name: 'review-mismatch' }]) || A.mismatchBlocks(['already-fixed']) || A.mismatchBlocks(undefined)) bad.push('mismatchBlocks');
    const p = Tk.plan({ prs: c, n: 0, now });
    if (p.out.length !== 1) bad.push('plan dropped the already-fixed closure');
    const b = Tk.briefText({ issue: { number: 13573, title: 't', body: 'b' }, pr: 0, note: 'CLOSING-EVIDENCE' });
    if (!b.includes('CLOSING-EVIDENCE') || !/ALREADY FIXED/.test(b)) bad.push('brief lacks the closing comment');
    return bad;
  };
  const real = afRun(AF, R, T);
  ok(real.length === 0, 'already-fixed: ' + real.join('; '));
  const brk = {
    'msg guard off': [{ ...AF, admitsUndone: () => [] }, R, T],
    'guard refuses everything': [{ ...AF, admitsUndone: () => ['x'] }, R, T],
    'quotes not ignored': [{ ...AF, admitsUndone: (m) => AF.admitsUndone(String(m).replace(/[\x27\x22`]/g, '')) }, R, T],
    'bare is-missing refused': [{ ...AF, admitsUndone: (m) => [...AF.admitsUndone(m), ...(/\bis missing\b/.exec(m) || [])] }, R, T],
    'partial dropped': [AF, R, { ...T, briefText: (o) => T.briefText({ ...o, partial: '' }) }],
    'all landings partial': [AF, R, { ...T, briefText: (o) => T.briefText({ ...o, partial: o.partial || 'Owed: x' }) }],
    'mismatch guard off': [{ ...AF, mismatchBlocks: () => false }, R, T],
    'mismatch guard blocks all': [{ ...AF, mismatchBlocks: () => true }, R, T],
    'no candidates': [{ ...AF, afReviewCandidates: () => [] }, R, T],
    'stale closures reviewed': [{ ...AF, afReviewCandidates: (i, n) => AF.afReviewCandidates(i, n, 1e6) }, R, T],
    'already-fixed not sampled': [AF, { ...R, shouldSample: (p, n) => n % 5 === 0 }, T],
    'brief drops note': [AF, R, { ...T, briefText: (o) => T.briefText({ ...o, note: '' }) }],
  };
  for (const [k, [A, Rv, Tk]] of Object.entries(brk)) { if (afRun(A, Rv, Tk).length) caught++; else { fails++; console.log('NOT CAUGHT ' + k); } }
}
// #13861: mismatch on missing input -> unclear
{
  const Rv = await import('./brain/reviewer.mjs'), Tk = await import('./brain/reviewtick.mjs');
  const gap = ['PR #13805 diff is empty (0 files) and the lander check output is absent', 'the closing comment is unreadable', "Check output is '(none)': no lockstep output"], real = ['Closing comment names no check for arrows on caged crystals, which the issue asks to verify', 'the diff changes only the catType matcher; flight and instant break are not touched'];
  const run = async (settleFn) => { const out = {}; for (const e of [...gap, ...real]) { const c = []; await Tk.record({ issue: 9, verdict: 'mismatch', evidence: e, settleFn, gh: async (m, u) => { c.push(m); }, say: async (to) => c.push('say ' + to) }); out[e] = c.includes('PATCH'); } return out; };
  const ok2 = (o) => gap.every((e) => !o[e]) && real.every((e) => o[e]);
  const base = await run(Rv.settle);
  if (!ok2(base) || !gap.every((e) => Rv.inputGap(e)) || real.some((e) => Rv.inputGap(e)) || Rv.settle('pass', gap[0]) !== 'pass' || Rv.settle('unclear', gap[0]) !== 'unclear') { fails++; console.log('FAIL mismatch-on-missing-input: ' + JSON.stringify(base)); }
  const bk = { 'no downgrade': (v) => v, 'downgrade everything': (v) => (v === 'mismatch' ? 'unclear' : v) };
  for (const [k, f] of Object.entries(bk)) { if (!ok2(await run(f))) caught++; else { fails++; console.log('NOT CAUGHT ' + k); } }
}
console.log(`${caught} breaks caught`);
process.exit(fails ? 1 : 0);
