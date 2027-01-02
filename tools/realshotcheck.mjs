#!/usr/bin/env node
// realshotcheck.mjs -- #14818: screenshot the REAL 1.18.2 client and dist/mclite.html (both 854x480, GUI scale 2) and compare
// the menus, in-game screens and controlled mob scenes (tools/realmc/mobs.mjs) pixel by pixel. A screen's score is the % of compared pixels with any channel off by more than TOL. The accepted
// score per screen is tools/realshot-baseline.json: a screen that gets WORSE fails, a better one is reported so the number can
// be lowered (node tools/realshotcheck.mjs --rebaseline). Side-by-side pictures (real | ours | diff): .infra/realshot/.
// SKIPs without java, Xvfb, Chromium or a reachable Mojang download. Mojang's assets stay in .mcdata/client (gitignored).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { open, findChrome, sleep, startWorld } from './cdp.mjs';
import { MOBS, SEED, SETUP, PLATFORM, CLEAR, summon, MOB_RECTS, TO_CREATE, CREATE } from './realmc/mobs.mjs';
import { decodePng, toRgba } from './pngdec.mjs';
import { encodePng } from './png.mjs';
import { shootReal, W, H } from './realmc/shoot.mjs';

const TOL = 8, SLACK = 0.5, MOB_SLACK = 3;   // NoAI mobs still sway their arms; our horse coat is rolled each run
// #14874: the preset is auto-detected from a timing probe, so the scores depended on the host. Pin it.
process.env.MCLITE_PRESET = process.env.REALSHOT_PRESET || 'high';
const ROOT = resolve(new URL('..', import.meta.url).pathname);
const OUT = resolve(ROOT, '.infra/realshot');
const BASE = resolve(ROOT, 'tools/realshot-baseline.json');
// The title screen sits on a turning panorama with a random splash: only its buttons are compared.
const TITLE_RECTS = [[226, 216, 400, 40], [226, 264, 400, 40], [226, 312, 400, 40], [178, 384, 40, 40], [226, 384, 196, 40], [430, 384, 196, 40], [634, 384, 40, 40]];
// real: clicks from the title screen (window pixels) and keys that lead back; ours: the Options screen name to show.
const OPT = [323, 404];
const SCREENS = [
  { name: 'title', clicks: [], rects: TITLE_RECTS },
  { name: 'options', clicks: [OPT], after: ['ESCAPE'], screen: 'options' },
  { name: 'video', clicks: [OPT, [265, 232]], after: ['ESCAPE', 'ESCAPE'], screen: 'video' },
  { name: 'controls', clicks: [OPT, [585, 232]], after: ['ESCAPE', 'ESCAPE'], screen: 'controls' },
  { name: 'language', clicks: [OPT, [265, 280]], after: ['ESCAPE', 'ESCAPE'], screen: 'language' },
  { name: 'accessibility', clicks: [OPT, [585, 328]], after: ['ESCAPE', 'ESCAPE'], screen: 'accessibility' },
];

// #14824: a second client run makes a world (seed of the sign-off packet) and shoots the create/select world and in-game screens
// and one controlled scene per mob of the packet. `empty` is the bare platform: a mob picture must differ from it in BOTH games.
const chat = list => list.map(c => ['chat', c]);
const WORLD = [
  { name: 'createworld', do: TO_CREATE },
  { do: [...CREATE, ['until', 'joined the game'], ['wait', 30000], ...chat(SETUP), ['wait', 15000], ...chat(PLATFORM), ['wait', 5000], ['chat', CLEAR], ['wait', 5000]] },
  { name: 'empty', do: [['key', 'F1'], ['wait', 2000]] },
  ...MOBS.map(m => ({ name: 'mob-' + m, do: [['key', 'F1'], ['chat', CLEAR], ['wait', 3000], ['chat', CLEAR], ['wait', 3000], ['chat', summon(m)], ['wait', 5000], ['key', 'F1'], ['wait', 3000]] })),
  { name: 'pause', do: [['key', 'F1'], ['chat', CLEAR], ['chat', '/clear'], ['wait', 12000], ['key', 'ESCAPE'], ['wait', 2000]], after: ['ESCAPE'] },
  { name: 'inventory', do: [['key', 'E'], ['wait', 2000]], after: ['ESCAPE'] },
  { name: 'selectworld', do: [['key', 'ESCAPE'], ['wait', 1500], ['click', 427, 348], ['wait', 8000], ['click', 427, 236], ['wait', 3000]] },
];
// the list entry carries a date and a thumbnail, so only the header and the buttons of Select World are compared
const RECTS = { selectworld: [[0, 0, 854, 96], [0, 356, 854, 124]] };
for (const m of MOBS) RECTS['mob-' + m] = MOB_RECTS;
RECTS.empty = MOB_RECTS;

