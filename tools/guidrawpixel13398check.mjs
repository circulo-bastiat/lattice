#!/usr/bin/env node
// guidrawpixel13398check.mjs -- #13398: the first FRAME of each ported HUD screen, measured as pixels on a real 2D canvas (real engine in Chromium).
// Each screen is opened through its real open function, drawn once through H.draw's per-screen routine, and must (1) not throw, (2) paint
// many distinct colours (vanilla texture + bitmap font, not a flat panel), (3) not be dominated by one flat colour.
// Anti-vacuity: with Gui.blit, Gui.text and the canvas image calls stubbed out every screen must read as nearly flat, so the same assertions fail.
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
  ['crafting', "P.instabuild = true; P.permLevel = 4; var by = (P.y | 0) + 40, bx = P.x | 0, bz = P.z | 0; var bs = function (n) { MCL.World.setBlock(bx, by, bz, MCL.Reg.realFirst[MCL.Reg.names.indexOf(n)]); }; bs('crafting_table'); return H.openCraftingTable(bx, by, bz) === true", 'drawCrafting'],
  ['sign', "P.instabuild = true; P.permLevel = 4; var by = (P.y | 0) + 40, bx = P.x | 0, bz = P.z | 0; var bs = function (n) { MCL.World.setBlock(bx, by, bz, MCL.Reg.realFirst[MCL.Reg.names.indexOf(n)]); }; bs('oak_sign'); return H.openSignEdit(bx, by, bz) === true", 'drawSignEdit'],
  ['command', "P.instabuild = true; P.permLevel = 4; var by = (P.y | 0) + 40, bx = P.x | 0, bz = P.z | 0; var bs = function (n) { MCL.World.setBlock(bx, by, bz, MCL.Reg.realFirst[MCL.Reg.names.indexOf(n)]); }; bs('command_block'); MCL.BlockEntities.create(bx, by, bz, 'command_block'); return H.openCommandBlock({ x: bx, y: by, z: bz }) === true", 'drawCommandBlock'],
  ['jigsaw', "P.instabuild = true; P.permLevel = 4; var by = (P.y | 0) + 40, bx = P.x | 0, bz = P.z | 0; var bs = function (n) { MCL.World.setBlock(bx, by, bz, MCL.Reg.realFirst[MCL.Reg.names.indexOf(n)]); }; bs('jigsaw'); MCL.BlockEntities.create(bx, by, bz, 'jigsaw'); return H.openJigsaw(bx, by, bz) === true", 'drawJigsaw'],
  ['structure', "P.instabuild = true; P.permLevel = 4; var by = (P.y | 0) + 40, bx = P.x | 0, bz = P.z | 0; var bs = function (n) { MCL.World.setBlock(bx, by, bz, MCL.Reg.realFirst[MCL.Reg.names.indexOf(n)]); }; bs('structure_block'); MCL.BlockEntities.create(bx, by, bz, 'structure_block'); return H.openStructure(bx, by, bz) === true", 'drawStructure'],
  ['book', "return H.openBook({ slot: P.slot | 0, pages: ['hello'], title: '', page: 0, signing: false, dirty: false }, P) === true", 'drawBook'],
  ['bookread', "return H.openBookRead({ stack: { t: { pages: ['hello', 'two'] } }, page: 0, pages: 2, sounds: [] }) === true", 'drawBookRead'],
  ['creative', "H.open('creative'); return H.screen === 'creative'", 'drawCreative'],
  ['horse', "var e = MCL.EntityList.spawn('horse', P.x, P.y + 40, P.z, {}); e.tame = true; return H.openHorse(e) === true", 'drawHorse'],
  ['trading', "var e = MCL.EntityList.spawn('wandering_trader', P.x, P.y + 40, P.z, {}); return H.openTrading(e) === true", 'drawTrading'],
];
// screens whose text field takes typing: state read before/after one real keydown
const TYPED = { anvil: null, command: 'cmdScreen', jigsaw: 'jigScr', structure: 'strScr', book: 'bookScr', sign: 'signScr' };
// screens with a Done button: a real H.click on its hit rect must close the screen
const DONE = ['command', 'jigsaw', 'structure', 'sign', 'bookread'];
const respond = (stub) => page.evaluate(new Function('window.__stub=' + (stub ? 1 : 0) + ';window.__S=' + JSON.stringify(SCREENS) + ';window.__T=' + JSON.stringify(TYPED) + ';window.__D=' + JSON.stringify(DONE) + ';return 0;')).then(() => page.evaluate(new Function(`
  var H = MCL.Hud, P = MCL.Player, out = [], oc = H.close;
  var names = ['commandKey', 'jigsawKey', 'structureKey', 'bookKey', 'signKey'], keep = {};
  if (window.__stub) { H.close = function () {}; names.forEach(function (n) { keep[n] = H[n]; H[n] = function () { return false; }; }); }
  var key = function (code, k) { document.body.dispatchEvent(new KeyboardEvent('keydown', { code: code, key: k, bubbles: true, cancelable: true })); document.body.dispatchEvent(new KeyboardEvent('keyup', { code: code, key: k, bubbles: true })); };
  var open = function (s) { if (!new Function('H', 'P', s[1])(H, P)) return false; H.draw(); return true; };
  for (var i = 0; i < window.__S.length; i++) {
    var s = window.__S[i], n = s[0], r = { name: n };
    try {
      if (open(s)) {
        r.opened = true;
        var f = window.__T[n];
        if (f) { var snap = function () { return JSON.stringify(H[f], function (k, v) { return k === 'be' || k === 't' ? undefined : v; }); }; var a = snap(); key('KeyQ', 'q'); r.typed = snap() !== a; }
        key('Escape', 'Escape'); r.escaped = !H.screen; oc.call(H);
        if (window.__D.indexOf(n) >= 0 && open(s)) {
          var b = H.hit.filter(function (h) { return h.label === 'Done' || h.label === MCL.Text.translate('gui.done'); })[0];
          if (b) H.click(b.x + b.w / 2, b.y + b.h / 2, 0);
          r.done = !!b && !H.screen; oc.call(H);
        }
      }
    } catch (e) { r.err = String(e && e.message || e); try { oc.call(H); } catch (x) {} }
    out.push(r);
  }
  if (window.__stub) { H.close = oc; names.forEach(function (n) { H[n] = keep[n]; }); }
  return out;`)));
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
        if (window.__stub) { c.drawImage = function () {}; c.putImageData = function () {}; }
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
  const rr = await respond(false), rs = await respond(true);
  for (const r of rr) console.log('      respond ' + r.name + ': ' + JSON.stringify(r));
  for (const r of rr) {
    if (!r.opened) continue;
    const want = ['escaped', ...(TYPED[r.name] ? ['typed'] : []), ...(DONE.includes(r.name) ? ['done'] : [])];
    const s = rs.find((q) => q.name === r.name);
    for (const w of want) { ok(!r.err && r[w] === true, r.name + ': ' + w + (r.err ? ' (' + r.err + ')' : '')); breaks++; if (s && s[w] !== true) pass++; else fails.push('anti-vacuity: ' + r.name + ' ' + w + ' still passes with handlers stubbed'); }
  }
  for (const r of real) ok(r.opened, r.name + ': opened through its real open function');
} catch (err) { fails.push('threw: ' + (err && err.message || err)); console.log('FAIL  ' + (err && err.message || err)); }
finally { if (page.close) await page.close(); }
console.log(`\nguidrawpixel13398check: ${pass} assertions, ${fails.length} failed, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
