#!/usr/bin/env node
// tools/soakbudget.mjs — AUDIT-F7 (#12883): long soak with unbounded-growth rules and load/size budgets.
//   node tools/soakbudget.mjs                      the check: rules prove they can fail ("<n> breaks caught") + file-size budget
//   node tools/soakbudget.mjs run [--minutes 20]   hosted-browser soak (walk + dimension changes); writes .soak-data.json and prints the table
// Timings are runner-dependent (#12852): load time is judged against a budget set well above the slow-runner reading; growth is judged by SHAPE, not by value.
import { readFileSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// Budgets. File size: current dist is ~15.8 MB; the ceiling leaves ~10% headroom. Load: slow hosted runner reading x ~3.
export const BUDGET = { fileBytes: 17.5 * 1048576, loadMs: 60000, p95FrameMs: 600, heapMB: 900, listenerGrowth: 8, chunkCapSlack: 1.25 };

const med = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// Unbounded growth of a series: compare the median of the last third to the median of the middle third (after warm-up = first third).
// Growth is "unbounded" when it is still rising by > relTol AND > absTol between those thirds AND the tail slope is positive.
export function growth(series, relTol = 0.25, absTol = 0) {
  const v = series.filter((x) => typeof x === 'number' && x >= 0);
  if (v.length < 9) return { ok: true, why: 'too few samples', rel: 0 };
  const t = Math.floor(v.length / 3), mid = med(v.slice(t, 2 * t)), end = med(v.slice(2 * t));
  const rel = mid > 0 ? end / mid - 1 : (end > absTol ? 1 : 0);
  const bad = rel > relTol && end - mid > absTol;
  return { ok: !bad, rel, mid, end, why: bad ? `rose ${(rel * 100).toFixed(0)}% (${mid} -> ${end}) between mid and end of the run` : '' };
}
// Frame-time p95 of a list of frame ms values
export const p95 = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] : 0; };

// judge(samples, meta) -> list of failure strings. samples: [{t, heap, listeners, chunks, allChunks, cap, frameP95, meshes}]
export function judge(samples, meta = {}) {
  const f = [];
  const g = (k, rel, abs, label) => { const r = growth(samples.map((s) => s[k]), rel, abs); if (!r.ok) f.push(`${label} ${r.why}`); };
  g('heap', 0.35, 32 * 1048576, 'JS heap');
  g('listeners', 0.0, BUDGET.listenerGrowth, 'listener count');
  g('allChunks', 0.25, 64, 'chunk cache (all dimensions)');
  g('meshes', 0.25, 400, 'GPU mesh count');
  const hs = samples.map((s) => s.heap).filter((x) => x > 0);
  if (hs.length && Math.max(...hs) > BUDGET.heapMB * 1048576) f.push(`heap peak ${(Math.max(...hs) / 1048576) | 0} MB over ${BUDGET.heapMB} MB`);
  for (const s of samples) if (s.cap && s.chunks > s.cap * BUDGET.chunkCapSlack) { f.push(`live chunks ${s.chunks} over cap ${s.cap} x${BUDGET.chunkCapSlack}`); break; }
  const fp = samples.map((s) => s.frameP95).filter((x) => x > 0);
  if (fp.length && med(fp) > BUDGET.p95FrameMs) f.push(`median frame p95 ${med(fp).toFixed(0)} ms over ${BUDGET.p95FrameMs} ms`);
  if (meta.loadMs > BUDGET.loadMs) f.push(`load ${meta.loadMs} ms over ${BUDGET.loadMs} ms`);
  if (meta.errors) f.push(`${meta.errors} console errors`);
  return f;
}
export const sizeFail = (bytes) => (bytes > BUDGET.fileBytes ? `file ${bytes} B over ${BUDGET.fileBytes} B` : '');

async function check() {
  let pass = 0, caught = 0; const bad = [];
  const ok = (c, m) => { if (c) pass++; else bad.push(m); };
  const brk = (c, m) => { if (c) caught++; else bad.push('NOT CAUGHT: ' + m); };
  const N = 30, mk = (fn) => Array.from({ length: N }, (_, i) => Object.assign({ t: i, heap: 100e6, listeners: 50, chunks: 300, allChunks: 400, cap: 400, meshes: 1000, frameP95: 40 }, fn(i)));
  ok(judge(mk(() => ({}))).length === 0, 'flat series must pass');
  ok(judge(mk((i) => ({ heap: 100e6 + (i % 5) * 3e6, listeners: 50 + (i % 2) }))).length === 0, 'noisy bounded series must pass');
  ok(judge(mk((i) => ({ heap: i < 10 ? 50e6 + i * 5e6 : 100e6 }))).length === 0, 'warm-up then plateau must pass');
  brk(judge(mk((i) => ({ heap: 100e6 + i * 20e6 }))).some((x) => /heap/.test(x)), 'heap ramp');
  brk(judge(mk((i) => ({ listeners: 50 + i * 4 }))).some((x) => /listener/.test(x)), 'listener ramp');
  brk(judge(mk((i) => ({ allChunks: 400 + i * 30 }))).some((x) => /chunk cache/.test(x)), 'chunk cache ramp');
  brk(judge(mk((i) => ({ meshes: 1000 + i * 200 }))).some((x) => /mesh/.test(x)), 'mesh ramp');
  brk(judge(mk((i) => ({ chunks: 600 }))).some((x) => /over cap/.test(x)), 'resident set past cap');
  brk(judge(mk(() => ({ heap: 1000e6 }))).some((x) => /peak/.test(x)), 'heap peak');
  brk(judge(mk(() => ({ frameP95: 900 }))).some((x) => /frame/.test(x)), 'slow frames');
  brk(judge(mk(() => ({})), { loadMs: 999999 }).some((x) => /load/.test(x)), 'slow load');
  brk(judge(mk(() => ({})), { errors: 2 }).some((x) => /console/.test(x)), 'console errors');
  brk(sizeFail(BUDGET.fileBytes + 1) !== '', 'oversize file');
  const f = ROOT + 'dist/mclite.html';
  if (existsSync(f)) { const b = statSync(f).size; ok(sizeFail(b) === '', `dist/mclite.html ${b} B ${sizeFail(b)}`); }
  for (const b of bad) console.log('  FAIL ' + b);
  console.log(`soakbudget: ${pass} passed, ${caught} breaks caught${bad.length ? ', ' + bad.length + ' FAILED' : ''}`);
  process.exit(bad.length || caught < 10 ? 1 : 0);
}

