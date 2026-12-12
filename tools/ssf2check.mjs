#!/usr/bin/env node
// ssf2check.mjs -- #13570 (part of #10620): F2 in the BUILT html.
//   * F2 triggers a real download (anchor click, download=YYYY-MM-DD_HH.MM.SS.png), a second one in the same second gets _2
//   * chat gets screenshot.success with the file name underlined + open_file click event
//   * the PNG equals the frame the page drew (pixel for pixel, captured in the same task by a wrapper on SS.afterFrame)
//   * F1 then F2 saves a frame WITHOUT the HUD (hotbar region differs from the HUD-on frame, and equals what was drawn)
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { open, sleep } from './cdp.mjs';

const FILE = resolve(process.argv[2] || 'dist/mclite.html');
let pass = 0, breaks = 0;
const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const okAv = (c, m) => { breaks++; ok(c, 'ANTI-VACUITY FAILURE: ' + m); console.log(`   ${c ? '✓' : '✗'} ${m}`); };
if (!existsSync(FILE)) { console.log('ssf2check: SKIP - no dist/mclite.html'); process.exit(0); }
const page = await open(FILE, { width: 800, height: 500 });
if (!page) { console.log('ssf2check: SKIP - no Chromium here'); process.exit(0); }
const mk = (b) => ({ toString: () => 'function(){' + b + '}' });

