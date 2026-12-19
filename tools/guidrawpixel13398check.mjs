#!/usr/bin/env node
// guidrawpixel13398check.mjs -- #13398: the first FRAME of each ported HUD screen, measured as pixels on a real 2D canvas (real engine in Chromium).
// Each screen is opened through its real open function, drawn once through H.draw's per-screen routine, and must (1) not throw, (2) paint
// many distinct colours (vanilla texture + bitmap font, not a flat panel), (3) not be dominated by one flat colour.
// Anti-vacuity: with Gui.blit and Gui.text stubbed out every screen must read as nearly flat, so the same assertions fail.
//   MCLITE_PRESET=medium node tools/guidrawpixel13398check.mjs [dist/mclite.html]
import { open, sleep } from './cdp.mjs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const FILE = args[0] ? (args[0].startsWith('/') ? args[0] : ROOT + args[0]) : ROOT + 'dist/mclite.html';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) { pass++; console.log('ok    ' + m); } else { fails.push(m); console.log('FAIL  ' + m); } return c; };
const page = await open(FILE, { port: 9448, width: 960, height: 540 });
if (!page) { console.log('SKIP  guidrawpixel13398check: no Chromium found'); process.exit(0); }
// [label, open expression (run in page; must make H.screen the screen), draw function]
const SCREENS = [
  ['inventory', "H.open('inventory'); return H.screen === 'inventory'", 'drawInventory'],
  ['pause', "H.open('pause'); return H.screen === 'pause'", 'drawPause'],
  ['loom', 'return H.openLoom() === true', 'drawLoom'],
  ['cartography', 'return H.openCartography() === true', 'drawCartography'],
  ['smithing', 'return H.openSmithing() === true', 'drawSmithing'],
  ['chest', "MCL.BlockEntities.create(P.x | 0, (P.y | 0) + 40, P.z | 0, 'chest'); return H.openChest(P.x | 0, (P.y | 0) + 40, P.z | 0) !== false", 'drawChest'],
  ['furnace', "MCL.BlockEntities.create(P.x | 0, (P.y | 0) + 40, P.z | 0, 'furnace'); return H.openFurnace(P.x | 0, (P.y | 0) + 40, P.z | 0) !== false", 'drawFurnace'],
  ['anvil', "var ay = (P.y | 0) + 40; MCL.World.setBlock(P.x | 0, ay, P.z | 0, MCL.Reg.realFirst[MCL.Reg.names.indexOf('anvil')]); return H.openAnvil(P.x | 0, ay, P.z | 0) !== false", 'drawAnvil'],
  ['grindstone', 'return H.openGrindstone(P.x | 0, P.y | 0, P.z | 0) !== false', 'drawGrindstone'],
  ['stonecutter', 'return H.openStonecutter(P.x | 0, P.y | 0, P.z | 0) !== false', 'drawStonecutter'],
  ['hopper', "MCL.BlockEntities.create(P.x | 0, (P.y | 0) + 40, P.z | 0, 'hopper'); return H.openHopper(P.x | 0, (P.y | 0) + 40, P.z | 0) !== false", 'drawHopper'],
  ['dispenser', "MCL.BlockEntities.create(P.x | 0, (P.y | 0) + 40, P.z | 0, 'dispenser'); return H.openDispenser(P.x | 0, (P.y | 0) + 40, P.z | 0) !== false", 'drawDispenser'],
  ['brewing', "MCL.BlockEntities.create(P.x | 0, (P.y | 0) + 40, P.z | 0, 'brewing_stand'); return H.openBrewing(P.x | 0, (P.y | 0) + 40, P.z | 0) !== false", 'drawBrewing'],
  ['enchanting', "MCL.BlockEntities.create(P.x | 0, (P.y | 0) + 40, P.z | 0, 'enchanting_table'); return H.openEnchanting(P.x | 0, (P.y | 0) + 40, P.z | 0) !== false", 'drawEnchanting'],
  ['beacon', "MCL.BlockEntities.create(P.x | 0, (P.y | 0) + 40, P.z | 0, 'beacon'); return H.openBeacon(P.x | 0, (P.y | 0) + 40, P.z | 0) !== false", 'drawBeacon'],
];
const shot = (stub) => page.evaluate(new Function('window.__stub=' + (stub ? 1 : 0) + ';window.__S=' + JSON.stringify(SCREENS) + ';return 0;')).then(() => page.evaluate(new Function(`
  var H = MCL.Hud, P = MCL.Player, G = MCL.Gui, out = [];
  var ob = G.blit, ot = G.text;
  if (window.__stub) { G.blit = function () {}; G.text = function () {}; }
  for (var i = 0; i < window.__S.length; i++) {
    var s = window.__S[i], r = { name: s[0] };
    try {
      var opened = new Function('H', 'P', s[1])(H, P);
      r.opened = !!opened;
      if (opened) {
        var cv = document.createElement('canvas'); cv.width = H.w; cv.height = H.h;
        var c = cv.getContext('2d'); c.clearRect(0, 0, H.w, H.h);
        H[s[2]](c);
        var d = c.getImageData(0, 0, H.w, H.h).data, hist = {}, n = 0, tot = 0, top = 0;
        for (var j = 0; j < d.length; j += 4) { if (d[j + 3] === 0) continue; tot++; var k = (d[j] >> 3) + ',' + (d[j + 1] >> 3) + ',' + (d[j + 2] >> 3); if (!hist[k]) { hist[k] = 0; n++; } if (++hist[k] > top) top = hist[k]; }
        r.colours = n; r.opaque = tot; r.topShare = tot ? top / tot : 1;
      }
    } catch (e) { r.err = String(e && e.message || e) + ' @ ' + String(e && e.stack || '').split('\\n').slice(1,4).join('|'); }
    try { H.close(); } catch (e) {}
    out.push(r);
  }
  G.blit = ob; G.text = ot;
  return out;`)));
