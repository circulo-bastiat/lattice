// selectionmisscheck - #12875: the selection-miss classifier agrees with tia.mjs (a pilot is never selected, an infra lockstep-*check is), every non-build stage lands
// in exactly one class, and the tia source still carries the rule the classifier mirrors. Breaks its own data.
import { readFileSync } from 'node:fs';
import { classify, isPilot, load, untimedShare, MAX_UNTIMED } from './selectionmiss.mjs';
import { pruneTimes } from './infra/mirror.mjs';
let fails = 0, caught = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('  FAIL ' + m); } };
const { stages, core, quarantine, times } = load();
const total = (r) => Object.values(r.out).reduce((a, v) => a + v.n, 0);
const base = classify(stages, core, quarantine, times);
ok(total(base) === stages.filter((s) => s.kind !== 'build').length, 'every non-build stage is in exactly one class');
ok(!isPilot('lockstep-tablecheck') && isPilot('lockstep-cow') && isPilot('lockstep_cow') && !isPilot('lockstepsuitecheck'), 'pilot rule');
ok(/lockstep\[-_\]\/\.test\(id\) && !\/check\$\/\.test\(id\)/.test(readFileSync(new URL('./infra/tia.mjs', import.meta.url), 'utf8')), 'tia.mjs carries the same pilot rule');
ok(!stages.some((s) => s.kind === 'check' && isPilot(s.id) && !/^tools\//.test(s.file || 'tools/')) , 'pilot stages live in tools/');
ok(classify(stages, core, quarantine, times).stale.length === 0, 'tools/stage-times.json holds no id without a stage (#13017)');
{ // #13017: after a full run (the feed holds seconds for most stages) fewer than 10 percent of selectable stages may be untimed
  const sel = stages.filter((s) => s.kind !== 'build' && !isPilot(s.id) && s.kind !== 'browser' && !core.includes(s.id) && !quarantine[s.id]);
  const full = Object.fromEntries(sel.map((s) => [s.id, [1]])), some = Object.fromEntries(sel.slice(0, sel.length >> 1).map((s) => [s.id, [1]]));
  ok(untimedShare(classify(stages, core, quarantine, full)) <= MAX_UNTIMED, 'a fully timed feed passes the 10 percent rule');
  const fed = Object.keys(times).length > stages.length / 2;   // true once a full run has fed tools/stage-times.json
  ok(!fed || untimedShare(base) <= MAX_UNTIMED, 'more than 10 percent of selectable stages are untimed after a full run (#13017)');
  var halfBad = untimedShare(classify(stages, core, quarantine, some)) > MAX_UNTIMED;
}
const brk = (name, bad) => { if (bad) { caught++; console.log('  ✓ caught: ' + name); } else { fails++; console.log('  NOT CAUGHT: ' + name); } };
brk('dropped stage', total(classify(stages.slice(1), core, quarantine, times)) !== total(base));
brk('core emptied', classify(stages, [], quarantine, times).out.core === undefined);
brk('half-timed feed exceeds 10 percent', halfBad);
brk('stale timing id', classify(stages, core, quarantine, { ...times, ghost_zz: [1] }).stale.includes('ghost_zz'));
brk('tablecheck as pilot', (() => { const r = classify([{ id: 'lockstep-tablecheck', kind: 'check' }], [], {}, {}); return !r.out.pilot; })());
{ // #13066: the mirror's snapshot ships the persistent feed as stage-times.json; a feed id with no stage must be dropped on the way, or CI reds the check above
  const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), real = Object.keys(times)[0], pr = pruneTimes({ ...times, ghost_feed_zz: [1] }, root);
  ok(!('ghost_feed_zz' in pr) && real in pr, 'mirror snapshot prunes feed ids that have no stage (#13066)');
  brk('unpruned feed', classify(stages, core, quarantine, { ...times, ghost_feed_zz: [1] }).stale.includes('ghost_feed_zz') && 'ghost_feed_zz' in { ...times, ghost_feed_zz: [1] });
}
console.log(`${n} assertions, ${fails} failed, ${caught} breaks caught`);
process.exit(fails ? 1 : 0);
