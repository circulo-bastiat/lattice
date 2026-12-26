#!/usr/bin/env node
// phonefreshcheck.mjs - #14772: the phone app shows fresh data and new builds. Runs the real gh(), reloadScreen(), sw.js install and UI.watchUpdates against stubs.
// ANTI-VACUITY: broken copies must be caught ("<n> breaks caught").
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const rd = (f) => readFileSync(new URL('./phone-web/' + f, import.meta.url), 'utf8');
const SRC = { app: rd('app.js'), ui: rd('ui.js'), sw: rd('sw.js'), build: rd('build.mjs') };
const cut = (s, from, to) => { const a = s.indexOf(from), b = s.indexOf(to, a); if (a < 0 || b < 0) throw new Error(`no such block: ${from}`); return s.slice(a, b); };
const tick = () => new Promise((r) => setTimeout(r, 0));

async function run(S) {
  const f = [], ok = (c, m) => { if (!c) f.push(m); };
  // every API read revalidates
  let init;
  const g = { fetch: async (u, i) => { init = i; return { ok: true, status: 200, json: async () => ({}) }; }, API: '', REPO: 'r', tok: () => 't' };
  await vm.runInNewContext(cut(S.app, 'const gh = async', 'const standalone') + 'gh("GET", "/x")', g);
  ok(init && init.cache === 'no-cache', 'API reads may come from the 60 s browser cache');
  // reload on every screen
  for (const [at, want] of [['home', 'drawRuns'], ['bus', 'pollBus'], ['requests', 'pollRequests'], ['questions', 'pollQuestions'], ['controls', 'drawControls'], ['stats', 'showStats'], ['inbox', 'showInbox'], ['mobs', 'drawMobs']]) {
    const hit = [], c = { route: { at }, tok: () => 't', rq: {}, ctl: {} };
    for (const n of ['load', 'loadHome', 'drawRuns', 'pollBus', 'pollRequests', 'pollQuestions', 'loadFill', 'drawControls', 'showStats', 'showInbox', 'loadMobs', 'drawMobs']) c[n] = async () => { hit.push(n); };
    await vm.runInNewContext(cut(S.app, 'async function reloadScreen', '// ---- tap a card') + 'reloadScreen()', c);
    ok(hit.includes(want), `pull-down on ${at} reloads nothing`);
  }
  ok(/UI\.pullToRefresh\(reloadScreen\)/.test(S.app) && /if \(!document\.hidden\) reloadScreen\(\)/.test(S.app), 'pull-down and return are not wired to reloadScreen');
  ok(/UI\.watchUpdates\(\{ sw: navigator\.serviceWorker/.test(S.app), 'the app never looks for a new build');
  // a new build reloads the app, but not under a draft
  const m = { exports: {} }; vm.runInNewContext(S.ui, { module: m });
  const world = (controller) => {
    const w = { reloads: 0, updates: 0, draft: '', on: {}, timer: null };
    m.exports.watchUpdates({ sw: { controller, addEventListener: (k, h) => { w.on[k] = h; }, getRegistration: async () => ({ update: async () => { w.updates++; } }) },
      doc: { hidden: false, querySelectorAll: () => [{ value: w.draft }], addEventListener: (k, h) => { w.on[k] = h; } }, reload: () => { w.reloads++; }, every: (h) => { w.timer = h; } });
    return w;
  };
  const a = world({}); a.on.visibilitychange(); await tick(); ok(a.updates === 1, 'return to the app does not look for a new build');
  a.on.controllerchange(); ok(a.reloads === 1, 'a new build does not reload the app');
  a.on.controllerchange(); ok(a.reloads === 1, 'reloads twice');
  const b = world({}); b.draft = 'half a message'; b.on.controllerchange(); ok(b.reloads === 0, 'reload throws away a draft');
  b.draft = ''; b.timer(); ok(b.reloads === 1, 'a held-back reload never happens');
  const c = world(null); c.on.controllerchange(); ok(c.reloads === 0, 'first install reloads for nothing'); c.on.controllerchange(); ok(c.reloads === 1, 'the update after a first install is missed');
  // the new worker refreshes every shipped script past the HTTP cache
  const got = [], on = {}; let done;
  vm.runInNewContext(S.sw, { self: { addEventListener: (k, h) => { on[k] = h; }, skipWaiting: () => got.push('skip') }, fetch: async (u, i) => { if (i && i.cache === 'reload') got.push(u); } });
  on.install({ waitUntil: (p) => { done = p; } }); await done;
  const shipped = /for \(const f of \[([^\]]*)\]\) copyFileSync/.exec(S.build)[1].match(/[\w.]+\.(js|webmanifest)/g).filter((x) => x !== 'sw.js');
  for (const x of [...shipped, 'index.html']) ok(got.includes(x), `a new build may keep the cached ${x}`);
  ok(got[got.length - 1] === 'skip', 'takes over before the files are fresh');
  return f;
}

const rep = (k, a, b) => (S) => { if (!S[k].includes(a)) throw new Error(`no such text in ${k}: ${a}`); return { ...S, [k]: S[k].split(a).join(b) }; };
const BREAKS = [
  rep('app', "cache: 'no-cache', ", ''), rep('app', "if (at === 'bus') return pollBus();", ''), rep('app', 'UI.pullToRefresh(reloadScreen)', 'UI.pullToRefresh(refresh)'),
  rep('app', 'UI.watchUpdates(', 'void ('), rep('ui', 'r && r.update()', 'r'), rep('ui', '!done && !typing()', '!done'), rep('ui', 'if (had) due = true;', 'due = true;'),
  rep('sw', "{ cache: 'reload' }", '{}'), rep('sw', "'app.js', ", ''),
];
const fails = await run(SRC); let caught = 0;
for (const [i, mut] of BREAKS.entries()) {
  let r; try { r = await run(mut(SRC)); } catch (e) { r = [e.message]; if (/no such text/.test(e.message)) fails.push(e.message); }
  if (r.length) caught++; else fails.push(`break ${i} NOT caught`);
}
console.log(`phonefreshcheck: ${caught} breaks caught (of ${BREAKS.length})`);
for (const x of fails) console.log('FAIL  ' + x);
process.exit(fails.length ? 1 : 0);