try {
  await sleep(1200);
  await page.evaluate(function () { if (window.MCL && MCL.Main && !MCL.Main.ready) MCL.Main.play({}); });
  if (!ok(await page.waitFor(function () { return !!(window.MCL && MCL.Main.ready && MCL.Hud.mode === 'game' && MCL.World.chunks.size > 20 && MCL.Gui && MCL.Gui.ready); }, 90000), 'the world came up with the GUI payload decoded')) throw new Error('no game');
  const real = await shot(false), stub = await shot(true);
  const rows = real.filter((r) => r.opened && !r.err);
  for (const r of real) console.log('      ' + r.name + ': ' + (r.err ? 'ERR ' + r.err : r.opened ? r.colours + ' colours, top share ' + r.topShare.toFixed(2) : 'not opened here'));
  ok(rows.length >= 3, rows.length + ' screens opened and drew (' + rows.map((r) => r.name).join(',') + ')');
  for (const r of real) if (r.opened) ok(!r.err, r.name + ': first frame did not throw (' + (r.err || '') + ')');
  const good = (r) => r && r.opened && !r.err && r.colours >= 12 && r.topShare < 0.9;
  for (const r of rows) ok(good(r), r.name + ': first frame is textured/lettered, not flat (' + r.colours + ' colours, top ' + r.topShare.toFixed(2) + ')');
  for (const r of rows) { const s = stub.find((q) => q.name === r.name); breaks++; console.log('      stubbed ' + r.name + ': ' + (s && s.colours) + ' colours vs ' + r.colours); if (!good(s) || s.colours * 1.5 < r.colours) pass++; else fails.push('anti-vacuity: ' + r.name + ' still looks drawn with blit/text stubbed'); }
} catch (err) { fails.push('threw: ' + (err && err.message || err)); console.log('FAIL  ' + (err && err.message || err)); }
finally { if (page.close) await page.close(); }
console.log(`\nguidrawpixel13398check: ${pass} assertions, ${fails.length} failed, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