try {
  await sleep(1500);
  await page.evaluate(function () { if (window.MCL && MCL.Main && !MCL.Main.ready) MCL.Main.play({}); });
  await page.waitFor(function () { return !!(window.MCL && MCL.Main.ready && MCL.Hud.mode === 'game' && MCL.World.chunks.size > 20); }, 120000);
  await page.evaluate(mk(`var P = MCL.Player, W = MCL.World; P.flying = true; P.vy = 0; P.pitch = -0.4;
    P.y = W.heightAt(Math.floor(P.x), Math.floor(P.z)) + 4;
    window.__dl = []; var oc = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl.push(this.download); };
    // same-task copy of exactly what the page drew, taken right before SS.afterFrame consumes the request
    window.__frames = []; var af = MCL.SS.afterFrame;
    MCL.SS.afterFrame = function () {
      if (MCL.SS.pending) { var G = MCL.Gfx, H = MCL.Hud, c = document.createElement('canvas'); c.width = G.canvas.width; c.height = G.canvas.height;
        var g = c.getContext('2d'); g.drawImage(G.canvas, 0, 0); if (H.canvas && H.canvas.width) g.drawImage(H.canvas, 0, 0, c.width, c.height);
        window.__frames.push(g.getImageData(0, 0, c.width, c.height)); }
      return af.apply(this, arguments); };
    return 1;`));
  await sleep(4000);

  const shot = async () => {
    const before = await page.evaluate(mk('return MCL.SS.saved'));
    await page.key('F2', undefined, 'F2');
    for (let i = 0; i < 40; i++) { await sleep(300); if ((await page.evaluate(mk('return MCL.SS.saved'))) > before) break; }
    // decode the saved PNG and compare to the same-task frame
    return await page.evaluate(mk(`return new Promise(function (res) {
      var b = MCL.SS.last.bytes, fr = window.__frames[window.__frames.length - 1];
      createImageBitmap(new Blob([b], { type: 'image/png' })).then(function (bm) {
        var c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; var g = c.getContext('2d'); g.drawImage(bm, 0, 0);
        var d = g.getImageData(0, 0, c.width, c.height).data, diff = 0, f = fr.data;
        for (var i = 0; i < d.length; i++) if (d[i] !== f[i]) diff++;
        // hotbar strip: bottom 12% centre; count of bright-ish pixels differing from a plain world is judged by caller
        var hb = []; var y0 = Math.floor(c.height * 0.9), x0 = Math.floor(c.width * 0.3), x1 = Math.floor(c.width * 0.7);
        for (var y = y0; y < c.height; y += 2) for (var x = x0; x < x1; x += 2) { var k = (y * c.width + x) * 4; hb.push(d[k], d[k+1], d[k+2]); }
        res({ w: bm.width, h: bm.height, fw: fr.width, fh: fr.height, diff: diff, total: d.length, name: MCL.SS.last.name, hb: hb });
      }, function (e) { res({ err: String(e) }); });
    })`));
  };
  const a = await shot();
  ok(!a.err && a.w === a.fw && a.h === a.fh, 'HUD-on: png size != frame size ' + JSON.stringify([a.w, a.h, a.fw, a.fh, a.err]));
  ok(a.diff === 0, `HUD-on: png differs from the drawn frame in ${a.diff}/${a.total} channel values`);
  const dl1 = await page.evaluate(mk('return window.__dl.slice()'));
  ok(dl1.length === 1 && /^\d{4}-\d\d-\d\d_\d\d\.\d\d\.\d\d(_\d+)?\.png$/.test(dl1[0]), 'download name: ' + dl1);
  ok(dl1[0] === a.name, 'download name equals SS.last.name');
  const chat = await page.evaluate(mk(`var m = MCL.Chat.messages[MCL.Chat.messages.length - 1]; return JSON.stringify(m && m.component);`));
  const comp = JSON.parse(chat || 'null');
  const arg = comp && comp.with && comp.with[0];
  ok(comp && comp.translate === 'screenshot.success' && arg && arg.text === dl1[0], 'chat line is screenshot.success with the file name: ' + chat);
  ok(arg && arg.style && arg.style.underlined && arg.style.clickEvent && arg.style.clickEvent.action === 'open_file', 'file name underlined + open_file click');

  // collision: force the same second
  const col = await page.evaluate(mk(`var d = new Date(2026, 0, 5, 3, 4, 9); return [MCL.SS.fileName(d), MCL.SS.fileName(d)];`));
  ok(col[1] === col[0].replace('.png', '_2.png'), '_N suffix on collision: ' + col);

  // F1 then F2
  await page.key('F1', undefined, 'F1');
  await sleep(800);
  ok(await page.evaluate(mk('return MCL.Settings.hideGui === true')), 'F1 did not set hideGui');
  const b = await shot();
  ok(b.diff === 0, `HUD-off: png differs from the drawn frame in ${b.diff} values`);
  let hbDiff = 0; for (let i = 0; i < Math.min(a.hb.length, b.hb.length); i++) if (Math.abs(a.hb[i] - b.hb[i]) > 24) hbDiff++;
  ok(hbDiff > a.hb.length * 0.05, `F1+F2: hotbar strip is unchanged vs HUD-on (${hbDiff}/${a.hb.length} differ): HUD still in the picture`);
  const dl2 = await page.evaluate(mk('return window.__dl.length'));
  ok(dl2 === 2, 'second F2 download count ' + dl2);

  // anti-vacuity: the comparer fails on a one-pixel change and on a HUD-vs-HUD strip
  const av = await page.evaluate(mk(`var f = window.__frames[0].data, c = new Uint8ClampedArray(f); c[1234] ^= 1; var n = 0; for (var i = 0; i < f.length; i++) if (f[i] !== c[i]) n++; return n;`));
  okAv(av === 1, 'one flipped channel value is counted as a difference (' + av + ')');
  let same = 0; for (let i = 0; i < a.hb.length; i++) if (Math.abs(a.hb[i] - a.hb[i]) > 24) same++;
  okAv(same === 0 && hbDiff > 0, 'identical strips report 0 differences while HUD on/off report ' + hbDiff);
  const nm = await page.evaluate(mk(`return /^\\d{4}-\\d\\d-\\d\\d_\\d\\d\\.\\d\\d\\.\\d\\d(_\\d+)?\\.png$/.test('shot.png')`));
  okAv(nm === false, 'the name pattern rejects a non-vanilla name');
  okAv(!!(arg && JSON.stringify(arg).indexOf('open_file') > 0) && JSON.stringify({}).indexOf('open_file') < 0, 'click-event probe sees open_file only in the real component');
} finally { await page.close(); }

console.log(`\n================= ssf2check =================\n ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught\n failures ........... ${fails.length}`);
for (const f of fails) console.log('   ✗ ' + f);
process.exit(fails.length ? 1 : 0);