async function run() {
  const { open, sleep } = await import('./cdp.mjs');
  const mi = process.argv.indexOf('--minutes'), MIN = mi > 0 ? Number(process.argv[mi + 1]) : 20;
  if (!process.env.MCLITE_PRESET) process.env.MCLITE_PRESET = 'medium';
  const t0 = Date.now();
  const page = await open(ROOT + 'dist/mclite.html', { port: 9433, width: 640, height: 360 });
  if (!page) { console.log('no chrome'); process.exit(1); }
  // listener census: wrap add/removeEventListener on every EventTarget before the page script runs
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(function(){var n=0,seen=new WeakMap();var a=EventTarget.prototype.addEventListener,r=EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener=function(t,l,o){var m=seen.get(this);if(!m){m=new Map();seen.set(this,m);}var cap=(o&&typeof o==='object'&&o.capture)||o===true,k=t+(cap?'c':'b');var s=m.get(k);if(!s){s=new Set();m.set(k,s);}if(l&&!s.has(l)){s.add(l);n++;}return a.apply(this,arguments);};
    EventTarget.prototype.removeEventListener=function(t,l,o){var m=seen.get(this);if(m){var cap=(o&&typeof o==='object'&&o.capture)||o===true,s=m.get(t+(cap?'c':'b'));if(s&&s.delete(l))n--;}return r.apply(this,arguments);};
    window.__listeners=function(){return n;};})();` }).catch(() => {});
  await page.send('Page.reload', {}).catch(() => {});
  await sleep(1800);
  await page.evaluate(() => { MCL.Main.play({ seed: '' }); return 1; });
  const ready = await page.waitFor(() => MCL.Main.ready === true, 90000);
  const loadMs = Date.now() - t0;
  const errors = []; page.onConsoleError && page.onConsoleError((e) => errors.push(e));
  await page.send('Runtime.evaluate', { expression: 'MCL.Settings.adaptive=false;MCL.Player.creative=true;MCL.Player.flying=true;MCL.Hud.showDebug=false;window.__ft=[];(function(){var G=MCL.Gfx,f=G.render,l=performance.now();G.render=function(){var n=performance.now();window.__ft.push(n-l);l=n;if(window.__ft.length>4000)window.__ft.shift();return f.apply(this,arguments);};})();' });
  const dims = ['overworld', 'the_nether', 'overworld', 'the_end'];
  const samples = []; const end = Date.now() + MIN * 60000; let k = 0;
  while (Date.now() < end) {
    k++;
    // walk: 10 s of continuous motion, a dimension change every 6th sample
    if (k % 6 === 0) await page.send('Runtime.evaluate', { expression: `MCL.World.setDimension('${dims[(k / 6) % dims.length | 0]}');MCL.Player.y=MCL.Column.height(Math.floor(MCL.Player.x),Math.floor(MCL.Player.z))+12;` });
    for (let j = 0; j < 5; j++) {
      await page.send('Runtime.evaluate', { expression: 'MCL.Player.x+=40;MCL.Player.z+=17;MCL.Player.y=MCL.Column.height(Math.floor(MCL.Player.x),Math.floor(MCL.Player.z))+12;MCL.Player.vy=0;' });
      await sleep(2000);
    }
    const s = await page.evaluate(() => {
      const W = MCL.World; let all = 0; for (const n in W.dims) all += W.dims[n].size; all += 0;
      const ft = window.__ft.slice().sort((a, b) => a - b); window.__ft.length = 0;
      return { heap: (performance.memory && performance.memory.usedJSHeapSize) || 0, listeners: window.__listeners ? window.__listeners() : -1,
        chunks: W.chunks.size, allChunks: all, cap: W.maxChunks, meshes: MCL.Gfx.meshes.size, dim: W.dimension,
        frameP95: ft.length ? ft[Math.floor(ft.length * 0.95)] : 0, frames: ft.length };
    });
    s.t = Math.round((Date.now() - t0) / 1000); samples.push(s);
    if (k % 6 === 0) console.log(`t+${s.t}s ${s.dim} heap ${(s.heap / 1048576) | 0}MB listeners ${s.listeners} chunks ${s.chunks}/${s.cap} all ${s.allChunks} meshes ${s.meshes} p95 ${s.frameP95.toFixed(0)}ms`);
  }
  const fails = judge(samples, { loadMs, errors: errors.length });
  if (!ready) fails.push('world never started');
  writeFileSync(ROOT + '.soak-data.json', JSON.stringify({ minutes: MIN, loadMs, fileBytes: statSync(ROOT + 'dist/mclite.html').size, samples, fails }, null, 1));
  console.log(`soak ${MIN} min: load ${loadMs} ms, ${samples.length} samples, ${fails.length ? 'FAIL: ' + fails.join('; ') : 'bounded'}`);
  process.exit(fails.length ? 1 : 0);
}
if (process.argv[2] === 'run') await run(); else await check();
