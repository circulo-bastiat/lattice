// #13275 GUI-LOOK-12: the advancements screen is drawn from advancements/window|tabs|widgets + backgrounds at
// AdvancementsScreen/Tab/Widget offsets (no fillRect panel except the vanilla `fill`s through fl(), no UIFONT).
import fs from 'node:fs';
const src = fs.readFileSync('src/15m_advscreen.js', 'utf8');
const bld = fs.readFileSync('tools/build-gui.mjs', 'utf8');
const meta = fs.readFileSync('assets/gui.meta.json', 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a); const j = s.indexOf(b, i + 1); return i < 0 || j < 0 ? '' : s.slice(i, j); };
const draw = (s) => cut(s, 'AS.draw = function', 'AS.tooltip = function');
const tip = (s) => cut(s, 'AS.tooltip = function', '})(MCL);');
const NEED = [
  [draw, "bl('adv_window', [0, 0, 252, 140], o.x, o.y)", 'window.png at (x,y) 252x140'],
  [draw, "bl('adv_tabs', [uv.u, uv.v, tb.w, tb.h], tb.x, tb.y)", 'tabs.png at tab uv'],
  [draw, "[d.frame.textureV, 128 + (done ? 0 : 26), 26, 26], ax + ox + wd.x + 3, ay + oy + wd.y", 'widget frame at x+3, v=128+status*26'],
  [draw, "wd.x + 8) * s, (ay + oy + wd.y + 5)", 'icon at +8,+5'],
  [draw, "[0, 0, 16, 16], ax + tx + 16 * i, ay + ty + 16 * j", 'background 16x16 tiles'],
  [draw, "for (var i = -1; i <= 15; i++) for (var j = -1; j <= 8; j++)", 'tile loop -1..15 x -1..8'],
  [draw, "ox % 16", 'tile origin mod 16'],
  [draw, "hl(x5, x4, y6 - 1, col)", 'shadow lines'],
  [draw, "x5 = ox + pw.x + 30", 'line elbow x+26+4'],
  [draw, "ic = { ABOVE: [6, 9], BELOW: [6, 6], LEFT: [10, 5], RIGHT: [6, 5] }", 'tab icon offsets'],
  [draw, "(o.x + 8) * s, (o.y + 6) * s", 'title at +8,+6'],
  [tip, "[0, s1 * 26, a, 26], x0, y0", 'tooltip left bar'],
  [tip, "[200 - b, s2 * 26, b, 26]", 'tooltip right bar'],
  [tip, "bl([0, 52, E, E], x0, yy)", 'description corner uv (0,52)'],
  [tip, "var yy = below ? y0 + 26 - hh : y0, E = 10", 'description box y, corner 10'],
  [tip, "hh = 32 + lines.length * 9", 'description box height'],
  [tip, "y0 + 9 + 17 + i * 9", 'description line y'],
];
function run(h, b, m) {
  const f = [];
  for (const [fn, k, w] of NEED) if (!fn(h).includes(k)) f.push('missing: ' + w);
  for (const fn of [draw, tip]) {
    const bd = fn(h); if (!bd) f.push('body not found');
    if (/fillText|UIFONT|strokeRect|#c6c6c6|#808080|#d8b034/.test(bd)) f.push('flat/UIFONT drawing');
    if ((bd.replace(/var fl = function[^\n]*/, '').match(/fillRect/g) || []).length) f.push('raw fillRect');
  }
  for (const n of ['adv_window', 'adv_tabs', 'adv_widgets', 'adv_bg_']) {
    if (!b.includes(n)) f.push('build-gui lacks ' + n);
    if (!m.includes('"' + n)) f.push('gui.meta lacks ' + n);
  }
  return f;
}
const base = run(src, bld, meta);
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
const brk = (h, b, m, n) => { total++; if (run(h, b, m).length) caught++; else console.log('UNCAUGHT', n); };
for (const [, k, w] of NEED) brk(src.split(k).join((/\d/.test(k) ? k.replace(/\d+/, (x) => String(+x + 1)) : k.replace('tb.x', 'tb.x + 1'))), bld, meta, w);
brk(src.replace("AS.draw = function (c, w, h, s) {", "AS.draw = function (c, w, h, s) { c.fillRect(0,0,1,1);"), bld, meta, 'fillRect');
brk(src.replace("AS.tooltip = function (c, s, wd, p, ox, oy, ax, ay, gw) {", "AS.tooltip = function (c, s, wd, p, ox, oy, ax, ay, gw) { c.fillText('x',0,0);"), bld, meta, 'fillText');
brk(src, bld.replace("'adv_tabs'", "'x'"), meta, 'build');
brk(src, bld, meta.replace('"adv_widgets"', '"nope"'), 'meta');
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 4}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
