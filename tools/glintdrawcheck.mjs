#!/usr/bin/env node
// glintdrawcheck.mjs — #9239: THE ENCHANTMENT GLINT ON WORN ARMOUR, ON A REAL SCREEN (WebGL2 or WebGPU, whichever the page picks).
//
//   MCLITE_PRESET=medium node tools/glintdrawcheck.mjs [dist/mclite.html] [--shots]
//
// An enchanted chestplate on a live zombie draws a second, additive, scrolling layer (alpha field 30 in the
// additive model bucket); the same plain chestplate does not. #14715: the scene is FROZEN (no game ticks, no texture
// animation, partial pinned, clouds off) and the render clock is set by hand, so the two shots of a pair differ only
// by the glint scroll: the plain control sits near 0 changed px. The SAME zombie is used for both, only its stack's tag changes.
// Held-item glint is NOT drawn yet (owed on #9239).

import { open, sleep } from './cdp.mjs';
import { decodePng, toRgba } from './pngdec.mjs';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILE = args[0] ? (args[0].startsWith('/') ? args[0] : ROOT + args[0]) : ROOT + 'dist/mclite.html';
const SHOTS = process.argv.includes('--shots');

let pass = 0, breaks = 0;
const fails = [];
const ok = (c, m, d) => { if (c) { pass++; console.log('ok    ' + m); } else { fails.push(m + (d !== undefined ? ' (' + d + ')' : '')); console.log('FAIL  ' + m + (d !== undefined ? '   ' + d : '')); } return c; };
const okAv = (c, m, d) => { breaks++; if (c) { pass++; console.log('   ✓ ' + m); } else { fails.push('anti-vacuity: ' + m + (d !== undefined ? ' (' + d + ')' : '')); console.log('   x ' + m + (d !== undefined ? '   ' + d : '')); } };

/** Changed-pixel count — same recipe as bowdrawcheck.mjs's `compare`, brightness dropped (not
 *  needed: every assertion here is a plain magnitude comparison between two live screenshots). */
function compare(a, b, box) {
  if (a.width !== b.width || a.height !== b.height) return { differing: -1, total: 1 };
  let differing = 0, total = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (box) { const px = (i >> 2) % a.width, py = Math.floor((i >> 2) / a.width); if (px < box.x0 || px > box.x1 || py < box.y0 || py > box.y1) continue; }
    const d = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
    total++;
    if (d > 12) differing++;
  }
  return { differing, total };
}

const page = await open(FILE, {
  port: 9457, width: 960, height: 540,
  initScript: 'window.addEventListener("load", function () { setTimeout(function () {' +
             ' if (window.MCL && MCL.Sky) { MCL.Sky.daylightCycle = false; MCL.Sky.weatherCycle = false; var wD = MCL.Sky.weather; if (wD) { wD.raining = wD.thundering = false; wD.rainLevel = wD.oRainLevel = wD.thunderLevel = wD.oThunderLevel = 0; } } }, 50); });',
});
if (!page) { console.log('SKIP  glintdrawcheck: no Chromium found'); process.exit(0); }

