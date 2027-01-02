#!/usr/bin/env node
// phonemonstercheck.mjs - #14780/#14781: the Monster game is a full section of the phone app, and the app reads where the work really runs.
// Part 1 (node): monster.js (plan order, headline, sessions against the split, replies matched to his requests, briefs escaped), runs.js on the test mirror's run names and worker packs.
// Part 2 (headless Chromium against qa/serve.mjs): every tab of BOTH games opens with content and its own title; every link in each game's settings sheet opens a screen; a request in the
// Monster game is mailed to its manager. ANTI-VACUITY: every break below must be caught ("<n> breaks caught").
import { readFileSync, writeFileSync, mkdtempSync, rmSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { open, findChrome, sleep } from './cdp.mjs';
const P = fileURLToPath(new URL('./phone-web/', import.meta.url)), rd = (f) => readFileSync(join(P, f), 'utf8');
const SRC = { monster: rd('monster.js'), runs: rd('runs.js'), app: rd('app.js'), tabs: rd('tabs.js') };
const mod = (src, g = {}) => { const m = { exports: {} }; new Function('module', ...Object.keys(g), src)(m, ...Object.values(g)); return m.exports; };
function logic(S) {
  const f = [], ok = (c, m) => { if (!c) f.push(m); }, UI = mod(rd('ui.js')), Requests = mod(rd('requests.js')), M = mod(S.monster, { UI, Requests }), R = mod(S.runs), now = Date.parse('2026-12-25T10:00:00Z');
  const st = { done: ['01-foundation-core'], pass: '02-foundation-gpu', stage: 'critique' }, ps = M.plan(['10-slice-assets.md', '02-foundation-gpu.md', 'README.md', '01-foundation-core.md'], st);
  ok(ps.map((p) => `${p.n}${p.st}`).join() === '1done,2now,10later' && ps[0].title === 'Foundation core', `plan: in pass order with its state (got ${ps.map((p) => p.n + p.st)})`);
  ok(M.headline(ps, st, 'on') === 'Foundation gpu is in front of the critic' && /on hold/.test(M.headline(ps, st, 'off')) && /sign-off: slice/.test(M.headline(ps, { ...st, gate: 'SLICE' }, 'on')), 'headline: the stage, a switched-off brain, a waiting sign-off');
  ok(M.headline([], null, '') === 'The project could not be read' && /data\.blind && !live \? 'Running sessions cannot be read/.test(S.app), 'what cannot be read is never shown as nothing going on');
  const win = '2026-12-25T14:00:00Z', w = M.used([{ at: now - 1e6, stage: 'build', windowId: Date.parse(win) }, { at: now - 1e6, stage: 'commander', windowId: Date.parse(win) }, { at: now - 9 * 864e5, stage: 'build', windowId: 1 }], now, '2027-01-01T07:00:00Z', win);
  ok(w.week === 1 && w.window === 1, `used: only work sessions of this week and window count (got ${JSON.stringify(w)})`);
  const feed = [{ id: 5, from: 'dan', to: 'monster', text: 'BUG: sky is black', at: '2026-12-25T09:00:00Z' }, { id: 6, from: 'monster', to: 'dan', re: '5', text: 'On it.', at: '2026-12-25T09:05:00Z' }, { id: 7, from: 'dan', to: 'monster', text: 'just chatting', at: '2026-12-25T09:06:00Z' }];
  const a = M.asks([{ id: 4, kind: 'request', text: 'add fishing', at: 1 }], feed);
  ok(a.length === 2 && a[0].kind === 'bug' && a[0].reply === 'On it.' && !a[1].reply && M.asks([], feed, 'request').length === 0, 'asks: phone and bus merged, the reply matched by re:, plain chat left out');
  ok(M.brief('# T\nGate: X\n\n## Mission\n- <img onerror=1>\n') === '<h3>Mission</h3><ul><li>&lt;img onerror=1&gt;</li></ul>' && M.gateOf('# T\nGate: SLICE\n') === 'SLICE', 'brief: escaped, the gate line read and kept out');
  // the mirror's run names (tools/infra/mirror/*.yml)
  const role = (n, t) => R.roleOf({ name: n, display_title: t || n });
  ok(role('role-run', 'role-run commander') === 'commander' && role('role-run', 'role-run requests') === 'requests' && role('worker-pack', 'worker-pack p0 x2') === 'worker' && role('land') === 'land' && role('brain-tick') === 'tick' && role('ci-full', 'x') === 'full-suite' && role('ci-pilot', 'x') === 'pilot', 'runs on the test mirror are recognised');
  const mk = (id, n, t) => ({ id, created_at: new Date(now - t).toISOString(), body: `<!-- brain-run 9 worker #${n} model=claude-sonnet-5-6 -->\nT${n}` });
  const cs = R.expandPacks([{ id: 9, name: 'worker-pack', display_title: 'worker-pack p0 x2' }], [mk(1, 11, 9e5), mk(2, 12, 8e5), { id: 3, created_at: new Date(now - 1e5).toISOString(), body: 'to: log\nfrom: brain\n\nbrain: worker run ended (ok, 9 turns, pro) - done [#11]' }]);
  ok(cs.length === 1 && cs[0].mark.issue === 12 && R.cards(cs, [], [])[0].issue === 12, 'a worker pack shows each worker still at work, not the ones that ended');
  ok(/mirrorRuns\('in_progress'\)/.test(S.app) && /variables\/MIRROR_REPO/.test(S.app), 'the app reads the runs of the test mirror');
  ok(!/api\.github\.com\/repos\/\w/.test(S.app), 'the mirror is never named in the public app');
  return f;
}
async function browser(S, port) {
  const f = [], ok = (c, m) => { if (!c) f.push(m); }, d = mkdtempSync(join(tmpdir(), 'pmon-')), src = join(d, 'phone-web'), site = join(d, 'site');
  cpSync(P, src, { recursive: true }); for (const k of ['monster', 'runs', 'app', 'tabs']) writeFileSync(join(src, k + '.js'), S[k]);
  (await import(pathToFileURL(join(src, 'build.mjs')).href)).build(site);
  const { start } = await import('./phone-web/qa/serve.mjs'), { srv, origin } = await start(site);
  const page = await open(origin + '/index.html', { port, width: 390, height: 844, initScript: `localStorage.setItem('gh-token','t');localStorage.setItem('gh-api','${origin}');localStorage.setItem('gh-refresh-ms','600000');window.__posts=[];{const F=window.fetch;window.fetch=(u,o)=>{if(o&&o.method==='POST'&&/comments$/.test(u)){window.__posts.push(JSON.parse(o.body).body);return Promise.resolve(new Response('{"id":77}',{status:201}));}return F(u,o);};}` });
  try {
    if (!page) throw new Error('no browser page');
    await page.waitFor(() => document.querySelectorAll('#tabs a').length === 5, 8000);
    for (const [game, first, n] of [['mc', '#/', 5], ['mon', '#/m', 5]]) {
      await page.evaluate(`() => { location.hash = '${first}'; }`); await sleep(500);
      const tabs = await page.evaluate(() => [...document.querySelectorAll('#tabs a')].map((a) => a.getAttribute('href')));
      ok(tabs.length === n && tabs.every((h) => /^#\/m(\/|$)/.test(h) === (game === 'mon')), `${game}: five tabs of its own (got ${tabs})`);
      const seen = new Set();
      for (const h of tabs) {
        await page.evaluate(`() => { document.querySelector('#tabs a[href="${h}"]').click(); }`);
        const good = await page.waitFor(`() => location.hash === '${h}' && document.documentElement.dataset.space === '${game}' && document.querySelector('#tabs a.on') && document.querySelector('#tabs a.on').getAttribute('href') === '${h}' && document.getElementById('app').innerText.trim().length > 25 && !document.querySelector('.ui-skel, .ui-error')`, 6000);
        ok(good, `${game}: tab ${h} opens a screen with content`);
        const t = await page.evaluate(() => document.getElementById('app').innerText); ok(!seen.has(t), `${game}: tab ${h} still shows another tab's screen`); seen.add(t);
      }
      const links = await page.evaluate(() => { document.getElementById('gear').click(); const l = [...document.querySelectorAll('.ui-sheet a')].map((a) => a.getAttribute('href')); return l; }); await sleep(200);
      ok(links.length === 5, `${game}: the settings sheet has its five links (got ${links.length})`);
      for (const h of links) {
        await page.evaluate(() => { if (!document.querySelector('.ui-sheet')) document.getElementById('gear').click(); }); await sleep(150);
        await page.evaluate(`() => { document.querySelector('.ui-sheet a[href="${h}"]').click(); }`);
        ok(await page.waitFor(`() => location.hash === '${h}' && !document.querySelector('.ui-sheet') && document.documentElement.dataset.space === '${game}' && document.getElementById('ttl').textContent.length > 3`, 4000), `${game}: settings link ${h} opens its screen and stays in its game`);
      }
      await page.evaluate(() => { document.getElementById('rf').click(); }); ok(await page.waitFor(() => /Up to date/.test(document.body.innerText), 6000), `${game}: Refresh answers`);
    }
    await page.evaluate(() => { location.hash = '#/m/plan'; }); await page.waitFor(() => document.querySelectorAll('a.pass').length > 5, 5000); await page.evaluate(() => { document.querySelector('a.pass[href="#/m/plan/7"]').click(); });
    ok(await page.waitFor(() => /needs your sign-off/.test(document.body.innerText) && /Composition/.test(document.body.innerText), 5000), 'a pass opens its brief and says it needs his sign-off');
    await page.evaluate(() => { location.hash = '#/m/asks'; }); await page.waitFor(() => document.getElementById('mt'), 5000); await sleep(300);
    await page.evaluate(() => { const t = document.getElementById('mt'); t.value = 'add fishing'; t.dispatchEvent(new Event('input')); document.getElementById('msend').click(); });
    ok(await page.waitFor(() => /add fishing/.test((document.querySelector('.rq') || {}).innerText || ''), 4000), 'a Monster request appears in its list');
    ok((await page.evaluate(() => window.__posts)).includes('to: monster\nfrom: dan\ntype: reply\n\nREQUEST: add fishing'), 'and is mailed to its manager');
    ok(page.problems.filter((x) => !/404/.test(x)).length === 0, `no console errors (${page.problems.filter((x) => !/404/.test(x)).slice(0, 2).join(' | ')})`);
  } catch (e) { f.push('threw: ' + e.message); }
  if (page) await page.close(); srv.closeAllConnections(); srv.close(); rmSync(d, { recursive: true, force: true }); return f;
}
const chrome = !!findChrome(), fails = logic(SRC); if (chrome) fails.push(...await browser(SRC, 9481)); else console.log('SKIP browser part: no Chromium');
const rep = (k, a, b) => () => { if (!SRC[k].includes(a)) throw new Error(`no such text in ${k}: ${a}`); return { ...SRC, [k]: SRC[k].split(a).join(b) }; };
const BREAKS = [
  ['passes out of order', rep('monster', '.sort((a, b) => a.n - b.n)', '')], ['the manager\'s looks count as sessions', rep('monster', "x.stage !== 'commander'), from", 'true), from')],
  ['a reply lands on no request', rep('monster', 'by.has(String(m.re))) Object', 'false) Object')], ['a brief is not escaped', rep('monster', '<li>${Requests.md(l.slice(2))}</li>', '<li>${l.slice(2)}</li>')],
  ['not readable reads as idle', rep('app', "data.blind && !live ? 'Running sessions cannot be read right now' : ", '')],
  ['mirror roles unknown', rep('runs', '/^role-run (', '/^xrole-run (')], ['ended pack workers stay', rep('runs', 'const live = mine.filter((x) => !cm.some(', 'const live = mine.filter((x) => true || !cm.some(')], ['the mirror is not read', rep('app', "mirrorRuns('in_progress')", '[]')],
];
const BB = [
  ['the settings links go nowhere', rep('app', 's.close(true); location.replace', 's.close(); location.replace')], ['Monster shares the other game\'s bar', rep('app', "space === 'mon' ? Tabs.MON : Tabs.REG", 'Tabs.REG')],
  ['a Monster screen is empty', rep('monster', "here === 'm-work' ? workView()", "here === 'm-workx' ? workView()")], ['requests go to the wrong manager', rep('monster', "Home.compose('monster', `${kind", "Home.compose('commander', `${kind")],
];
let caught = 0, ran = 0;
for (const [n, mk] of BREAKS) { ran++; let r; try { r = logic(mk()); } catch (e) { if (/no such text/.test(e.message)) { fails.push(`break "${n}": ${e.message}`); continue; } r = [e.message]; } if (r.length) caught++; else fails.push(`break NOT caught: ${n}`); }
if (chrome) for (const [i, [n, mk]] of BB.entries()) { ran++; let S; try { S = mk(); } catch (e) { fails.push(`break "${n}": ${e.message}`); continue; } if ((await browser(S, 9482 + i)).length) caught++; else fails.push(`break NOT caught: ${n}`); }
for (const x of fails) console.log('FAIL  ' + x);
console.log(`phonemonstercheck: ${caught} breaks caught (of ${ran})`);
process.exit(fails.length ? 1 : 0);
