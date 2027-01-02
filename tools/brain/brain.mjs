#!/usr/bin/env node
// brain.mjs - what brain.yml runs (#86).
//   node tools/brain/brain.mjs comment   a bus comment arrived (GITHUB_EVENT_PATH): wake a role, or push to Dan
//   node tools/brain/brain.mjs health    every 15 min: find what is wrong, mail the commander (which wakes it),
//                                        push to Dan when it has been wrong for over an hour
// Decisions live in route.mjs (tested by braincheck); this file only gathers facts and acts on them.
import { readFileSync, mkdirSync, rmSync, statSync, existsSync, readdirSync, writeFileSync, utimesSync } from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
import { loadavg, cpus, setPriority } from 'node:os';
import { sourceHash, lockState, texauditDir } from '../texauditjob.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gh, ghAll, rateLimit, busComments } from '../infra/gh.mjs';
import { CFG, history, saveHistory, notify, post, mirrorQuestion, busIssue, P, pendingMail, setPendingMail } from './home.mjs';
import { decide as thinDecide, probeSlices, liveSlices, sliceReason, continueNote } from '../infra/thinfill.mjs';
import { plan as reviewPlan } from './reviewtick.mjs';
import { prune } from '../infra/prune.mjs';
import { sweep as rebaseSweep } from '../infra/autorebase.mjs';
import { stalled, climb, rungs as ladderRungs, BEAT_MIN, allCapped } from '../infra/ladder.mjs';
import { shouldAsk, askText, STATUS_AT } from '../infra/statusall.mjs';
import { clearNoclaim, diskRungVM, restartRunners } from '../infra/ladderlocal.mjs';
import { mobList, mobHash, readLedger, pickMobs, provenSet, readVisual, pruneVisual } from './auditledger.mjs';
import { runnerMode, plan as packPlan, dispatchPacks, poolTag, packCounts, readDoneSlots, liveSlots, mirrorPackRuns, mirrorCreds, mirrorPackSummary, packWorkers } from '../infra/workerpack.mjs';
import { LANE, laneSlots } from '../infra/phaselane.mjs';
import { carryAnswer } from '../infra/bus.mjs';
import { pollPlan } from './poll.mjs';   // #10419
import { orderQueue } from '../infra/queueorder.mjs';
import { latticeLander, landTickDecision, activeLandRuns, dispatchLand } from '../infra/landhost.mjs';   // #10420
import { startRole, hostedBrain } from '../infra/roledispatch.mjs';
import { makeGhw } from '../infra/hostedruns.mjs';   // #10420: full-suite.yml / pilot-farm.yml are the mirror's full-run.yml / farm-run.yml when hosted
const ghw = makeGhw(gh);   // #10419: a role run starts on brain.yml (VM) or role-run.yml (mirror)
import { unpaged, gpuRunDue } from './route.mjs';   // #9770
import { capHeld, capPark, roleCapCfg, measuredRate, pushPace, fillShape, overdueRuns, burnHoldEnd, holdWakeAt, fillIdleMin, landIdleAction, texauditDue, routeComment, findings, dueAlerts, field, fillCount, fillWant, testerSwitch, capsExplain, reservePlan, capsLiftAt, burnPaused, commanderClockDue, COMMANDER_CLOCK_TEXT, usageCap, apiCap, busFull, pickAccount, acctFresh, accountWeekCap, applyLimits, primaryCaps, quietState, pendingMailDue, withAccountSwitches, noClaimReleased, workerTotalCap, loginOnlyFault, stuckInputs } from './route.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const start = (role, reason) => spawnSync(process.execPath, [join(HERE, 'launch.mjs'), '--role', role, '--reason', reason], { stdio: 'inherit' }).status;

/** comment: route AND start here (by hand). route: print role=/reason= for brain.yml's run job (its log goes to stderr). */
async function comment(printOnly) {
  const ev = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  if (!(ev.issue?.labels || []).some((l) => l.name === 'bus')) return console.error('not the bus');
  const carried = await carryAnswer(ev.comment.body, { gh, ghAll });   // #14853
  if (carried) console.error(`bus ${ev.comment.id}: Dan's answer, ${carried}`);
  const d = routeComment(ev.comment.body, CFG);
  console.error(`bus ${ev.comment.id}: ${d.do} ${d.role || d.why || ''}`);
  if (d.do === 'notify') { const asks = await mirrorQuestion(ev.comment.id, ev.comment.body); await notify(d.text, { title: 'MC-Lite needs you', url: asks ? '/#/questions' : '/' }); }   // #4176: a question is also kept for the phone's Questions tab
  if (d.do !== 'start') return;
  const reason = `${d.reason} (bus message ${ev.comment.id})`.replace(/[\r\n]+/g, ' ');
  if (printOnly) console.log(`role=${d.role}\nreason=${reason}`);
  else process.exit(start(d.role, reason) ?? 1);
}

/** 30 Sept: open a fresh bus when this one is long (route.mjs busFull). Only the health pass does it (one runner, locked),
 *  so two new buses never race. The old issue keeps its `bus` label (closed): a reply posted there still routes. */
async function rotateBus(bus) {
  const cur = await gh('GET', `/repos/{repo}/issues/${bus}`);
  if (!busFull(CFG, cur.comments)) return;
  const nu = await gh('POST', '/repos/{repo}/issues', { title: 'Message bus', labels: ['bus'],
    body: `The message bus (#86). Continues #${bus}, closed at ${cur.comments} comments so every read stays a few API calls (30 Sept: reading the whole bus emptied the GitHub quota). Mail = a comment with \`to:\` / \`from:\` lines - see RUN.md.` });
  await gh('POST', `/repos/{repo}/issues/${bus}/comments`, { body: `to: log\nfrom: brain\n\nbus continues in #${nu.number}` });
  await gh('PATCH', `/repos/{repo}/issues/${bus}`, { state: 'closed' });
  console.log(`health: bus #${bus} had ${cur.comments} comments - continues in #${nu.number}`);
}

/** #1529: the GPU texture audit, a detached nice-19 background job (tools/texauditjob.mjs). Decision in route.mjs texauditDue;
 *  never awaited, never in the foreground, one at a time (its own lock). */
async function texauditMaybe(h, now) {
  try {
    const srcHash = sourceHash(), lk = lockState(texauditDir());
    let capped = false;
    try {
      const u = JSON.parse((await gh('GET', '/repos/{repo}/actions/variables/MCLITE_USAGE', null, { ok404: true }))?.value || 'null');
      const acct = pickAccount(CFG, now, () => true, u), a = u && u.accounts ? u.accounts[acct] : u;
      capped = !!(a && a.window) && usageCap(CFG, { window: a.window, week: a.week, at: u.at, weekCap: accountWeekCap(CFG, acct) }, now) === 0;
    } catch {}
    const busy = (process.platform !== 'win32' && loadavg()[0] > 0.5 * cpus().length) || capped || existsSync(join(HERE, '..', '..', '.infra', 'STOP-SUITE'));
    const d = texauditDue({ last: h.lastTexaudit || null, srcHash, now, busy, running: lk.held && !lk.stale });
    console.log(`texaudit: ${d.run ? 'starting' : 'not now'} (${d.why})`);
    if (!d.run) return;
    const c = spawn(process.execPath, [join(HERE, '..', 'texauditjob.mjs')], { detached: true, stdio: 'ignore', env: { ...process.env, MCLITE_TEXAUDIT_BG: '1' } });
    c.unref();
    try { setPriority(c.pid, 19); } catch {}
    h.lastTexaudit = { at: now, srcHash };
  } catch (e) { console.log(`texaudit: skipped (${e.message})`); }
}
/** #4975: the VM's half of the self-healing ladder (the PC's is infra/vmwatch.mjs). One symptom: no merge and no worker/tester run for 45 min
 *  while work is claimable -> one rung per pass (tools/infra/ladder.mjs), a page only when every rung has been tried. Also the VM's look at the
 *  PC: usaged republishes MCLITE_USAGE every 5 min, so a stale one = the PC watcher is down; land/full-suite then go back to hosted runners.
 *  The VM's own beat is repo variable BRAIN_HEALTH_AT, which the PC watcher reads. */