try {
  await sleep(1200);
  await page.evaluate(function () { if (window.MCL && MCL.Main && !MCL.Main.ready) MCL.Main.play({ seed: 1 }); });
  const up = await page.waitFor(function () {
    return !!(window.MCL && MCL.Main.ready && MCL.Hud.mode === 'game' && MCL.World.chunks.size > 20);
  }, 60000);
  if (!ok(up, 'the world came up', page.lastThrow)) throw new Error('never reached the game');
  await page.evaluate(function () { if (MCL.Sky) { MCL.Sky.daylightCycle = false; MCL.Sky.weatherCycle = false; var wD = MCL.Sky.weather; if (wD) { wD.raining = wD.thundering = false; wD.rainLevel = wD.oRainLevel = wD.thunderLevel = wD.oThunderLevel = 0; } } });
  await page.evaluate(function () { if (MCL.Spawn) MCL.Spawn.ready = false; });
  await sleep(3000);

  const shot = async () => {
    const s = await page.send('Page.captureScreenshot', { format: 'png' });
    return { rgba: toRgba(decodePng(Buffer.from(s.data, 'base64'))), raw: s.data };
  };
  const ev = (src) => page.evaluate(new Function(src));
  const frames = (n) => page.waitFor(new Function(
    'if (window.__fb === undefined) { window.__fb = MCL.Main.frame | 0; return 0; }' +
    'if (((MCL.Main.frame | 0) - window.__fb) < ' + n + ') return 0;' +
    'window.__fb = undefined; return 1;'), 20000);
  /** Advance a few frames, then screenshot — every comparison in this file diffs two shots
   *  taken this way, seconds (not tens of seconds) apart — see this file's own header. */
  const step = async (n) => { await frames(n || 6); return shot(); };

  
  console.log('\n1. the stage');
  // #14715: built, not searched for: a stone platform high in the open sky, so no terrain, water or mob is behind the zombie
  const stage = await ev(
    'var P = MCL.Player, W = MCL.World, stone = MCL.Reg.realFirst[MCL.Reg.names.indexOf("stone")];' +
    'P.y = P.py = 200; P.vx = P.vy = P.vz = 0;' +
    'P.pitch = 0; if (P.interpolate) P.interpolate(1);' +
    'var f = P.lookVec(), h = Math.hypot(f[0], f[2]), fx = f[0] / h, fz = f[2] / h, y = Math.floor(P.y);' +
    'for (var d = -1; d <= 7; d += 0.5) for (var s = -2; s <= 2; s += 0.5) {' +
    '  var bx = Math.floor(P.x + fx * d - fz * s), bz = Math.floor(P.z + fz * d + fx * s);' +
    '  W.setBlock(bx, y - 1, bz, stone);' +
    '  for (var dy = 0; dy <= 3; dy++) W.setBlock(bx, y + dy, bz, 0);' +
    '}' +
    'return { x: P.x + fx * 3.5, y: y, z: P.z + fz * 3.5 };');
  if (!ok(!!stage, 'built a floored stage in front of the player')) throw new Error('no stage');

  const enchant = (on) => ev('window.__z.equip[MCL.Items.CHEST].t = ' + (on ? '{ Enchantments: [{ id: "minecraft:protection", lvl: 1 }] }' : 'null') + '; return 1;');
  let BOX = null;   // the zombie's screen box
  /** changed px between two shots at two FIXED render times (the glint scroll is a function of that time only) */
  const at = async (t) => { await ev('window.__gt = ' + t + '; return 1;'); return step(3); };
  const scroll = async () => { const a = await at(100); const b = await at(100.5); return compare(a.rgba, b.rgba, BOX).differing; };

  console.log('\n2. plain chestplate (control) vs enchanted');
  ok(await ev(
    'var EL = MCL.EntityList, IT = MCL.Items; EL.list.length = 0; MCL.Settings.cloudRenderMode = 0;' +
    'var e = EL.spawn("zombie", ' + stage.x + ', ' + stage.y + ', ' + stage.z + ');' +
    'if (!e) return false; e.equip = e.equip || [];' +
    'e.equip[IT.CHEST] = { i: IT.names.indexOf("iron_chestplate"), n: 1, d: 0, t: null };' +
    'e.aiDisabled = true; e.invulnerable = true; window.__z = e; return true;'), 'zombie with a plain iron chestplate spawns');
  await sleep(3000);   // it lands and its previous position catches up
  await ev('window.__z.fire = 0; MCL.Main.TICK = 1e9; MCL.Main.acc = 0; MCL.Main.partial = function () { return 1; };' +
            ' var G = MCL.Gfx, rd = G.render; window.__gt = 100; G.render = function () { return rd.call(G, window.__gt); }; return 1;');
  await sleep(1000);
  {   // box = pixels that differ with the zombie taken out of the list
    const withZ = await step(3);
    await ev('MCL.EntityList.list.splice(MCL.EntityList.list.indexOf(window.__z), 1); return 1;');
    const without = await step(3);
    await ev('MCL.EntityList.list.push(window.__z); return 1;');
    const W = withZ.rgba.width, A = withZ.rgba.data, B = without.rgba.data;
    let x0 = W, y0 = withZ.rgba.height, x1 = -1, y1 = -1, n = 0;
    for (let i = 0; i < A.length; i += 4) {
      if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) <= 12) continue;
      const p = i >> 2, x = p % W, y = Math.floor(p / W); n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (n > 200) BOX = { x0, y0, x1, y1 };
    ok(!!BOX, 'the zombie has a screen box to measure in (' + n + ' px)', BOX && JSON.stringify(BOX));
  }
  // chunk uploads can still be landing: the control is the first quiet reading
  let plain = Infinity;
  for (let i = 0; i < 6 && plain > 50; i++) plain = Math.min(plain, await scroll());
  ok(plain <= 50, 'the frozen plain chestplate is still frame-to-frame (' + plain + ' px)');
  await enchant(true);
  await frames(3);
  const glint = await scroll();
  const backend = await ev('return MCL.Gfx.name;');
  console.log('   backend ' + backend + ': frame-to-frame changed px  plain ' + plain + '  enchanted ' + glint);
  ok(glint > plain * 1.5 + 200, 'the enchanted chestplate changes more pixels frame-to-frame than the plain one (' + glint + ' > ' + plain + ' * 1.5 + 200)');
  if (SHOTS) writeFileSync(ROOT + 'glintdraw.png', Buffer.from((await step(2)).raw, 'base64'));

  console.log('\n3. anti-vacuity (each break must bring the enchanted figure back to the plain one)');
  await ev('window.__sg = MCL.EntityRender.stackHasGlint; MCL.EntityRender.stackHasGlint = function () { return false; }; return 1;');
  await frames(3);
  const b1 = await scroll();
  okAv(b1 < glint * 0.6, 'stackHasGlint -> false (no foil quads emitted): ' + b1 + ' px, was ' + glint);
  await ev('MCL.EntityRender.stackHasGlint = window.__sg; return 1;');
  await frames(3);
  const b3 = await scroll();
  okAv(b3 > plain * 1.5 + 200, 'restored: the glint is back (' + b3 + ' > ' + plain + ' * 1.5 + 200), so the break above was real');
  await ev('MCL.EntityList.list.length = 0; return 1;');

  ok(page.problems.length === 0, 'the page logged no errors (' + page.problems.slice(0, 2).join(' | ') + ')');
} catch (e) {
  fails.push('harness: ' + (e && e.message));
  console.log('FAIL  harness: ' + (e && (e.stack || e.message)));
} finally {
  await page.close();
}

console.log('\n===========================================');
console.log(' glintdrawcheck: ' + pass + ' assertions, ' + fails.length + ' failed, ' + breaks + ' breaks caught');
console.log('===========================================');
process.exit(fails.length ? 1 : 0);
