// #13268 GUI-LOOK-5: the loom screen is drawn from loom.png. Static check + breaks its own inputs.
import fs from 'node:fs';
const hud = fs.readFileSync('src/15_hud.js', 'utf8');
const bg = fs.readFileSync('tools/build-gui.mjs', 'utf8');
const a = hud.indexOf('H.drawLoom = function'), b = hud.indexOf('// --- the stonecutter');
const NEED = [
  ['d', "g.blit(c, 'loom', [0, 0, W, Ht], ox, oy, s)", 'background 176x166 at (0,0)'],
  ['d', "[W, 0, 16, 16], ox + 13 * s, oy + 26 * s", 'empty banner slot icon (176,0)'],
  ['d', "[W + 16, 0, 16, 16], ox + 33 * s, oy + 26 * s", 'empty dye slot icon (192,0)'],
  ['d', "[W + 32, 0, 16, 16], ox + 23 * s, oy + 45 * s", 'empty pattern slot icon (208,0)'],
  ['d', "[232 + (canDye ? 0 : 12), 0, 12, 15], ox + 119 * s, oy + (13 + (41 * pos | 0)) * s", 'scroller 12x15 at (119, 13+41p)'],
  ['d', "[W, 17, 17, 16], ox + (143 - 2) * s, oy + (58 - 2) * s", 'too-many-patterns error icon (176,17) 17x16'],
  ['d', "vy += 14", 'selected button v+14'],
  ['d', "vy += 28", 'hovered button v+28'],
  ['d', "[0, vy, 14, 14]", 'pattern button 14x14 at v=166'],
  ['d', "ox + 141 * s, oy + 8 * s, 20 * s, 40 * s", 'big banner preview'],
  ['d', "Math.round(x + 4 * s), Math.round(y + 2 * s), 5 * s, 10 * s", 'button banner preview 5x10'],
  ['g', "images.loom", 'build-gui ships loom.png'],
];
function run(h, g) {
  const f = [], d = h.slice(h.indexOf('H.drawLoom = function'), h.indexOf('// --- the stonecutter')) +
    h.slice(h.indexOf('function loomDrawPatternBanner'), h.indexOf('H.drawLoom = function'));
  for (const [w, k, why] of NEED) if (!(w === 'd' ? d : g).includes(k)) f.push('missing: ' + why);
  if (/UIFONT|fillText/.test(d)) f.push('UIFONT/fillText in drawLoom');
  if (/fillRect\(ox/.test(d)) f.push('fillRect panel');
  return f;
}
const base = run(hud, bg);
if (a < 0 || b < 0 || base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
for (const [w, k] of NEED) {
  total++; const bad = k.slice(0, -1) + '\u0001';
  if (run(w === 'd' ? hud.replace(k, bad) : hud, w === 'g' ? bg.replace(k, bad) : bg).length) caught++;
}
total++; if (run(hud.replace('H.drawLoom = function (c) {', 'H.drawLoom = function (c) { c.fillText(1);'), bg).length) caught++;
total++; if (run(hud.replace("g.blit(c, 'loom', [0, 0, W, Ht], ox, oy, s);", 'c.fillRect(ox, oy, 1, 1);'), bg).length) caught++;
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 2}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