/** #10122: the workers on the mirror (queued + running pack workers, newest pack run). Unreadable = 0 active, which only ever makes the old brain.yml-only judgement apply. */
async function packActivity() {
  const c = mirrorCreds(process.env), ps = c ? await mirrorPackSummary(c) : null;
  return ps ? { active: packWorkers(ps.running) + packWorkers(ps.queued), newestAt: ps.newestAt } : { active: 0, newestAt: 0, unreadable: true };
}
async function ladderPass(snap, now) {
  const set = async (name, value) => { const b = { name, value }; if ((await gh('PATCH', `/repos/{repo}/actions/variables/${name}`, b, { ok404: true })) === null) await gh('POST', '/repos/{repo}/actions/variables', b); };
  await set('BRAIN_HEALTH_AT', String(now)).catch(() => {});
  const say = (t) => post('log', t).catch(() => {});
  let U0 = null;   // #5105: the ladder reads usage too - every account capped is not a stall
  try {
    const u = JSON.parse((await gh('GET', '/repos/{repo}/actions/variables/MCLITE_USAGE', null, { ok404: true }))?.value || 'null'); U0 = u;
    const tr = (await gh('GET', '/repos/{repo}/actions/variables/TEST_RUNNER', null, { ok404: true }))?.value;
    if (u?.at && now - Date.parse(u.at) > BEAT_MIN * 60e3 && tr === 'pc') { await set('TEST_RUNNER', 'hosted'); await say(`ladder: PC watcher silent for ${Math.round((now - Date.parse(u.at)) / 60e3)} min - TEST_RUNNER=hosted`); }
  } catch {}
  let claimable = 0; try { const r = spawnSync(process.execPath, [join(HERE, '..', 'go.mjs'), 'claimable'], { encoding: 'utf8', timeout: 120e3 }), v = r.stdout.trim().split('\n').pop(); claimable = /^\d+$/.test(v) ? Number(v) : 0; } catch {}
  const packs = await packActivity();   // #10122: workers run as worker-pack runs on the mirror; the ladder judged 'no worker run' from brain.yml alone
  let lastRunAt = snap.running.some((t) => /^brain (worker|tester)/.test(t)) || packs.active > 0 ? now : 0;
  if (!lastRunAt) lastRunAt = Math.max(packs.newestAt, ...(((await gh('GET', '/repos/{repo}/actions/workflows/brain.yml/runs?per_page=50').catch(() => null))?.workflow_runs) || []).filter((r) => /^brain (worker|tester)/.test(r.display_title || r.name)).map((r) => Date.parse(r.created_at)));
  const h = history();
  const r = await climb({ st: h.ladder, isStalled: stalled({ now, lastMergeAt: snap.lastMasterAt, lastRunAt, claimable, capped: allCapped(CFG, U0, now, usageCap, accountWeekCap), quiet: quietState(CFG, now), off: !(fillWant(CFG, now, process.env.FILL_WORKERS) > 0 || testerSwitch(process.env.FILL_TESTERS) > 0) }), say, page: (t) => notify(t),
    now, save: async (st) => { const hs = history(); hs.ladder = st; saveHistory(hs); },   // #5105: state saved before each rung
    rungs: ladderRungs({ gh, now, start: (inp) => startRole(inp, { ghImpl: gh }), sweep: () => rebaseSweep({ gh, ghAll, post }), local: { clearNoclaim: clearNoclaim(P()), freeDisk: diskRungVM(), restartRunners: restartRunners() } }) });
  h.ladder = r.st; saveHistory(h);
  if (r.acted) console.log(`health: ladder acted - ${r.acted}`);
}
/** #10681: a closed ENV GAP issue releases the issue it held (env-gap + the gap-added needs-data/needs-java), else needs-java hides it from the fill forever. */
async function clearGapHolds() {
  const { planClear } = await import('../infra/envgap.mjs');
  const all = (await ghAll('/repos/{repo}/issues?state=all&labels=env-gap&per_page=100')).filter((i) => !i.pull_request);
  for (const c of planClear({ all })) {
    for (const l of c.remove) await gh('DELETE', `/repos/{repo}/issues/${c.issue}/labels/${encodeURIComponent(l)}`, null, { ok404: true });
    await gh('POST', `/repos/{repo}/issues/${c.issue}/comments`, { body: `env-gap cleared: ENV GAP ${c.gaps.map((n) => '#' + n).join(', ')} closed; removed ${c.remove.join(', ')} (#10681).` });
    console.log(`health: #${c.issue} released from its closed env gap (${c.remove.join(',')})`);
  }
}
async function health() {
  const now = Date.now();
  const bus = await busIssue();
  await rotateBus(bus);
  if (!process.argv.includes('--dry')) await clearGapHolds().catch((e) => console.log(`gap-clear failed: ${e.message}`));   // #10681
  // #14780: the lander publishes the phone app only when its whole run ends (up to 45 min after the merge, never if it is killed): an older app online than on master is published here
  if (!process.argv.includes('--dry')) await (async () => { const { phoneLive } = await import('../infra/phonelive.mjs'); if (await phoneLive() !== false) return; const r = spawnSync('node', ['tools/phone-web/deploy.mjs'], { cwd: join(HERE, '..', '..'), encoding: 'utf8', timeout: 5 * 60e3 }); console.log(`health: phone app was behind master - publish ${r.status === 0 ? 'ok' : 'FAILED'}`); })().catch((e) => console.log(`phone publish check failed: ${e.message}`));
  // #14780: a request becomes Done only here or in `go.mjs request done`, and a false Done is taken back
  if (!process.argv.includes('--dry')) await (async () => { const { settle } = await import('../infra/requests.mjs'), { phoneLive } = await import('../infra/phonelive.mjs'); const r = await settle({ gh, live: phoneLive, tell: (t) => gh('POST', `/repos/{repo}/issues/${bus}/comments`, { body: `to: dan\nfrom: brain\ntype: info\n\n${t}` }) }); if (r.length) console.log(`health: requests settled - ${r.join(', ')}`); })().catch((e) => console.log(`requests settle failed: ${e.message}`));
  const all = await busComments(2);
  const answered = new Set(all.map((c) => field(c.body, 're')).filter(Boolean));
  const mail = all.map((c) => ({ id: c.id, created_at: c.created_at, to: field(c.body, 'to').toLowerCase(),
    from: field(c.body, 'from').toLowerCase(), re: field(c.body, 're'), type: field(c.body, 'type').toLowerCase(), answered: answered.has(String(c.id)) }));
  const red = (await gh('GET', '/repos/{repo}/issues?state=open&labels=severe&per_page=50')).find((i) => /^master is red/i.test(i.title));
  // full-suite.yml reports its reds as a comment on the "master is red" issue ("**N red**"); the run itself stays green
  const lastRed = red ? (await ghAll(`/repos/{repo}/issues/${red.number}/comments?since=${new Date(now - 3 * 86400e3).toISOString()}`)).at(-1) : null;
  const nRed = Number(((lastRed?.body || '').match(/\*\*(\d+) red\*\*/) || [])[1] || 0);
  const allRunners = (await gh('GET', '/repos/{repo}/actions/runners', null, { ok404: true }).catch(() => null))?.runners || [];
  const runners = hostedBrain() ? allRunners.filter((r) => !/^brain-\d+$/.test(r.name)) : allRunners;   // #10419: the brain VM and its runners are retired (Dan, 27 Oct): their being offline is no fault
  let farmAge = null;   // 22 Oct: minutes since the newest pilot-farm run (set in the block below)
  { // #3568: a runner with an open env-fault issue keeps NO gpu/express label until smoke.yml passes on it (full.mjs removes them
    // at once; this catches a re-add by hand or a failed removal), and smoke is re-dispatched at most every 30 min
    const { quarantine, restore, isLastGpu, faultTitle, FAULT_LABEL, SMOKE_PASSED } = await import('../infra/runnerguard.mjs');
    // github.token cannot edit runner labels, so full.mjs/smoke.mjs only mark issues; every label write is here, with the PAT.
    // Fresh list, one pass: restore the smoke-passed ones first, quarantine only what is STILL open (a stale list once
    // removed gpu right after a restore closed the issue, 6 Oct).
    const faults = (await gh('GET', `/repos/{repo}/issues?state=open&labels=${FAULT_LABEL}&per_page=50`).catch(() => [])) || [];
    const dry = process.argv.includes('--dry');
    for (const r of runners) {
      const f = faults.find((i) => i.title === faultTitle(r.name));
      if (!f || dry) continue;
      if (f.labels.some((l) => l.name === SMOKE_PASSED)) { await restore(gh, r.name, ['gpu']).then(() => console.log(`health: runner ${r.name} passed smoke: gpu restored`)).catch((e) => console.log(`restore ${r.name} failed: ${e.message}`)); continue; }
      if (await isLastGpu(gh, r.name).catch(() => true)) continue;
      const gone = await quarantine(gh, r.name).catch(() => []);
      if (gone.length) console.log(`health: runner ${r.name} has an open env-fault issue: removed ${gone.join(',')}`);
    }
    const h0 = history();
    // #6627: 12 Oct, no full-suite result for 21 h and nothing said so. One mail to fixer + commander per 6 h while it lasts.
    if (!dry && now - (h0.fullStaleAt || 0) > 6 * 3600e3) {
      const { fullStale, fullDispatchDue: due0 } = await import('../infra/runnerguard.mjs');
      // #6750: a workflow Dan disabled on purpose (13 Oct: PC full suite paused until it moves to hosted runners) is not stale
      const wfState = (await ghw('GET', '/repos/{repo}/actions/workflows/full-suite.yml').catch(() => null))?.state;
      const fr = wfState && wfState !== 'active' ? null : (await ghw('GET', '/repos/{repo}/actions/workflows/full-suite.yml/runs?per_page=50').catch(() => null))?.workflow_runs;
      const msha0 = (await gh('GET', '/repos/{repo}/commits/master').catch(() => null))?.sha || null;
      const same12214 = { masterSha: msha0, sameSha: !!msha0 && msha0 === h0.lastFullSha };   // #12214
      // #12760: master moved since the last full run (24-25 Nov: 17 h false alarm the tick the dispatch below was about to fire): a dispatch due this tick is the cure, not an alarm
      const dueNow = !!fr && due0(fr, now, { mode: process.env.FULL_MODE || 'on', state: wfState || 'active', lastDispatch: h0.lastFullDispatch || 0, sameSha: same12214.sameSha });
      const stale = fr && !dueNow ? fullStale(fr, runners.map((r) => ({ name: r.name, status: r.status, labels: r.labels.map((l) => l.name) })), now, 6, hostedBrain(), same12214) : null;
      if (stale) { h0.fullStaleAt = now; saveHistory(h0); for (const to of ['fixer', 'commander']) await post(to, `brain: ${stale} (#6627)`).catch(() => {}); }
    }
    // #2893: every brain runner offline > 15 min = the VM lost DNS / is down (5 Oct: 4.5 h unnoticed). This tick runs on hosted/lander runners, which stay online.
    if (!dry) {
      const { brainOffline } = await import('../infra/runnerguard.mjs');
      const h2 = history(), r2 = brainOffline(runners.map((r) => ({ name: r.name, status: r.status, labels: r.labels.map((l) => l.name) })), now, h2.brainOfflineSince || {});
      h2.brainOfflineSince = r2.since;
      if (r2.alert && now - (h2.brainOfflineAt || 0) > 3600e3) { h2.brainOfflineAt = now; for (const to of ['fixer', 'commander']) await post(to, `brain: ${r2.alert}`).catch(() => {}); }
      saveHistory(h2);
    }
    // #9180: the full suite's cron is dropped by GitHub under load; this clock (the brain tick) dispatches it when the last run is over 130 min old.
    if (!dry) {
      const { fullDispatchDue } = await import('../infra/runnerguard.mjs');
      const h1 = history(), wf = await ghw('GET', '/repos/{repo}/actions/workflows/full-suite.yml').catch(() => null);
      const fr2 = wf ? (await ghw('GET', '/repos/{repo}/actions/workflows/full-suite.yml/runs?per_page=10').catch(() => null))?.workflow_runs : null;
      const msha = (await gh('GET', '/repos/{repo}/commits/master').catch(() => null))?.sha || null;   // #11387: unknown sha = the old behaviour
      if (fr2 && fullDispatchDue(fr2, now, { mode: process.env.FULL_MODE || 'on', state: wf.state, lastDispatch: h1.lastFullDispatch || 0, sameSha: !!msha && msha === h1.lastFullSha })) {
        await ghw('POST', '/repos/{repo}/actions/workflows/full-suite.yml/dispatches', { ref: 'master' }).then(() => { h1.lastFullDispatch = now; h1.lastFullSha = msha; saveHistory(h1); console.log('health: full suite overdue (cron tick dropped): dispatched full-suite.yml (#9180)'); }).catch((e) => console.log(`full-suite dispatch failed: ${e.message}`));
      }
    }
    // 22 Oct (#9191): metrics.yml needed hosted minutes (dead since 8 Oct); the tick refreshes the throughput/cost figures every 30 min on the VM (metricsrun.mjs)
    { const { metricsDue, runMetrics } = await import('../infra/metricsrun.mjs'); const hm = history(); if (!dry && metricsDue(hm.lastMetrics, now)) { hm.lastMetrics = now; saveHistory(hm); try { console.log(`health: metrics refreshed (${runMetrics()})`); } catch (e) { console.log(`metrics failed: ${String(e.message).slice(0, 160)}`); } } }
    // 22 Oct: the pilot farm (lockstep credit) has the same dropped-cron problem: dispatch pilot-farm.yml when its newest run is over 200 min old and none is running
    { const { farmAgeMin, farmDispatchDue } = await import('../infra/farmclock.mjs');
      const h3 = history(), fw = (await ghw('GET', '/repos/{repo}/actions/workflows/pilot-farm.yml/runs?per_page=10').catch(() => null))?.workflow_runs;
      farmAge = fw ? farmAgeMin(fw, now) : null;
      if (!dry && fw && farmDispatchDue(fw, now, h3.lastFarmDispatch || 0)) await ghw('POST', '/repos/{repo}/actions/workflows/pilot-farm.yml/dispatches', { ref: 'master' }).then(() => { h3.lastFarmDispatch = now; saveHistory(h3); console.log('health: pilot farm overdue: dispatched pilot-farm.yml'); }).catch((e) => console.log(`pilot-farm dispatch failed: ${e.message}`)); }
    // #9709: result branches a killed run left on the public mirror are deleted after 12 h, 60 per pass (mirrorjanitor.mjs), at most once an hour
    { const hj = history(); if (!dry && process.env.MIRROR_TOKEN && process.env.MIRROR_REPO && now - (hj.lastJanitor || 0) > 3600e3) { hj.lastJanitor = now; saveHistory(hj);
      try { const { runJanitor } = await import('../infra/mirrorjanitor.mjs'); const j = await runJanitor({ repo: process.env.MIRROR_REPO, token: process.env.MIRROR_TOKEN, now }); console.log(`health: mirror janitor - ${j.deleted} stale result branch(es) deleted of ${j.seen}${j.failed ? `, ${j.failed} failed` : ''}`); } catch (e) { console.log('health: mirror janitor failed - ' + String(e.message).slice(0, 120)); } } }
    // 22 Oct: the farm workflow's GITHUB_TOKEN cannot open PRs (first run: /pulls 403), so the tick (PAT) opens a PR for every farm/* branch that has none (farmship.mjs)
    { const { shipFarm } = await import('../infra/farmship.mjs'); if (!dry) { const sh = await shipFarm({ gh }).catch((e) => ({ err: e.message })); if (sh.opened && sh.opened.length) console.log(`health: opened PR(s) for pilot-farm branch(es): ${sh.opened.join(', ')}`); else if (sh.err) console.log(`farm ship failed: ${sh.err}`); } }
    if (faults.some((i) => !i.labels.some((l) => l.name === SMOKE_PASSED)) && !process.argv.includes('--dry') && now - (h0.lastSmoke || 0) > 30 * 60e3) {
      // #9839: after 3 consecutive failed smoke runs, stop re-dispatching (it only burns the runner) and mail the fixer once
      const sr = (await gh('GET', '/repos/{repo}/actions/workflows/smoke.yml/runs?per_page=5&status=completed').catch(() => null))?.workflow_runs || [];
      let streak = 0; for (const r of sr) { if (r.conclusion === 'success') break; if (r.conclusion === 'failure') streak++; }
      if (streak >= 3) { if (!h0.smokeGaveUp) { h0.smokeGaveUp = now; saveHistory(h0); await post('fixer', `brain: smoke.yml failed ${streak} times in a row; no longer re-dispatching it (#9839). Fix the failing core checks on the runner, then dispatch it by hand.`).catch(() => {}); } }
      else { if (h0.smokeGaveUp) { delete h0.smokeGaveUp; saveHistory(h0); }
      await gh('POST', '/repos/{repo}/actions/workflows/smoke.yml/dispatches', { ref: 'master' }).then(() => { h0.lastSmoke = now; saveHistory(h0); }).catch((e) => console.log(`smoke dispatch failed: ${e.message}`));
      }
    }
  }
  const loopPosts = mail.filter((m) => m.from === 'loop');
  const snap = { farmAgeMin: farmAge, now, masterRed: nRed > 0, redSince: lastRed?.created_at,
    runners: runners.map((r) => ({ name: r.name, status: r.status, labels: (r.labels || []).map((l) => l.name || l) })), mail,
    loopEnabled: process.env.BRAIN_LOOP_WATCH === '1', lastLoopAt: loopPosts.at(-1)?.created_at, fillIdleMin: 0 };
  { // #1575: the fill wants workers but nothing runs or waits (no worker, tester, waker) = a hold left no wake
    const act = [];
    let listFailed = false;   // #5550: a failed listing (API quota out) is UNKNOWN, not 'nothing runs' - 11 Oct 22:16Z false fill-idle while a waker slept
    for (const st of ['queued', 'in_progress']) { const r = await gh('GET', `/repos/{repo}/actions/workflows/brain.yml/runs?status=${st}&per_page=100`).catch(() => null); if (!r) listFailed = true; act.push(...(r?.workflow_runs || [])); }
    if (!process.argv.includes('--dry')) for (const o of overdueRuns(act, now)) {   // 6 Oct: a hung run blocks its concurrency group
      await gh('POST', `/repos/{repo}/actions/runs/${o.id}/cancel`).then(() => console.log(`health: cancelled overdue run ${o.id} "${o.title}" (${o.age} min, limit ${o.limit})`), (e) => console.log(`health: cancel of run ${o.id} failed (${e.message})`));
      await post('log', `brain: cancelled overdue run ${o.id} "${o.title}" - in progress ${o.age} min, limit ${o.limit}`).catch(() => {});
    }
    snap.fillWant = fillWant(CFG, now, process.env.FILL_WORKERS);
    { const qs = quietState(CFG, now); snap.quietActive = qs.active; snap.quietEndedAt = qs.ended || 0; }   // #12127
    snap.running = act.filter((r) => r.status === 'in_progress').map((r) => r.display_title || r.name);
    const pkAct = await packActivity(); snap.packsActive = pkAct.active; snap.lastPackAt = pkAct.newestAt;   // #14408: newestAt = the newest mirror pack run; a pack that started and ended between two health passes is still a run (814 min false fill-idle, 19 Dec)   // #13676: workers on the mirror are not brain.yml runs; dormancy() must see them
    snap.lastMasterAt = Date.parse((await gh('GET', '/repos/{repo}/commits/master').catch(() => null))?.commit?.committer?.date || '') || 0;
    // 7 Oct 01:34Z: `loop 0` (00:28Z) then `loop 10` (01:34Z) paged fill-idle + dormant at once - the idle time of a PAUSE is not the fill's fault.
    // The switch's own updated_at is the earliest an idle can start.
    const sw = Date.parse((await gh('GET', '/repos/{repo}/actions/variables/FILL_WORKERS', null, { ok404: true }).catch(() => null))?.updated_at || '') || 0;
    snap.lastMasterAt = Math.max(snap.lastMasterAt, sw);
    try {   // usage explains it when EVERY account is capped (same sources fill() uses) or the API quota is out
      const u = applyLimits(JSON.parse((await gh('GET', '/repos/{repo}/actions/variables/MCLITE_USAGE', null, { ok404: true }))?.value || 'null'), history().limits, now);
      snap.usageExplained = apiCap(CFG, await rateLimit()) === 0 || capsExplain(CFG, u, now);   // #2050
      if (snap.usageExplained && !process.argv.includes('--dry')) { const hu = history(); hu.usageExplainedAt = now; saveHistory(hu); }   // #12330: a cap that just lifted starts the idle clock at the lift, not at the last start before the cap (21 Nov 02:14Z false fill-idle)
    } catch {}
    snap.queueEmptyAt = history().queueEmptyAt || 0;   // #14730: dormancy() starts its clock here too
    if (!listFailed) snap.fillIdleMin = fillIdleMin({ starts: [...(history().starts || []), ...(history().ends || []), ...(history().packs || []), { at: sw }, { at: pkAct.newestAt || 0 }, { at: history().usageExplainedAt || 0 }, { at: history().queueEmptyAt || 0 }, ...(snap.quietEndedAt ? [{ at: snap.quietEndedAt }] : []), ...noClaimMarks()] }, act.filter((r) => /^brain (worker|tester|waker)/.test(r.display_title || r.name)).length + (await packActivity()).active + (history().wakes || []).filter((w) => w <= now && now - w < 5 * 60e3).length, fillWant(CFG, now, process.env.FILL_WORKERS), now);
    // 1 Nov 09:10Z false fill-idle: the queue was EMPTY (0 claimable), so no worker could start and nothing was wrong. A READ of 0 explains the idle; an unreadable queue does not.
    try { const r = spawnSync(process.execPath, [join(HERE, '..', 'go.mjs'), 'claimable'], { encoding: 'utf8', timeout: 120e3 }); snap.queueEmpty = r.status === 0 && r.stdout.trim().split('\n').pop() === '0'; } catch {}   // #11220: dormancy() honours a READ of 0
    if (snap.fillIdleMin > 0) { try { const r = spawnSync(process.execPath, [join(HERE, '..', 'go.mjs'), 'claimable'], { encoding: 'utf8', timeout: 120e3 }), v = r.stdout.trim().split('\n').pop(); if (r.status === 0 && v === '0') snap.fillIdleMin = 0; } catch {} }
  }
  if (!process.argv.includes('--dry')) try {   // #10200: a verifier-change PR the commander approved (`**Commander` note) still lacks `land`: 25 Oct #10158 sat 9 h, the lander had nothing, the fill went dormant
    const { APPROVAL } = await import('../infra/verifierguard.mjs');
    for (const p of ((await gh('GET', '/repos/{repo}/pulls?state=open&per_page=100').catch(() => null)) || []).filter((x) => x.labels.some((l) => l.name === 'verifier-change') && !x.labels.some((l) => l.name === 'land'))) {
      if (!((await gh('GET', `/repos/{repo}/issues/${p.number}/comments?per_page=100`).catch(() => null)) || []).some((c) => APPROVAL.test(c.body || ''))) {
        const h = history(); h.heldMailed = h.heldMailed || {};   // #10205: PR #10202 sat HELD 1 h 48 min with nobody told, the fill went dormant: wake the commander once per held PR
        if (!h.heldMailed[p.number]) { h.heldMailed[p.number] = Date.now(); saveHistory(h); await post('commander', `PR #${p.number} (${p.head.ref}) is HELD by the lander for a verifier-change (#7766) and waits for your \`**Commander\` note: read its Lander comment, approve or reject, then re-label \`land\`. It is the queue's only landable work while it waits.`).catch(() => {}); }
        continue;
      }
      await gh('POST', `/repos/{repo}/issues/${p.number}/labels`, { labels: ['land'] }); await gh('DELETE', `/repos/{repo}/issues/${p.number}/labels/verifier-change`).catch(() => {});
      console.log(`health: re-labelled approved PR #${p.number} land (#10200)`);
    }
  } catch (e) { console.log(`approved-held sweep: ${e.message}`); }
  { // #2700: PRs wait for the lander but no land.yml run is queued or in progress = nothing will land them: start it ourselves
    const lp = ((await gh('GET', '/repos/{repo}/issues?state=open&labels=land&per_page=100').catch(() => null)) || []).filter((i) => i.pull_request);
    let la = 0;
    const lat = latticeLander((await gh('GET', '/repos/{repo}/actions/variables/TEST_RUNNER', null, { ok404: true }).catch(() => null))?.value);   // #10420: the lander runs on the mirror; brain.mjs land (every tick) starts it
    if (lat) la = lp.length ? 1 : 0;   // never 'idle' here: the tick's own land command owns the dispatch
    else for (const st of ['queued', 'in_progress']) la += ((await gh('GET', `/repos/{repo}/actions/workflows/land.yml/runs?status=${st}&per_page=20`).catch(() => null))?.workflow_runs || []).length;
    snap.landWaiting = lp.length;
    snap.landAction = landIdleAction(lp.length, la, history().lastLandDispatch, now);
    if (snap.landAction === 'dispatch' && !process.argv.includes('--dry')) await gh('POST', '/repos/{repo}/actions/workflows/land.yml/dispatches', { ref: 'master' }).catch((e) => console.log(`lander-idle: dispatch failed (${e.message})`));
  }
  if (!process.argv.includes('--dry')) {   // #4589: bounced merge-conflict PRs re-queue themselves; a failure mails once an hour, never loops
    const r = await rebaseSweep({ gh, ghAll, post }).catch((e) => ({ acts: [], errors: ['sweep: ' + e.message.slice(0, 160)] }));
    if (r.acts.length) console.log('health: auto-rebase - ' + r.acts.join(', '));
    const h0 = history();
    if (r.errors.length && now - (h0.rebaseErrAt || 0) > 3600e3) {
      h0.rebaseErrAt = now; saveHistory(h0);
      for (const to of ['fixer', 'commander']) await post(to, `brain: the auto-rebase sweep (#4589) failed: ${r.errors.join('; ')}`).catch(() => {});
    }
  }
  if (!process.argv.includes('--dry')) await ladderPass(snap, now).catch((e) => console.log(`ladder: ${e.message}`));
  try { const t = JSON.parse(readFileSync(P('tick.json'), 'utf8')); snap.tickAgeMin = Math.round((Date.now() - Date.parse(t.at)) / 60e3); } catch { snap.tickAgeMin = null; }   // #8958: the VM clock's own stamp
  { // #4965: free space gates everything (0 bytes = every run dies at 'Set up job'); clean regenerable files first, ask again, then alert
    const { clean, freeGB } = await import('../infra/diskclean.mjs');
    try { if (freeGB() < 15 && !process.argv.includes('--dry')) console.log(`health: disk low - auto-clean removed ${clean()} stale item(s)`); snap.diskFreeGB = freeGB(); } catch (e) { console.log(`disk check failed: ${e.message}`); }
    try { if (!process.argv.includes('--dry')) { const g = (await import('../infra/diskclean.mjs')).gcClones(); if (g.length) console.log(`health: compacted ${g.length} runner clone(s)`); } } catch (e) { console.log(`clone gc failed: ${e.message}`); }
  }
  { // #6663: a `blocked` issue that others depend on deadlocks the queue (#5094 held 341 on 13 Oct): unblock it, bounded, and alert
    const { heldByBlocked, unblockDue } = await import('./route.mjs');
    const open = ((await ghAll('/repos/{repo}/issues?state=open&per_page=100').catch(() => null)) || []).filter((i) => !i.pull_request);
    const held = open.length ? heldByBlocked(open) : [], h1 = history(); h1.unblocked = h1.unblocked || {};
    snap.blockedHolds = held.filter((x) => x.holds >= 5);
    if (!process.argv.includes('--dry')) for (const x of unblockDue(held, h1.unblocked, now)) {
      await gh('DELETE', `/repos/{repo}/issues/${x.n}/labels/blocked`).catch(() => {});
      await gh('POST', `/repos/{repo}/issues/${x.n}/comments`, { body: `**Unblocked by the brain** (#6663): ${x.holds} open issues wait on this one through \`Depends on:\` chains, so \`blocked\` here stops all of them. Read the last hand-offs, fix the CAUSE (a tool, a timeout, a split into smaller units). The burn rule re-blocks it after 2 more empty runs; the brain unblocks it again at most every 6 h.` }).catch(() => {});
      h1.unblocked[x.n] = now; console.log(`health: unblocked #${x.n} (holds ${x.holds})`);
    }
    saveHistory(h1);
  }
  try { const { readRoleRuns, roleFailures } = await import('./rolefail.mjs'); snap.roleFails = roleFailures(readRoleRuns(P('logs'), Date.now(), 12)); } catch { snap.roleFails = []; }   // #9739
  const h = history(); snap.redSinceMs = snap.masterRed ? (h.redFirstAt || Date.parse(snap.redSince) || now) : null;   // #10096
  snap.commanderCapHeld = capHeld(pendingMail(), 'commander', now);   // CAPQUIET: parked at the usage cap = not 'the wake did not work'
  const found = findings(snap, CFG);
  if (!process.argv.includes('--dry')) {   // #9168: an idle fill (dormant / fill-idle) unblocks dependency heads at holds>=1, not 20: the fixer cannot unblock needs-commander and the commander is not woken by queue-thin
    const { heldByBlocked, unblockDue, unblockMin } = await import('./route.mjs'), min = unblockMin(found);
    if (min < 20) {
      const open2 = ((await ghAll('/repos/{repo}/issues?state=open&per_page=100').catch(() => null)) || []).filter((i) => !i.pull_request), h2 = history(); h2.unblocked = h2.unblocked || {};
      for (const x of unblockDue(open2.length ? heldByBlocked(open2) : [], h2.unblocked, now, min)) {
        const { unblockVerdict } = await import('../infra/briefguard.mjs'), iss = open2.find((i) => i.number === x.n) || { number: x.n, body: '' };   // #10712
        h2.briefMailed = h2.briefMailed || {};
        const bv = unblockVerdict(iss, (await ghAll(`/repos/{repo}/issues/${x.n}/comments?per_page=100`).catch(() => null)) || [], h2.briefMailed);
        if (!bv.ok) { if (bv.mail) { await post('commander', `needs-brief: #${x.n} is blocked and the brain will not unblock it again (${bv.why === 'stub' ? 'stub body' : 'unblocked 3+ times with no code'}). Write a real brief or close it.`).catch(() => {}); h2.briefMailed[x.n] = now; } continue; }
        await gh('DELETE', `/repos/{repo}/issues/${x.n}/labels/blocked`).catch(() => {});
        await gh('POST', `/repos/{repo}/issues/${x.n}/comments`, { body: `**Unblocked by the brain** (#9168): the fill is idle and ${x.holds} open issue(s) wait on this one through \`Depends on:\`. Do the smallest evidenced slice, hand it off with --finished, split the rest with \`go.mjs newissue --parent\`; never hand off empty.` }).catch(() => {});
        h2.unblocked[x.n] = now; console.log(`health: idle fill - unblocked #${x.n} (holds ${x.holds})`);
        for (const f of readdirSync(P()).filter((n) => n.startsWith('noclaim-'))) rmSync(P(f), { force: true });   // the queue was empty only because of the label: the 20 min no-claim holds it caused must not outlive it
      }
      saveHistory(h2);
    }
  }
  if (snap.landAction === 'dispatch' && !process.argv.includes('--dry')) { h.lastLandDispatch = now; console.log(`health: lander idle with ${snap.landWaiting} PR(s) waiting - dispatched land.yml (#2700)`); }
  const { mail: toMail, dan } = dueAlerts(found, h.alerts, h.told, CFG, now);
  console.log(`health: ${found.length ? found.map((f) => f.key).join(', ') : 'all clear'}; mailing ${toMail.length}, telling Dan ${dan.length}`);
  if (process.argv.includes('--dry')) { for (const f of found) console.log(`  ${f.key}: ${f.text}`); return; }
  for (const f of toMail) { await post('commander', `health: ${f.key}\n\n${f.text}`); if (f.key === 'fill-idle') await post('fixer', `health: ${f.key}\n\n${f.text}`); if (f.key === 'dormant') await post('fixer', `health: ${f.key}\n\n${f.text}`); h.alerts.push({ key: f.key, at: now }); }
  if (!capHeld(pendingMail(), 'commander', now) && commanderClockDue({ now, starts: h.starts, lastClock: h.commanderClock, hours: (CFG.health || {}).commanderClockH ?? 3 })) { await post('commander', COMMANDER_CLOCK_TEXT).catch((e) => console.log(`commander clock: ${e.message}`)); h.commanderClock = now; console.log('health: 3 h commander clock - mailed the commander'); }   // 21 Oct: an automatic commander
  for (const f of found) if (f.key === 'dormant' && !(h.told || []).some((t) => t.key === 'dormant' && now - t.at < 3600e3)) { await notify(`DORMANT (#4256): ${f.text}`); h.told.push({ key: 'dormant', at: now }); }   // once, no hour of waiting
  for (const f of found) if (f.key === 'disk-low' && !(h.told || []).some((t) => t.key === 'disk-low' && now - t.at < 3600e3)) { await notify(`DISK LOW (#4965): ${f.text}`); h.told.push({ key: 'disk-low', at: now }); }
  for (const f of unpaged(dan, h.told, now)) { await notify(`Still wrong after an hour: ${f.text}`); h.told.push({ key: f.key, at: now }); }   // #9770: dormant / disk-low were just pushed above in this pass: one page, not two
  // 6 Oct: bus traffic is the only clock, so a quiet bus never ran this pass (the 60-min dormant alert never fired). While the
  // fill wants workers a waker keeps coming back: its post is the bus comment that runs health + fill again.
  // #125: dead branches go by themselves, once a day (tools/infra/prune.mjs; prunecheck proves the rules)
  if (now - (h.lastPrune || 0) > 24 * 3600e3) { try { await prune({ now }); h.lastPrune = now; } catch (e) { console.log(`prune failed: ${e.message}`); } }
  await texauditMaybe(h, now);
  h.lastHealth = now; h.masterRed = snap.masterRed; h.redFirstAt = snap.redSinceMs || undefined;   // #4549: the fill shape reads it
  saveHistory(h);
  if (snap.fillWant > 0) await wakeIn(15);   // after the save: wakeIn writes history too
  await fill();
}