const skip = why => { console.log('SKIP  realshotcheck: ' + why); process.exit(0); };
for (const [c, a] of [['java', ['-version']], ['Xvfb', ['-help']]]) {
  try { execFileSync(c, a, { stdio: 'ignore' }); } catch (e) { if (e.code === 'ENOENT') skip('no ' + c); }
}
if (!findChrome()) skip('no Chromium');
const jv = /version "(\d+)/.exec(spawnSync('java', ['-version'], { encoding: 'utf8' }).stderr || '');
if (!jv || +jv[1] < 17) skip('the 1.18.2 client needs Java 17+');
const load = p => toRgba(decodePng(readFileSync(p)));
const rgba = i => i.data || i;

/** % of compared pixels that differ; also paints them red into `mark` when given. */
function score(a, b, rects, mark) {
  let n = 0, bad = 0;
  for (const [x0, y0, w, h] of rects || [[0, 0, W, H]]) for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const i = (y * W + x) * 4; n++;
    if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > TOL) { bad++; if (mark) mark.set([255, 0, 0, 255], i); }
  }
  if (!n) throw new Error('nothing compared');
  return +(100 * bad / n).toFixed(2);
}
const judge = (got, base) => Object.keys(got).filter(k => !(k in base) || got[k] > base[k] + (k.startsWith('mob-') ? MOB_SLACK : SLACK))
  .map(k => k + ': ' + got[k] + '% of pixels differ, accepted ' + (base[k] ?? 'nothing'));

async function shootOurs() {
  const page = await open(resolve(ROOT, 'dist/mclite.html'), { port: 9471, width: W, height: H });
  const out = {};
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await sleep(4000);
    await page.evaluate(new Function(`const H = MCL.Hud; MCL.Settings.guiScale = 2; H.resize(${W}, ${H}, 1);`));
    // Video Settings shows the machine's own values (auto-detected preset): pin them to the real client's defaults
    await page.evaluate(new Function('const S = MCL.Settings; S.setRenderDistance(12); S.setSimDistance(12); S.ao = S.smoothLighting = S.fancyLeaves = S.crossModels = true; S.vsync = false;'));
    for (const s of SCREENS) {
      if (s.screen) await page.evaluate(new Function(`MCL.Hud.titleView = 'options'; MCL.Options.open(${JSON.stringify(s.screen)});`));
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
      await sleep(800);
      out[s.name] = resolve(OUT, s.name + '.ours.png');
      writeFileSync(out[s.name], Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    }
  } finally { await page.close(); }
  return out;
}

async function shootOursWorld() {
  const page = await open(resolve(ROOT, 'dist/mclite.html'), { port: 9472, width: W, height: H });
  const out = {};
  let view = '';
  const size = () => page.evaluate(new Function(`MCL.Settings.guiScale = 2; MCL.Hud.resize(${W}, ${H}, 1);`));
  const run = async c => { await page.evaluate(new Function('MCL.Commands.run(' + JSON.stringify(c) + ', MCL.Player, { name: "Player", level: 4 });')); await sleep(400); };
  const js = async (code, ms = 800) => { await page.evaluate(new Function(code)); await sleep(ms); };
  const shot = async name => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 }); await sleep(800);
    if (view) await js(view);   // after the mouse move: under pointer lock it turns the camera
    out[name] = resolve(OUT, name + '.ours.png');
    writeFileSync(out[name], Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  };
  const click = async id => {
    await page.waitFor(new Function('return MCL.Hud.hit.some(q => q.id === ' + JSON.stringify(id) + ')'), 15000);
    const r = await page.evaluate(new Function('const h = MCL.Hud.hit.find(q => q.id === ' + JSON.stringify(id) + '); return { x: h.x + h.w / 2, y: h.y + h.h / 2 };'));
    await page.click(r.x, r.y); await sleep(600);
  };
  const title = () => page.waitFor(() => window.MCL && MCL.Hud && MCL.Hud.mode === 'title' && MCL.Hud.hit.length > 0, 60000);
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await title(); await size();
    await click('singleplayer'); await click('create'); await shot('createworld');
    await page.send('Page.reload'); await sleep(2000);
    if (!(await startWorld(page, { seed: SEED }))) throw new Error('MC-Lite: no world');
    await size();
    await page.click(W / 2, H / 2); await sleep(500);   // pointer lock, or the 'Click to resume' plate is in the picture
    await js('MCL.Settings.renderDistance = 4; MCL.Settings.cloudRenderMode = 0; MCL.Settings.hideGui = true;', 1000);
    for (const c of SETUP) await run(c);
    await sleep(8000);
    for (const c of PLATFORM) await run(c);
    await sleep(3000);
    // #14824: our /tp takes these angles unconverted (filed), so the camera is set to the real client's view by hand: facing +Z, 10 down
    view = 'MCL.Player.yaw = Math.PI; MCL.Player.pitch = -10 * Math.PI / 180;';
    await sleep(3000);
    await run(CLEAR); await sleep(3000);
    await shot('empty');
    for (const m of MOBS) { await run(CLEAR); await sleep(1500); await run(CLEAR); await sleep(2000); await run(summon(m)); await sleep(3000); await shot('mob-' + m); }
    await run(CLEAR); await sleep(2000);
    await run('/clear'); await sleep(12000);   // empty hotbar, chat faded
    await js("MCL.Settings.hideGui = false; MCL.Options.open('pause'); MCL.Hud.open('pause');", 1500); await shot('pause');
    await js("MCL.Hud.close(); MCL.Hud.open('creative');", 1500); await shot('inventory');
    await js('MCL.Hud.close();', 3000);
    await page.send('Page.reload'); await sleep(2000);
    await title(); await size(); await click('singleplayer'); await shot('selectworld');
  } finally { await page.close(); }
  return out;
}

