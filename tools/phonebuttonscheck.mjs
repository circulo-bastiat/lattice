#!/usr/bin/env node
// phonebuttonscheck.mjs - #14766: taps in the phone app must land somewhere. The real app in headless Chromium against a mocked GitHub:
// each settings-sheet link opens its screen, Home shows the plan split,
// and the Mobs tab shows the results from branch `proof`. ANTI-VACUITY: every break below must be caught ("<n> breaks caught").
import http from 'node:http';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { open, findChrome, sleep } from './cdp.mjs';
const P = fileURLToPath(new URL('./phone-web/', import.meta.url)), app = readFileSync(join(P, 'app.js'), 'utf8');
const DIMS = ['model', 'texture', 'animation', 'drops', 'spawn', 'lockstep', 'goals', 'hitbox', 'step', 'damage'];
const PROOF = { roster: 1, proven: 1, rows: { chicken: Object.fromEntries(DIMS.map((d) => [d, 'green'])) } };
// #14946: the split card ends at Home.SPLIT.until, so the page's clock is pinned before it; on the real clock the card break stops being catchable.
const CLOCK = Date.parse('2026-12-30T12:00:00Z');
async function run(appSrc, port) {
  const d = mkdtempSync(join(tmpdir(), 'pbc-')), mod = join(d, 'mod'), site = join(d, 'site'), f = [], ok = (c, m) => { if (!c) f.push(m); };
  cpSync(P, mod, { recursive: true }); writeFileSync(join(mod, 'app.js'), appSrc);
  (await import(pathToFileURL(join(mod, 'build.mjs')).href)).build(site);
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname, json = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (!p.startsWith('/repos/')) { const file = join(site, p === '/' ? 'index.html' : p.slice(1)); if (!existsSync(file)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[extname(file)] || 'text/plain' }); return res.end(readFileSync(file)); }
    if (p.endsWith('/contents/matrix.json') && u.searchParams.get('ref') === 'proof') return json(200, { content: Buffer.from(JSON.stringify(PROOF)).toString('base64') });
    if (p.endsWith('/actions/runs')) return json(200, { workflow_runs: [] });
    if (/\/(comments|issues|pulls)$/.test(p)) return json(200, []);
    json(404, { message: 'not mocked' });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const origin = `http://127.0.0.1:${srv.address().port}`;
  const page = await open(origin + '/index.html', { port, width: 390, height: 844, initScript: `{const r=Date.now,t0=r();Date.now=()=>${CLOCK}+r()-t0;}localStorage.setItem('gh-token','t');localStorage.setItem('gh-api','${origin}');` });
  try {
    if (!page) throw new Error('no browser page');
    ok(await page.waitFor(() => !!document.getElementById('gear'), 8000), 'home screen with the gear');
    ok(await page.evaluate(() => document.querySelectorAll('[data-project]').length === Projects.LIST.length), 'the app opens on the project list');
    await page.evaluate(() => { location.hash = '#/mc'; }); await sleep(800);
    ok(await page.evaluate(() => /about 40 sessions/.test((document.getElementById('split') || {}).innerText || '')), 'Home shows the plan split');
    for (const h of ['#/controls', '#/bus', '#/inbox', '#/questions', '#/settings']) {
      await page.evaluate(() => { location.hash = '#/mc'; }); await sleep(300);
      await page.waitFor(() => !!document.getElementById('gear'), 5000);
      await page.evaluate(() => document.getElementById('gear').click()); await sleep(200);
      await page.evaluate(`() => document.querySelector('.ui-sheet a[href="${h}"]').click()`); await sleep(500);
      const r = await page.evaluate(() => ({ h: location.hash, sheet: !!document.querySelector('.ui-sheet'), title: (document.getElementById('ttl') || {}).textContent || '' }));
      ok(r.h === h && !r.sheet && r.title, `settings link ${h} opens its screen (got ${JSON.stringify(r)})`);
    }
    await page.evaluate(() => { location.hash = '#/mobs'; });
    ok(await page.waitFor(() => /10 of 11/.test(document.getElementById('app').innerText), 5000), 'the Mobs tab shows the proof-branch results (10 of 11)');
  } catch (e) { f.push('threw: ' + e.message); }
  if (page) await page.close();
  srv.closeAllConnections(); srv.close(); rmSync(d, { recursive: true, force: true });
  return f;
}
if (!findChrome()) { console.log('phonebuttonscheck: SKIPPED (no Chromium)'); process.exit(0); }
const base = await run(app, 9461);
if (base.length) { console.log(base.map((x) => '  ✗ ' + x).join('\n')); console.log(`phonebuttonscheck: FAILED (${base.length})`); process.exit(1); }
const BREAKS = [
  ['the sheet undoes the link again', 's.close(true); location.replace', 's.close(); location.replace'],
  ['Mobs reads the stale committed file', 'contents/matrix.json?ref=proof', 'contents/tools/mobproof/matrix.json'],
  ['the split card is gone', '${splitHtml(now)}', ''],
];
let caught = 0; const bad = [];
for (const [i, [name, a, b]] of BREAKS.entries()) {
  if (!app.includes(a)) { bad.push(`${name}: no such text`); continue; }
  if ((await run(app.replace(a, b), 9462 + i)).length) { caught++; console.log('   ✓ ' + name); } else bad.push(`${name}: not caught`);
}
if (bad.length) console.log(bad.map((x) => '  ✗ ' + x).join('\n'));
console.log(`phonebuttonscheck: ${caught} breaks caught (of ${BREAKS.length})${bad.length ? ' - FAILED' : ''}`);
process.exit(bad.length ? 1 : 0);