/** #96: GitHub's `schedule` never fired for brain.yml (0 runs 18:26Z-19:20Z 28 Sept), so health + FILL also run off
 *  bus traffic: every routed comment calls this. A worker ending posts a `to: log` line, which is exactly when FILL is
 *  needed. At most one run per 14 min across all 6 runners (history.json lastHealth + an atomic mkdir lock in ~/.brain). */
/** FILL: keep the worker count up. 29 Sept: it ran only inside the 14-minute health pass, so a worker that ended within
 *  14 min of the last pass started nobody, and with no other bus traffic the loop went dormant (Dan: "when a session
 *  ends it starts a new one or doesn't"). Now EVERY routed comment fills (a worker's end posts one), one runner at a
 *  time (a 2-min mkdir lock), so a session ending always starts the next while FILL_WORKERS allows. */
async function fill() {
  const now = Date.now();
  const runs = [];
  for (const st of ['queued', 'in_progress']) runs.push(...((await gh('GET', `/repos/{repo}/actions/workflows/brain.yml/runs?status=${st}&per_page=100`))?.workflow_runs || []));
  const wruns = runs.filter((r) => /^brain (worker|tester)( @\w+)?$/.test(r.display_title || r.name));   // testers count toward the total
  const runningBy = {};                                   // #1496: runs of a reserved account pool are tagged `@account`
  for (const r of wruns) { const m = /@(\w+)$/.exec(r.display_title || r.name || ''); if (m && m[1] !== LANE) runningBy[m[1]] = (runningBy[m[1]] || 0) + 1; }
  const running = wruns.length - Object.values(runningBy).reduce((s, v) => s + v, 0);   // the primary pool only
  const testing = runs.filter((r) => /^brain tester$/.test(r.display_title || r.name)).length;
  // 29 Sept 04:00Z: MCLITE_USAGE is per account ({at, accounts: {second: {window, week}}}) but the caps read usage.window,
  // so usage always looked unknown and usageCap allowed ONE worker - the brain never ran more than one at a time.
  let usage = null, U = null; try {
    const u = applyLimits(JSON.parse((await gh('GET', '/repos/{repo}/actions/variables/MCLITE_USAGE', null, { ok404: true }))?.value || 'null'), history().limits, now);   // #1937: a limit claude reported beats a stale reading
    U = u;
    const a = u && u.accounts ? u.accounts[pickAccount(CFG, now, () => true, u)] : u;
    usage = a && a.window && acctFresh(a, now) ? { window: a.window, week: a.week, at: u.at, acct: pickAccount(CFG, now, () => true, u), weekCap: accountWeekCap(CFG, pickAccount(CFG, now, () => true, u)) } : null;
  } catch {}
  // #7631: record this pass's sample and hand the MEASURED burn per session to usageCap (window pace + week pace); null = not enough data, the fixed fallback applies
  if (usage) { try { const h = history(); h.pace = pushPace(h.pace, { at: now, running, win: usage.window, week: usage.week }, now); saveHistory(h);
    usage.perSession = measuredRate(h.pace, now, 'win', 3, 1) ?? undefined; usage.weekPerSession = measuredRate(h.pace, now, 'week', 8, 1) ?? undefined; } catch { /* no samples: fallback */ } }
  const api = await rateLimit();
  if (apiCap(CFG, api) === 0) console.log(`fill: GitHub API quota low (${api.remaining} of ${api.limit} left until ${new Date(api.reset).toISOString()}) - starting nobody`);
  const TS = testerSwitch(process.env.FILL_TESTERS);   // #4991: FILL_TESTERS = the tester count on its own; unset/auto = the brain's automatic split of FILL_WORKERS
  let n = fillCount(CFG, now, running, TS === null ? process.env.FILL_WORKERS : String(fillWant(CFG, now, process.env.FILL_WORKERS) + TS), usage, api);
  // #4549: the brain picks the worker/tester split from measured inputs; an input it cannot read keeps the previous shape (and mails the fixer)
  const bad = [], iso = (t) => new Date(t).toISOString(); let claimable = 0, drain = 0, landBacklog = 0;
  const errs = {}, unread = (k, e) => { bad.push(k); errs[k] = String((e && e.message) || e).slice(-160); };   // #14953: the mail says WHY
  try { const r = spawnSync(process.execPath, [join(HERE, '..', 'go.mjs'), 'claimable'], { encoding: 'utf8', timeout: 120e3 }), v = r.stdout.trim().split('\n').pop(); if (r.status !== 0 || !/^\d+$/.test(v)) throw new Error(`go.mjs claimable exit ${r.status}: ${(r.stderr || r.stdout || '').trim()}`); claimable = Number(v); } catch (e) { unread('queue', e); }
  if (!bad.includes('queue') && claimable === 0) { const hq = history(); hq.queueEmptyAt = now; saveHistory(hq); }   // #14730: the idle clocks start no earlier than the last empty queue (23 Dec 11:42Z false fill-idle + dormant after 7 h of nothing claimable)
  try { drain = (await gh('GET', `/repos/{repo}/issues?state=closed&since=${iso(now - 3 * 3600e3)}&per_page=100`)).filter((i) => !i.pull_request && Date.parse(i.closed_at) > now - 3 * 3600e3).length / 3; } catch (e) { unread('drain', e); }
  try { landBacklog = (await gh('GET', '/repos/{repo}/issues?state=open&labels=land&per_page=100')).filter((i) => i.pull_request).length; } catch (e) { unread('lander', e); }
  if (!usage || (usage.at && now - Date.parse(usage.at) > 30 * 60e3)) unread('usage', usage ? `stale since ${usage.at}` : 'no fresh MCLITE_USAGE for the account');
  const H = history(), PC = primaryCaps(CFG, pickAccount(CFG, now, () => true, U), now);   // #1939: Pro carries at most its own caps (Dan: 1 tester 2 workers)
  if (TS !== null) PC.testers = TS;   // #4991: Dan's explicit tester count beats the account's default tester cap (usage caps still apply)
  const shape = fillShape(CFG, now, process.env.FILL_WORKERS, { claimable, drain, landBacklog, bad, masterRed: !!H.masterRed, prev: H.shape,
    testerBugs: (H.testerRuns || []).map((r) => r.bugs), usage, budgetSlots: Math.min(usageCap(CFG, usage, now), apiCap(CFG, api), PC.sessions) });
  if (TS !== null) { shape.workers = fillWant(CFG, now, process.env.FILL_WORKERS); shape.testers = TS; shape.total = shape.workers + TS; shape.line += ` [FILL_TESTERS=${TS}: workers and testers set separately]`;
    shape.changed = !H.shape || shape.workers !== H.shape.workers || shape.total !== H.shape.total; }   // #5103: compare what is SAVED, or every pass 'changes' and floods the bus
  console.log(shape.line);
  for (const k of bad) console.log(`fill: ${k} unreadable: ${errs[k]}`);
  const hb = history(), seen = stuckInputs(hb.shapeBadSince, bad, now); hb.shapeBadSince = seen.since; saveHistory(hb);   // #14953: one failed read keeps the shape and heals itself; no mail
  if (shape.changed || bad.length) {
    const h = history(); h.shape = { workers: shape.workers, total: shape.total, at: shape.at, line: shape.line }; saveHistory(h);
    if (shape.changed) await post('log', `brain: ${shape.line}`).catch(() => {});
    if (loginOnlyFault(U, bad)) {   // #12850: a dead refresh token is Dan's alone to fix: tell him once a day, never wake the fixer for it
      if (now - (h.loginMailAt || 0) > 86400e3) { h.loginMailAt = now; saveHistory(h); await post('dan', `The Claude login used to read usage has expired: double-click Projects\\ADD-CLAUDE-ACCOUNT.cmd. Until then the fill keeps its last shape and cannot enforce your weekly cap.`).catch(() => {}); }
    }
    else if (seen.stuck.length && now - (h.shapeMailAt || 0) > 3600e3) { h.shapeMailAt = now; saveHistory(h); await post('fixer', `brain: the auto fill shape (#4549) could not read ${seen.stuck.map((k) => `${k} (${errs[k]})`).join(', ')} for 10 min and kept the previous shape. Find which input failed (queue = go.mjs claimable, drain/lander = GitHub API, usage = stale or missing MCLITE_USAGE) and fix the cause.`).catch(() => {}); }
  }
  n = Math.min(n, Math.max(0, PC.sessions - running));
  console.log(`fill: ${running} worker(s) running, usage ${usage ? `${usage.window?.pct}%/5h ${usage.week?.pct}%/wk` : "unknown"}, starting ${n}${process.env.FILL_WORKERS ? ` (phone switch FILL_WORKERS=${process.env.FILL_WORKERS})` : ''}`);
  // #7689: at exactly STATUS_AT running workers ask them all for status, and ask again only once every one of them has replied
  try { const h = history(), p = h.statusAsk;
    if (p) { const re = (await busComments(1)).filter((c) => field(c.body, 're') === String(p.id)), from = new Set(re.map((c) => field(c.body, 'from').toLowerCase()));
      if (from.size >= p.n || now - p.at > 3600e3) { console.log(`fill: status ask ${p.id}: ${from.size}/${p.n} replies${from.size >= p.n ? '' : ' (gave up after 1 h)'}`); delete h.statusAsk; saveHistory(h); } }
    if (shouldAsk(running, history().statusAsk)) { const c = await post('sessions', askText());
      const h2 = history(); h2.statusAsk = { id: c.id, n: running, at: now }; saveHistory(h2); console.log(`fill: ${STATUS_AT} workers running - asked all for status (${c.id})`); }
  } catch (e) { console.log('fill: status ask failed - ' + String(e.message).slice(0, 120)); }
  // #2820: a run titled `brain waker` is NOT proof a wake is still coming - the waker that just fired is in_progress while it posts
  // and the fill it triggers runs, so counting waker runs made that fill arm nothing (5 Oct: idle 364 min after a pause ended). Armed
  // wakes are recorded in history.wakes (future times only); every waker dispatch below goes through arm().
  const armed = (atMs) => (history().wakes || []).some((w) => w > now && w <= atMs + 60e3);
  const arm = async (atMs) => {
    const h = history(); h.wakes = (h.wakes || []).filter((w) => w > now); h.wakes.push(atMs); saveHistory(h);
  };
  // #1575: arm the dead-man FIRST - anything below that throws (GitHub hiccup, reserve pool, claimable) used to end fill() with no waker (7 Oct 01:43Z-02:33Z idle).
  if (fillWant(CFG, now, process.env.FILL_WORKERS) > 0 && !armed(now + 15 * 60e3)) await arm(now + 15 * 60e3).catch((e) => console.log('fill: early dead-man failed - ' + String(e.message).slice(0, 120)));
  { // #6522 (Dan, 12 Oct: "have the fill auto restart once the backlog is all gone"): `go.mjs loop off --resume-when-landed` parks the worker count in FILL_RESUME_TO;
    // the fill puts it back when no PR is labelled land, and while parked arms its own waker (every hold arms its wake, #1575)
    try {
      const rt = (await gh('GET', '/repos/{repo}/actions/variables/FILL_RESUME_TO', null, { ok404: true }))?.value;
      if (rt && !bad.includes('lander') && landBacklog === 0) {
        const b = { name: 'FILL_WORKERS', value: String(rt) };
        if ((await gh('PATCH', '/repos/{repo}/actions/variables/FILL_WORKERS', b, { ok404: true })) === null) await gh('POST', '/repos/{repo}/actions/variables', b);
        await gh('DELETE', '/repos/{repo}/actions/variables/FILL_RESUME_TO', null, { ok404: true });
        await post('log', `brain: the land queue is empty - FILL_WORKERS back to ${rt} (loop off --resume-when-landed)`).catch(() => {});
      } else if (rt && !armed(now + 20 * 60e3)) await arm(now + 20 * 60e3);
    } catch (e) { console.log('fill: resume-when-landed failed - ' + String(e.message).slice(0, 120)); }
  }
  const fillOff = !(fillWant(CFG, now, process.env.FILL_WORKERS) > 0 || TS > 0);   // #4991: the worker switch at 0 means NOTHING fill-made starts, parked mail included
  if (fillOff || TS === 0) for (const [r, pm] of Object.entries(pendingMail())) if ((fillOff || r === 'tester') && /^(fill|test slot)/.test(pm.reason || '')) { console.log(`fill: dropping held ${r} mail - FILL_WORKERS=0 (#4991): ${pm.reason.slice(0, 80)}`); setPendingMail(r, null); }
  if (fillOff) for (const [role] of Object.entries(pendingMail())) if (fillOff && /^enlarger/.test(role)) { console.log(`fill: dropping parked ${role} mail - FILL_WORKERS=0 (#14932)`); setPendingMail(role, null); }
  for (const m of pendingMailDue(pendingMail(), history().starts, CFG, now, (r) => !!usage && !(usage.at && now - Date.parse(usage.at) > 30 * 60e3) && usageCap(roleCapCfg(CFG, r), usage, now) > 0)) {   // #3947: parked mail whose role is under its cap again
    console.log(`fill: re-routing held ${m.role} mail: ${m.reason.slice(0, 120)}`);
    const park = capPark({ role: m.role, reason: m.reason, usage, cfg: CFG, now });   // still capped: park again, with its own wake (#1575)
    if (park) { setPendingMail(m.role, park); if (!armed(park.until)) await arm(park.until); continue; }
    await startRole({ role: m.role, reason: m.reason }, { ghImpl: gh });
    // hosted: role-run.yml's BRAIN_HOME is thrown away, so its setPendingMail(null) never reaches the tick; the tick drops the entry itself (9 Dec: one parked mail started the commander every 8 min)
    setPendingMail(m.role, hostedBrain() ? null : { ...pendingMail()[m.role], sent: now });
  }
  try {   // #7768: sample recently merged work for the fresh-context reviewer (caps in roles.json; never when usage says stop)
    const h = history(), rc = CFG.roles.reviewer;
    if (rc) {
      const prs = (await gh('GET', '/repos/{repo}/pulls?state=closed&base=master&sort=updated&direction=desc&per_page=20')).filter((p) => p.merged_at && /^work\/(\d+)-/.test(p.head.ref))
        .map((p) => ({ number: p.number, issue: Number(/^work\/(\d+)-/.exec(p.head.ref)[1]), labels: p.labels.map((l) => l.name), workerTurns: null }));
      { const { afReviewCandidates } = await import('../infra/alreadyfixed.mjs');   // #13718: already-fixed closures have no PR; review them too
        prs.push(...afReviewCandidates(await gh('GET', '/repos/{repo}/issues?state=closed&labels=already-fixed&sort=updated&direction=desc&per_page=20').catch(() => []), now)); }
      const times = (h.starts || []).filter((x) => x.role === 'reviewer').map((x) => x.at);
      const r = reviewPlan({ prs, seen: h.reviewSeen || [], times, now, usageStop: usageCap(CFG, usage, now) === 0, n: h.reviewN || 0, caps: { maxPerHour: rc.maxPerHour, maxPerDay: rc.maxPerDay, restFraction: 5 } });
      for (const pr of r.out) await startRole({ role: 'reviewer', reason: pr.labels.includes('already-fixed') && pr.number === pr.issue ? `review #${pr.issue} (already-fixed)` : `review #${pr.issue} (PR ${pr.number})` }, { ghImpl: gh });
      h.reviewN = r.n; h.reviewSeen = [...new Set([...(h.reviewSeen || []), ...prs.map((p) => p.number)])].slice(-200); saveHistory(h);
    }
  } catch (e) { console.log('fill: reviewer sampling failed - ' + String(e.message).slice(0, 120)); }
  if (n === 0 && running === 0 && apiCap(CFG, api) === 0 && !armed(api.reset + 60e3)) {   // apiCap first: an unreadable quota (api null) is "no cap", never read api.reset
    console.log(`fill: API quota low with nothing running - a waker for ${new Date(api.reset + 60e3).toISOString()}`);
    await arm(api.reset + 60e3);
  } else if (n === 0 && running === 0 && usageCap(CFG, usage, now) === 0 && capsLiftAt(CFG, U, now) != null) {
    // #2335 (Dan, 4 Oct: "the brain only watches one account"): wake at the first lift over EVERY account, and arm it even while a
    // LATER waker is armed (04:34Z: the second login's 07:23Z waker hid Pro's 04:50Z reset for 45 min). Armed times live in history.wakes.
    const at = Math.max(capsLiftAt(CFG, U, now) + 3 * 60e3, now + 10 * 60e3);   // #1019: never a waker in the past
    if (!armed(at)) {
      console.log(`fill: capped by usage with nothing running - a waker for ${new Date(at).toISOString()}`);
      await arm(at);
    }
  }
  // reserved TESTER passes (Dan, 29 Sept): up to fill.testers of the running sessions audit finished phases
  // 30 Sept 02:46Z: fill dispatched testers past roles.json maxPerHour; each run only printed SKIP and the slot stayed
  // empty. Dispatch only what launch.mjs will actually start (its history is this same ~/.brain/history.json).
  const left = (role) => Math.max(0, CFG.roles[role].maxPerHour - history().starts.filter((x) => x.role === role && now - x.at < 3600e3).length);
  let t = Math.min(n, Math.max(0, Math.min(PC.testers, shape.testers) - testing), left('tester'));   // empty tester slots stay empty (#4298)
  // #4588: while the mob gate is open the brain names each tester's mob; clean+unchanged mobs are skipped, none left = no tester starts
  let mobs = [];
  if (t > 0 && ((await gh('GET', '/repos/{repo}/issues?labels=gate&state=open&per_page=1').catch(() => [])) || []).length) {
    try {
      const busy = history().starts.filter((x) => x.role === 'tester' && x.mob && now - x.at < 100 * 60e3).map((x) => x.mob);
      mobs = (() => { const proven = provenSet(); return pickMobs(mobList(), readLedger(), mobHash, t, busy, { proven, visual: pruneVisual(readVisual(), proven) }); })();
      console.log(`fill: audit ledger - ${mobs.length} mob(s) due: ${mobs.join(', ') || 'none (every mob audited clean and unchanged)'}`);
      t = mobs.length;
    } catch (e) {   // unreadable ledger: today's rotation, and the fixer hears of it
      console.log('fill: audit ledger unreadable - falling back to the slot rotation: ' + String(e.message).slice(0, 120));
      await post('fixer', `brain: the tester audit ledger (#4588, ~/.brain/audit-ledger.json) cannot be read: ${String(e.message).slice(0, 200)}. Testers fall back to the slot rotation (full-cost re-audits) until it is fixed.`).catch(() => {});
    }
  }
  const want = n;
  const PA = withAccountSwitches(CFG, process.env).active;   // #5045: with per-account switches the universal pool starts no workers; fillReserve starts each account's own
  n = Math.min(n, t + Math.max(0, (PA ? 0 : shape.workers) - Math.max(0, running - testing)), left('worker'));
  if (want > 0 && n === 0 && left('worker') === 0) {   // the hourly cap holds every slot: wake when the oldest start leaves the hour (#6646: only then - with per-account switches n is 0 every pass and this armed one waker per worker start)
    const oldest = Math.min(...history().starts.filter((x) => x.role === 'worker' && now - x.at < 3600e3).map((x) => x.at));
    const at = (Number.isFinite(oldest) ? oldest : now) + 3600e3 + 30e3;
    if (!armed(at)) { console.log(`fill: every start this hour is used (maxPerHour) - a waker for ${new Date(at).toISOString()}`); await arm(at); }
  }
  if (shape.testers > 0 && left('tester') === 0) {   // #4335: the tester hour cap holds the tester slots (8 Oct 02:35-03:33Z: 12 starts, 0 running, nothing woke): wake when its oldest start leaves the hour
    const at = Math.min(...history().starts.filter((x) => x.role === 'tester' && now - x.at < 3600e3).map((x) => x.at)) + 3600e3 + 30e3;
    if (!armed(at)) { console.log(`fill: every tester start this hour is used (maxPerHour) - a waker for ${new Date(at).toISOString()}`); await arm(at); }
  }
  // #3569: the quiet window (08:00-14:00 New York) changes the cap at its edges: a waker for each, so 14:00 fills UP at once
  const edge = quietState(CFG, now).next;
  if (edge && !armed(edge + 30e3)) { console.log(`fill: quiet-window edge - a waker for ${new Date(edge + 30e3).toISOString()}`); await arm(edge + 30e3); }
  let holdUntil = 0;                                     // #1575: every hold below arms its own waker (see the end of fill())
  if (n > t && noClaimHold('default', now)) { console.log('fill: nothing claimable - holding the worker fill 20 min (#1503)'); n = t; holdUntil = Math.max(holdUntil, noClaimEnd('default')); }
  if (n > t && burnPaused(history(), now)) {
    holdUntil = Math.max(holdUntil, burnHoldEnd(history(), now));            // #1503: 4 burned runs in an hour = something is wrong; stop and tell Dan once
    console.log('fill: paused - 4+ burned runs in the last hour (no PR, no new code)'); n = t;
    // #1937: to the FIXER, which is actually started - not Dan's phone (Dan, 3 Oct: "im tired of having to constantly oversee things")
    const h = history(); if (now - (h.burnNoteAt || 0) > 3600e3) { h.burnNoteAt = now; saveHistory(h); post('log', `brain: worker fill PAUSED until ~${new Date(burnHoldEnd(history(), now)).toISOString().slice(11, 16)}Z - 4+ worker runs in the last hour ended with no PR, no new code and no open dependency (#1503). The fixer was mailed.`).catch(() => {}); await post('fixer', 'brain: worker fill PAUSED for 30 min - 4+ worker runs in the last hour ended with no PR and no new code. Read their `run ended` lines on the bus, find the CAUSE (one stuck issue, a broken tool, an account problem), fix it, and report to log. A waker restarts the fill when the pause ends.').catch(() => {}); }
  }
  for (let i = 0; i < t; i++) await startRole({ role: 'tester', reason: `test slot ${Math.floor(now / 60e3) + i}${mobs[i] ? ` mob ${mobs[i]}` : ''}` }, { ghImpl: gh });
  // #3948: one of the worker slots is the PHASE LANE (run tagged @phase, inside the total, same caps); its own no-claim hold never holds the others
  const laneHeld = noClaimHold(LANE, now);
  let lane = n > t ? laneSlots(CFG, wruns.map((r) => r.display_title || r.name || ''), laneHeld, laneAsk(n - t)) : 0;   // #13301: adaptive share (0 when no phase issue is claimable)
  if (n > t && laneHeld) holdUntil = Math.max(holdUntil, noClaimEnd(LANE));
  // #8914: WORKER_RUNNER=mirror packs the non-lane workers into hosted lattice jobs (up to 4 per job); WORKER_RUNNER=vm (default) = one VM job per worker
  let packed = false;
  if (n - t - lane > 0 && runnerMode((await gh('GET', '/repos/{repo}/actions/variables/WORKER_RUNNER', null, { ok404: true }).catch(() => null))?.value) === 'mirror') {
    try { await (await import('../infra/mirror.mjs')).publishWorkflows({ repo: process.env.MIRROR_REPO }); const cnt = await dispatchPacks({ repo: process.env.MIRROR_REPO, token: process.env.MIRROR_TOKEN, bodies: packPlan({ n: n - t - lane }) }); console.log(`fill: ${cnt} packed worker job(s) dispatched on the mirror (#8914)`); packed = true; { const hp = history(); hp.packs = [...(hp.packs || []), { at: Date.now() }].slice(-20); saveHistory(hp); } }   // #1575: a pack leaves no start/end in history - fill-idle counted from the last VM start between two packs (1 Nov 02:02Z false alert, packs running)
    catch (e) { console.log('fill: mirror pack dispatch failed, using the VM - ' + String(e.message).slice(0, 120)); }
  }
  for (let i = t; i < n; i++, lane = Math.max(0, lane - 1)) if (!packed || lane > 0) await startRole(lane > 0 ? { role: 'worker', account: LANE, reason: 'fill (phase lane)' } : { role: 'worker', reason: 'fill (the brain keeps the worker count up)' }, { ghImpl: gh });
  holdUntil = Math.max(holdUntil, (await fillReserve(runs, runningBy, wruns.length, U, api, now, bad.includes('queue') ? Infinity : claimable).catch((e) => { console.log('fill: reserve pool failed - ' + String(e.message).slice(0, 160)); return 0; })) || 0);
  if (holdUntil > now && !armed(holdWakeAt(holdUntil, now))) {   // #1575: a pause with no wake sat idle 6 h on 2 Oct
    const at = holdWakeAt(holdUntil, now);
    console.log(`fill: held until ${new Date(holdUntil).toISOString()} - a waker for ${new Date(at).toISOString()} (#1575)`);
    await arm(at);
  }
  if (!fillOff) try {   // #14932: the switch at 0 also means no enlarger round. #8897 R2: a worker leaves a 'queue-thin' log marker; THIS (plain node) decides: prooffeed first, then at most one enlarger round per 6 h while free < queueThin
    const h = history(), mk = (await busComments(1).catch(() => [])).filter((c) => /queue-thin: a worker found nothing claimable/.test(c.body || '')).map((c) => Date.parse(c.created_at)).sort().pop() || 0;
    const q = () => { const r = spawnSync(process.execPath, [join(HERE, '..', 'go.mjs'), 'claimable'], { encoding: 'utf8', timeout: 120e3 }), v = r.stdout.trim().split('\n').pop(); if (r.status !== 0 || !/^\d+$/.test(v)) throw new Error('claimable unreadable'); return Number(v); };
    const base = { thin: Number(CFG.fill && CFG.fill.queueThin) || 40, markerAt: mk, lastRoundAt: h.enlargerRoundAt || 0, lastDecisionAt: h.thinDecidedAt || 0, now };
    // #11331: need-based round - is the last enlarger run still going (our mail seen, no 'enlarger-1: filed N units' / handoff line since, under 60 min old)?
    { const lg = await busComments(1).catch(() => []), ts = (c) => Date.parse(c.created_at), mine = lg.filter((c) => /^\s*to:\s*enlarger-1\b/mi.test(c.body || '') && /from:\s*brain/i.test(c.body || '')).map(ts).sort((a, b) => b - a)[0] || 0, done = lg.filter((c) => /from:\s*enlarger-1\b/i.test(c.body || '') && /filed \d+ units|handoff|hand-off|done/i.test(c.body || '')).map(ts).sort((a, b) => b - a)[0] || 0; base.inFlight = !!mine && mine > done && now - mine < 60 * 60e3; const tr = h.thinRound || {}; base.lastFiled = tr.filed ?? null; base.lastSig = tr.sig || ''; base.left = tr.left || ''; }
    // #9675: no worker starts while nothing is claimable, so no worker leaves the marker: a thin count read this pass stands in for it (at most every 30 min)
    if (!bad.includes('queue') && claimable < base.thin && now - base.lastDecisionAt > 30 * 60e3) base.markerAt = Math.max(base.markerAt, now);
    // #10799: a slice whose enlarger run logged 'filed 0 units' is held 24 h (epoch inside the marker) unless its probe count changed
    const openI = await ghAll('/repos/{repo}/issues?state=open').catch(() => []), probes = probeSlices(join(HERE, '..', '..'), { openTitles: openI.map((x) => x.title), openIssues: openI }), logs = (await busComments(1).catch(() => [])), hold = h.thinHold || {};
    for (const c of logs) { const lm = /from:\s*enlarger-1\b[\s\S]*?\bleft:\s*([^\n]+)/i.exec(c.body || ''); if (lm && h.thinRound && Date.parse(c.created_at) > (h.thinRound.at || 0)) h.thinRound.left = /^(none|nothing|nil|-|n\/a)\b/i.test(lm[1].trim()) ? '' : lm[1].trim().slice(0, 600); }   // #11333: the run's report names what it did not reach
    for (const c of logs) { const m = /enlarger[- ](\d)\b.*filed (\d+) units/.exec(c.body || ''), at = Date.parse(c.created_at); if (m && h.thinRound && at > (h.thinRound.at || 0)) { h.thinRound.filed = Number(m[2]); if (Number(m[2]) === 0) for (const s of (h.thinRound.slices || [])) if (!(hold[s.slice] && hold[s.slice].at >= at)) hold[s.slice] = { at, count: s.count }; } }   // #11331: ONE enlarger takes every slice, so its 'filed 0 units' holds them all
    h.thinHold = hold; base.left = (h.thinRound || {}).left || '';   // #11333: after the loop above read the newest report
    const slices = liveSlices(probes, hold, now).slice(0, 3);   // #11314 (Dan, 8 Nov): ONE enlarger; #11331: it takes every live slice in its one mail
    base.slices = slices; base.sig = slices.map((s) => s.slice + ':' + s.count).join('|');
    let d = capHeld(pendingMail(), 'enlarger', now) ? { act: 'none', why: 'the enlarger is parked at the usage cap' } : base.markerAt > base.lastDecisionAt ? thinDecide({ ...base, free: q() }) : { act: 'none' };
    if (d.act === 'prooffeed') {
      const r = spawnSync(process.execPath, [join(HERE, '..', 'go.mjs'), 'prooffeed'], { encoding: 'utf8', timeout: 300e3 }), m = /(\d+) PROOF, (\d+) pipeline/.exec(r.stdout || '');
      d = thinDecide({ ...base, free: q(), filed: m ? Number(m[1]) + Number(m[2]) : 0 });
    }
    if (d.act !== 'none' || base.markerAt > base.lastDecisionAt) { h.thinDecidedAt = now; if (d.act === 'enlargers') { h.enlargerRoundAt = now; h.thinRound = { at: now, slices, sig: base.sig, filed: null, left: '' }; } saveHistory(h); console.log(`fill: thin queue - ${d.act} (${d.why || ''}) (#8897)`); }
    if (d.act === 'enlargers') await post('enlarger-1', slices.map((s, k) => sliceReason(s, k + 1, slices.length)).join('\n') + continueNote(base.left));   // #11331: ONE enlarger, every slice in one mail; #11333: plus what the last run left
  } catch (e) { console.log('fill: thin-queue decision failed - ' + String(e.message).slice(0, 120)); }
  // #4256 DEAD-MAN (7 Oct: idle 10.5 h, every watchdog ran on bus traffic): a fill that ends below target ALWAYS leaves a waker for +15 min
  // (re-armed by each waker's own fill until the target is met or a usage cap explains it), whatever hold/cap code above did or did not arm.
  { const target = fillWant(CFG, now, process.env.FILL_WORKERS), have = running + Object.values(runningBy).reduce((s, v) => s + v, 0) + n;
    if (target > 0 && have < target && !armed(now + 15 * 60e3)) { console.log(`fill: ${have}/${target} - dead-man waker for ${new Date(now + 15 * 60e3).toISOString()} (#4256)`); await arm(now + 15 * 60e3); } }
  // FILL_WORKERS=N@<time> lapsing silently stopped the fill at 11:45Z: a waker for the override's own end
  { const exp = Date.parse(String(process.env.FILL_WORKERS || '').split('@')[1] || '');
    if (exp > now && !armed(exp + 30e3)) await arm(exp + 30e3); }
}
/** #1503: a pool whose last worker start found nothing to claim is held for 20 min (marker ~/.brain/noclaim-<account|default>
 *  written by brain.yml) - without it every 'not started' bus line re-ran FILL, which dispatched workers that found nothing. */
