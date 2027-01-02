// #13269 GUI-LOOK-6: the cartography table screen is drawn from cartography_table.png at CartographyTableScreen's offsets.
import fs from 'node:fs';
const src = fs.readFileSync('src/15_hud.js', 'utf8');
const bld = fs.readFileSync('tools/build-gui.mjs', 'utf8');
const meta = fs.readFileSync('assets/gui.meta.json', 'utf8');
const body = (s) => { const i = s.indexOf('H.drawCartography = function'); const j = s.indexOf('H.stonecutterClick = function', i); return i < 0 || j < 0 ? '' : s.slice(i, j); };
const NEED = [
  ["'cartography_table', [0, 0, 176, 166], ox, oy", 'background (0,0) 176x166'],
  ["[226, 132, 28, 21], ox + 35 * s, oy + 31 * s", 'error cross (226,132) 28x21 at 35,31'],
  ["[226, 66, 66, 66], ox + 67 * s, oy + 13 * s", 'zoom preview v66'],
  ["[226, 132, 50, 66], ox + 83 * s, oy + 13 * s", 'clone back page at 83,13'],
  ["[226, 132, 50, 66], ox + 67 * s, oy + 29 * s", 'clone front page at 67,29'],
  ["[226, 0, 66, 66], ox + 67 * s, oy + 13 * s", 'plain/lock preview v0'],
  ["[0, 166, 66, 66], ox + 66 * s, oy + 12 * s", 'lock icon overlay (0,166) at 66,12'],
];
function run(h, b, m) {
  const f = [], bd = body(h);
  if (!bd) return ['drawCartography not found'];
  for (const [k, w] of NEED) if (!bd.includes(k)) f.push('missing: ' + w);
  if (/fillText|UIFONT|strokeRect/.test(bd)) f.push('UIFONT/fillText');
  if ((bd.match(/fillRect/g) || []).length !== 1) f.push('extra fillRect (only the slot highlight is allowed)');
  if (!/\['cartography_table', 'assets\/minecraft\/textures\/gui\/container\/cartography_table\.png'\]|cartography_table\.png';/.test(b)) f.push('build-gui lacks cartography_table sheet');
  if (!m.includes('"cartography_table"')) f.push('gui.meta lacks cartography_table');
  return f;
}
const base = run(src, bld, meta);
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
const brk = (h, b, m) => { total++; if (run(h, b, m).length) caught++; };
for (const [k] of NEED) brk(src.split(k).join(k.replace(/\d+/, (x) => String(+x + 1))), bld, meta);
brk(src.replace("H.drawCartography = function (c) {", "H.drawCartography = function (c) { c.fillRect(0,0,1,1);"), bld, meta);
brk(src.replace("g.text(c, 'Cartography Table'", "c.fillText('Cartography Table'"), bld, meta);
brk(src, bld.replace(/cartography_table\.png/g, 'x.png'), meta);
brk(src, bld, meta.replace('"cartography_table"', '"nope"'));
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 3}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