mkdirSync(OUT, { recursive: true });
let real;
try {
  real = await shootReal(SCREENS, OUT);
  Object.assign(real, await shootReal(WORLD, resolve(OUT, 'world'), ['renderDistance:4', 'renderClouds:false']));
}
catch (e) { if (e.message === 'fetch failed' || e.name === 'TimeoutError') skip('cannot download the client: ' + e.message); throw e; }
const ours = Object.assign(await shootOurs(), await shootOursWorld());
const log = readFileSync(resolve(OUT, 'world/client.log'), 'utf8');
const got = {}, img = {};
const ALL = [...SCREENS, ...WORLD.filter(s => s.name).map(s => ({ name: s.name, rects: RECTS[s.name] }))];
for (const s of ALL) {
  const a = rgba(load(real[s.name])), b = rgba(load(ours[s.name])), d = Uint8Array.from(a, (v, i) => i % 4 === 3 ? 255 : v >> 2);
  got[s.name] = score(a, b, s.rects, d);
  img[s.name] = [a, b];
  const side = new Uint8Array(W * 3 * H * 4);
  [a, b, d].forEach((p, k) => { for (let y = 0; y < H; y++) side.set(p.subarray(y * W * 4, (y + 1) * W * 4), (y * W * 3 + k * W) * 4); });
  writeFileSync(resolve(OUT, s.name + '.png'), encodePng(W * 3, H, side, { palette: false }));
  console.log(s.name.padEnd(14) + got[s.name] + '% differ   .infra/realshot/' + s.name + '.png');
}
if (process.argv.includes('--rebaseline') || !existsSync(BASE)) {
  if (!process.argv.includes('--rebaseline')) { console.log('FAIL: no baseline'); process.exit(1); }
  writeFileSync(BASE, JSON.stringify(got, null, 1) + '\n');
}
const base = JSON.parse(readFileSync(BASE, 'utf8'));
delete got.empty;   // the control picture, not a scored screen
const fails = judge(got, base);
// every controlled scene must really hold its mob, in both games
const shows = (empty, pic) => score(empty, pic, MOB_RECTS) > 1;
for (const m of MOBS) {
  if (!new RegExp('Summoned new ' + m, 'i').test(log)) fails.push('real client never summoned ' + m);
  ['real', 'MC-Lite'].forEach((who, k) => { if (!shows(img.empty[k], img['mob-' + m][k])) fails.push(who + ' picture of ' + m + ' looks like the empty platform'); });
}
// anti-vacuity: a real picture against itself is 0; damaged copies of it must score above it and trip the ratchet.
const [a] = img.options;
if (score(a, a) !== 0) fails.push('a picture differs from itself');
const shifted = Uint8Array.from(a, (v, i) => a[(i + 8) % a.length]);
const boxed = a.slice(); for (let y = 200; y < 280; y++) boxed.fill(255, (y * W + 200) * 4, (y * W + 600) * 4);
const breaks = [['shifted 2px', shifted], ['painted box', boxed], ['wrong screen', img.video[0]], ['black frame', new Uint8Array(a.length)]];
let caught = 0;
for (const [n, p] of breaks) if (judge({ options: score(a, p) }, { options: 0 }).length) caught++; else console.log('missed: ' + n);
if (judge({ nosuch: 0 }, base).length) caught++; else console.log('missed: screen without a baseline');
if (!shows(img.empty[0], img.empty[0].slice())) caught++; else console.log('missed: mob scene with no mob');
if (judge({ 'mob-cow': score(img['mob-cow'][0], img.empty[0], MOB_RECTS) }, { 'mob-cow': 0 }).length) caught++; else console.log('missed: mob gone from the scene');
if (caught !== breaks.length + 3) fails.push('anti-vacuity');
for (const f of fails) console.log('FAIL: ' + f);
console.log((Object.keys(got).length + MOBS.length * 3) + ' assertions, ' + fails.length + ' failures, ' + caught + ' breaks caught');
process.exit(fails.length ? 1 : 0);