/** A worker that finds nothing to claim logs no `start` but rewrites ~/.brain/noclaim-* and re-arms its waker every 20 min: that live chain
 *  is not an idle fill (7 Oct: fill-idle 636 min on an empty backlog). A stale marker (chain dead) still raises the alert. */
const noClaimMarks = () => { try { return readdirSync(P()).filter((f) => f.startsWith('noclaim-')).map((f) => ({ at: statSync(P(f)).mtimeMs })); } catch { return []; } };
const noClaimEnd = (name) => { try { return statSync(P('noclaim-' + name)).mtimeMs + 20 * 60e3; } catch { return 0; } };
const noClaimAt = (name) => { try { return statSync(P('noclaim-' + name)).mtimeMs; } catch { return 0; } };
const noClaimHold = (name, now) => { try { return now - statSync(P('noclaim-' + name)).mtimeMs < 20 * 60e3; } catch { return false; } };
/** #13301: the claimable work split (go.mjs claimable --split -> "P B") and whether the newest worker start was a lane run; null split = unreadable -> old 1-slot rule. */
function laneAsk(n) {
  let P = 0, B = 0;
  try { const r = spawnSync(process.execPath, [join(HERE, '..', 'go.mjs'), 'claimable', '--split'], { encoding: 'utf8', timeout: 120e3 }), m = /^(\d+) (\d+)$/.exec(r.stdout.trim().split('\n').pop()); if (r.status !== 0 || !m) return undefined; P = +m[1]; B = +m[2]; } catch { return undefined; }
  const w = (history().starts || []).filter((x) => x.role === 'worker').pop();
  return { n, P, B, lastWasLane: !!w && w.account === LANE };
}
async function fillReserve(runs, runningBy, totalRunning, U, api, now, claimable = Infinity) {
  // #9735: a pack on the mirror cannot write ~/.brain/noclaim-<account> (a hosted runner has no ~/.brain), so the no-claim hold never held a mirror pool: 45 packed
  // workers an hour found nothing (each start ~50-100 API calls of the shared pool). The pack posts `noclaim: <account>` on the bus; this turns the newest into the hold.
  try { const bus = await busComments(1).catch(() => []);
    for (const name of [LANE, 'default', ...((CFG.accounts || []).map((a) => a.name))]) {
      const nc = bus.filter((c) => new RegExp(`^noclaim: ${name}\\b`, 'm').test(c.body || '')).map((c) => Date.parse(c.created_at)).sort().pop();
      if (nc && now - nc < 20 * 60e3) { const f = P('noclaim-' + name); let m = 0; try { m = statSync(f).mtimeMs; } catch { /* none */ } if (m < nc) { writeFileSync(f, String(nc)); utimesSync(f, new Date(nc), new Date(nc)); } }
    } } catch { /* the bus is unreadable: no hold */ }
  // #1496: each reserved account pool (roles.json accounts[].workers) tops up on its own, never while the worker switch is off
  const SW = withAccountSwitches(CFG, process.env), C = SW.cfg;   // #5045: FILL_WORKERS_<ACCOUNT> = that account's own worker count
  if (fillWant(CFG, now, process.env.FILL_WORKERS) === 0 || !(C.accounts || []).some((a) => a.workers)) return 0;
  const TS = testerSwitch(process.env.FILL_TESTERS);   // #4991: with FILL_TESTERS set the Pro reserve tester is part of that count, never extra
  if (burnPaused(history(), now)) { console.log('fill: paused - repeated burned runs (#1503); reserve pools wait'); return burnHoldEnd(history(), now); }
  const poolOpen = {};
  for (const a of C.accounts) if (a.workers && a.pool && !(a.pool in poolOpen)) {
    const l = (await gh('GET', `/repos/{repo}/issues?state=open&labels=${a.pool}&per_page=50`)) || [];
    poolOpen[a.pool] = l.filter((i) => !i.pull_request && !i.labels.some((x) => ['blocked', 'ask-dan', 'tracking'].includes(x.name))).length;
  }
  {   // a held pool is released the moment a real new issue exists (route.mjs noClaimReleased): the commander's refill must not wait out the 20 min
    const held = (C.accounts || []).filter((a) => a.workers && noClaimHold(a.name, now));
    if (held.length) {
      const fresh = (await gh('GET', `/repos/{repo}/issues?state=open&sort=created&direction=desc&since=${new Date(Math.min(...held.map((a) => noClaimAt(a.name)))).toISOString()}&per_page=30`).catch(() => [])) || [];
      for (const a of held) if (noClaimReleased(noClaimAt(a.name), fresh)) { rmSync(P('noclaim-' + a.name), { force: true }); console.log(`fill: ${a.name} hold released - a new issue was filed since the worker found nothing to claim`); }
    }
  }
  const CFGH = { ...C, accounts: C.accounts.filter((a) => !(a.workers && noClaimHold(a.name, now))) };   // held pools (#1503)
  const heldEnd = Math.max(0, ...(C.accounts || []).filter((a) => a.workers && noClaimHold(a.name, now)).map((a) => noClaimEnd(a.name)));
  const mode = runnerMode((await gh('GET', '/repos/{repo}/actions/variables/WORKER_RUNNER', null, { ok404: true }).catch(() => null))?.value);   // #8999: the total ceiling follows the runner
  // #9324 (Dan, 21 Oct: "Move second+Pro to mirror"): with WORKER_RUNNER=mirror the reserve WORKER pools run as packs on the mirror, off his PC.
  // Their running workers are counted from the mirror's worker-pack runs (opaque pool tags); testers stay on the VM. Any mirror error = the VM path below.
  let mirrorBy = null, mirrorLane = 0;
  if (mode === 'mirror') {
    try { await (await import('../infra/mirror.mjs')).publishWorkflows({ repo: process.env.MIRROR_REPO }); const mr = await mirrorPackRuns({ repo: process.env.MIRROR_REPO, token: process.env.MIRROR_TOKEN }), done = await readDoneSlots(mr, { issue: CFG.markerIssue, ghAll }), c = packCounts(mr, done); mirrorLane = mr.filter((r) => /^worker-pack pl x\d+$/.test(r.display_title || r.name || '') && liveSlots(r, 1, done)).length; mirrorBy = {}; for (const a of C.accounts || []) { const k = poolTag(C.accounts, a.name); if (c[k]) mirrorBy[a.name] = c[k]; } }
    catch (e) { console.log('fill: mirror pack count unreadable, reserve pools use the VM - ' + String(e.message).slice(0, 120)); }
  }
  const byAll = { ...runningBy }; let totAll = totalRunning;
  for (const [k, v] of Object.entries(mirrorBy || {})) { byAll[k] = (byAll[k] || 0) + v; totAll += v; }
  // #9735: the phase lane (#3948) takes the first free reserve WORKER slot (it lived in the universal pool, which per-account switches empty: 0 lane runs in 500)
  let laneOn = laneSlots(CFG, [...(runs || []).map((r) => r.display_title || r.name || ''), ...Array(mirrorLane).fill(`brain worker @${LANE}`)], noClaimHold(LANE, now), null);
  const plan = reservePlan(CFGH, now, byAll, totAll, U, api, poolOpen, workerTotalCap(CFGH, mode), claimable);
  if (laneOn) laneOn = laneSlots(CFG, [...(runs || []).map((r) => r.display_title || r.name || ''), ...Array(mirrorLane).fill(`brain worker @${LANE}`)], noClaimHold(LANE, now), laneAsk(plan.filter((p) => (p.role || 'worker') === 'worker').reduce((x, p) => x + p.n, 0)));   // #13301: N = the free reserve worker slots
  for (const p of plan) {   // #9675: capped by what a worker can claim now
    if (TS !== null && p.role === 'tester') continue;
    if (laneOn && (p.role || 'worker') === 'worker' && p.n > 0) {
      laneOn -= 1; p.n -= 1;
      try {
        if (mirrorBy) { await dispatchPacks({ repo: process.env.MIRROR_REPO, token: process.env.MIRROR_TOKEN, bodies: packPlan({ n: 1, account: LANE }).map((b) => ({ ...b, inputs: { ...b.inputs, pool: 'pl' } })) }); console.log('fill: phase lane - 1 worker in a pack on the mirror (#9735)'); }
        else { await startRole({ role: 'worker', account: LANE, reason: 'fill (phase lane)' }, { ghImpl: gh }); console.log('fill: phase lane - starting 1 (#9735)'); }
      } catch (e) { console.log('fill: phase lane dispatch failed - ' + String(e.message).slice(0, 120)); }
      if (!p.n) continue;
    }
    if (mirrorBy && (p.role || 'worker') === 'worker') {
      try {
        const bodies = packPlan({ n: p.n, account: p.account }).map((b) => ({ ...b, inputs: { ...b.inputs, pool: poolTag(C.accounts, p.account) } }));
        const cnt = await dispatchPacks({ repo: process.env.MIRROR_REPO, token: process.env.MIRROR_TOKEN, bodies });
        console.log(`fill: reserve pool ${p.account} - ${p.n} worker(s) in ${cnt} pack(s) on the mirror (#9324)`); continue;
      } catch (e) { console.log(`fill: reserve pool ${p.account} mirror dispatch failed, using the VM - ` + String(e.message).slice(0, 120)); }
    }
    console.log(`fill: reserve pool ${p.account} - starting ${p.n}`);
    for (let i = 0; i < p.n; i++) await startRole({ role: p.role || 'worker', account: p.account, reason: `fill reserve (${p.account} pool)` }, { ghImpl: gh });
  }
  return heldEnd;
}
// 7 Nov (Dan: "we already have conditionals"): repo variable GPU_RUN_AT=<ISO time> (go.mjs gpurun <time>) = start RUN-GPU-CHECKS on the PC's `gpurun` runner at that time.
// The tick that finds it due deletes it FIRST (a second tick finds nothing), then dispatches gpu-run.yml; a failed dispatch puts it back. No sleeping job, no cron: the tick is the clock.
async function gpuRun() {
  if (process.argv.includes('--dry')) return;
  const V = '/repos/{repo}/actions/variables/GPU_RUN_AT';
  const v = (await gh('GET', V, null, { ok404: true }).catch(() => null))?.value;
  if (!gpuRunDue(v, Date.now())) return;
  await gh('DELETE', V, null, { ok404: true });
  try { await gh('POST', '/repos/{repo}/actions/workflows/gpu-run.yml/dispatches', { ref: 'master' }); await post('log', 'brain: GPU_RUN_AT reached: dispatched gpu-run.yml (RUN-GPU-CHECKS on the PC runner)'); }
  catch (e) { await gh('POST', '/repos/{repo}/actions/variables', { name: 'GPU_RUN_AT', value: v }).catch(() => {}); console.log(`gpu-run dispatch failed (GPU_RUN_AT put back): ${e.message}`); }
}

async function fillLocked() {
  const lock = P('fill.lock');
  mkdirSync(P(), { recursive: true });
  try { mkdirSync(lock); }
  catch {
    let age = 0; try { age = Date.now() - statSync(lock).mtimeMs; } catch {}
    if (age < 2 * 60e3) return console.log('fill: another runner is doing it');
    rmSync(lock, { recursive: true, force: true });
    try { mkdirSync(lock); } catch { return console.log('fill: lost the lock race'); }
  }
  try { await gpuRun().catch((e) => console.log(`gpu-run: ${e.message}`)); await fill(); } finally { rmSync(lock, { recursive: true, force: true }); }
}

/** A waker in `min` minutes unless one is already armed (history.wakes, future times).
 *  #2894: not "any run titled brain waker" - the waker that just fired is in_progress while its fill runs (same flaw as #2820). */
async function wakeIn(min) {
  const now = Date.now(), at = now + min * 60e3;
  if ((history().wakes || []).some((w) => w > now && w <= at + 60e3)) return console.log('wake: a waker is already pending');
  const h = history(); h.wakes = (h.wakes || []).filter((w) => w > now); h.wakes.push(at); saveHistory(h);   // #8893: the schedule tick revisits it
  console.log(`wake: recorded for ${new Date(at).toISOString()}`);
}
async function healthIfDue() {
  const due = () => Date.now() - (history().lastHealth || 0) >= 14 * 60e3;
  if (!due()) return console.log('health: not due');
  const lock = P('health.lock');
  mkdirSync(P(), { recursive: true });
  try { mkdirSync(lock); }
  catch {
    let age = 0; try { age = Date.now() - statSync(lock).mtimeMs; } catch {}
    if (age < 10 * 60e3) return console.log('health: another runner is doing it');
    rmSync(lock, { recursive: true, force: true });
    try { mkdirSync(lock); } catch { return console.log('health: lost the lock race'); }
  }
  try { if (due()) await health(); else console.log('health: done by another runner meanwhile'); }
  finally { rmSync(lock, { recursive: true, force: true }); }
}

/** #10419: bus routing by polling (the hosted tick; the private repo has no issue_comment runner). Same decisions as comment(), see poll.mjs. Prints counts only. */
async function poll() {
  const h = history(), now = Date.now(), bus = await busIssue();
  const since = new Date((h.routePollAt || now - 30 * 60e3) - 10 * 60e3).toISOString();
  const comments = await ghAll(`/repos/{repo}/issues/${bus}/comments?since=${since}`);
  const plan = pollPlan(comments, h.routeCursor || 0, CFG, now);
  for (const c of comments.filter((x) => x.id > (h.routeCursor || now))) {   // #14853: only new mail; a failed copy holds the cursor, so the next tick retries
    try { const r = await carryAnswer(c.body, { gh, ghAll }); if (r) console.log(`poll: Dan's answer ${c.id}, ${r}`); }
    catch (e) { console.log(`poll: Dan's answer ${c.id} not copied - ${String(e.message).slice(0, 80)}`); plan.cursor = Math.min(plan.cursor, c.id - 1); }
  }
  for (const n of plan.notifies) { try { const asks = await mirrorQuestion(n.id, n.body); await notify(n.text, { title: 'MC-Lite needs you', url: asks ? '/#/questions' : '/' }); } catch (e) { console.log(`poll: push failed - ${String(e.message).slice(0, 80)}`); } }
  let usage = null; try {   // #13542: the cap park is decided HERE, in the tick whose BRAIN_HOME is saved; role-run.yml's park was thrown away
    const u = applyLimits(JSON.parse((await gh('GET', '/repos/{repo}/actions/variables/MCLITE_USAGE', null, { ok404: true }))?.value || 'null'), history().limits, now);
    const acct = pickAccount(CFG, now, () => true, u), a = u && u.accounts ? u.accounts[acct] : u;
    usage = a && a.window && acctFresh(a, now) ? { window: a.window, week: a.week, at: u.at, acct, weekCap: accountWeekCap(CFG, acct) } : null;
  } catch {}
  for (const s of plan.starts) {
    const park = capPark({ role: s.role, reason: s.reason, usage, cfg: CFG, now });
    if (park) {
      if (!capHeld(pendingMail(), s.role, now)) await post('log', `brain: ${s.role} not started - ${usage.acct} usage at the cap (${usage.window.pct}%/5h, ${usage.week?.pct}%/wk)`).catch(() => {});
      setPendingMail(s.role, park); await wakeIn(Math.max(1, Math.ceil((park.until - now) / 60e3)));
      console.log(`poll: ${s.role} parked at the usage cap until ${new Date(park.until).toISOString()} (bus message ${s.id})`); continue;
    }
    try { await startRole({ role: s.role, reason: s.reason }, { ghImpl: gh }); console.log(`poll: started ${s.role} for bus message ${s.id}`); }
    catch (e) { console.log(`poll: start ${s.role} FAILED - ${String(e.message).slice(0, 120)}`); plan.cursor = Math.min(plan.cursor, s.id - 1); }   // not handled: the next tick retries
  }
  const h2 = history(); h2.routeCursor = plan.cursor; h2.routePollAt = now; saveHistory(h2);
  console.log(`poll: ${plan.seen} new bus comment(s), ${plan.starts.length} role start(s), ${plan.notifies.length} push(es), cursor ${plan.cursor}`);
}

/** #10420: the hosted lander tick. TEST_RUNNER=lattice: start the mirror's land.yml when PRs wait and none runs. Counts only; nothing private is printed. */
async function landTick() {
  const tr = (await gh('GET', '/repos/{repo}/actions/variables/TEST_RUNNER', null, { ok404: true }).catch(() => null))?.value;
  if (!latticeLander(tr)) return console.log('land: TEST_RUNNER is not lattice - nothing to do');
  const prs = orderQueue((await gh('GET', '/repos/{repo}/issues?state=open&labels=land&sort=created&direction=asc&per_page=100')) || []);   // same order as the PC lander: `priority` first, ghosts out (#2632, #9621)
  const creds = { repo: process.env.MIRROR_REPO, token: process.env.MIRROR_TOKEN };
  const h = history(), now = Date.now();
  const d = landTickDecision({ prs, active: prs.length ? await activeLandRuns(creds) : 0, lastDispatchAt: h.lastLandDispatch, now });
  if (d.do === 'dispatch') { await dispatchLand({ ...creds, pr: d.pr }); const h2 = history(); h2.lastLandDispatch = now; saveHistory(h2); }
  console.log(`land: ${prs.length} PR(s) waiting - ${d.do} (${d.why || 'run started'})`);
}

const cmd = process.argv[2];
if (cmd === 'comment' || cmd === 'route') await comment(cmd === 'route');
else if (cmd === 'health' && process.argv.includes('--if-due')) await healthIfDue();
else if (cmd === 'health') await health();
else if (cmd === 'fill') await fillLocked();
else if (cmd === 'poll') await poll();
else if (cmd === 'land') await landTick();
else if (cmd === 'wake') await wakeIn(Number(process.argv[3] || 20));
else { console.log('usage: brain.mjs route|comment|health'); process.exit(2); }
