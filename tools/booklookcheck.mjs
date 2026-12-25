// #13271 GUI-LOOK-8: the book screens are drawn from book.png at BookScreen/BookEditScreen/PageTurnWidget offsets (no fillRect panel, no UIFONT).
import fs from 'node:fs';
const src = fs.readFileSync('src/15_hud.js', 'utf8');
const bld = fs.readFileSync('tools/build-gui.mjs', 'utf8');
const meta = fs.readFileSync('assets/gui.meta.json', 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a); const j = s.indexOf(b, i + 1); return i < 0 || j < 0 ? '' : s.slice(i, j); };
const frame = (s) => cut(s, 'function bookFrame(c)', 'H.drawBook = function');
const edit = (s) => cut(s, 'H.drawBook = function', 'H.bookPageText = function');
const read = (s) => cut(s, 'H.drawBookRead = function', 'NS.Use.onBookScreen');
const NEED = [
  [frame, "[0, 0, 192, 192], o.ox, o.oy, s", 'background (0,0) 192x192'],
  [frame, "oy: 2 * s", 'y = 2'],
  [frame, "(gw - 192) / 2 | 0", 'x = (width-192)/2'],
  [frame, "gx = o.gx + (next ? 116 : 43)", 'arrows at x+116 / x+43'],
  [frame, "y = 159 * s", 'arrows y 159'],
  [frame, "[hov ? 23 : 0, next ? 192 : 205, 23, 13]", 'PageTurnWidget uv 23x13'],
  [frame, "23 * s, 13 * s", 'arrow hit rect 23x13'],
  [frame, "20 * s", 'button height 20'],
  [edit, "- g.textWidth(ind) + 192 - 44, 18", 'page indicator x/y'],
  [edit, "o.gx + 36 + ((114 - g.textWidth(et)) >> 1), 34", 'title prompt y 34'],
  [edit, "(114 - g.textWidth(tt)) >> 1), 50", 'title y 50'],
  [edit, "(114 - g.textWidth(by)) >> 1), 60", 'by-author y 60'],
  [edit, "82 + k * 9", 'warning y 82'],
  [edit, "ly = 32", 'page text y 32'],
  [edit, "cx - 100, 196, 98", 'sign button'], [edit, "cx + 2, 196, 98", 'done button'],
  [read, "32 + i * 9", 'read text y 32'], [read, "cx - 100, 196, 200", 'full-width Done'], [read, "lectern.take_book", 'Take Book'],
  [read, "- g.textWidth(ind) + 192 - 44, 18", 'read page indicator'],
];
function run(h, b, m) {
  const f = [];
  for (const [fn, k, w] of NEED) if (!fn(h).includes(k)) f.push('missing: ' + w);
  for (const fn of [frame, edit, read]) { const bd = fn(h); if (!bd) f.push('body not found'); if (/fillText|UIFONT|strokeRect|fillRect|button\(c/.test(bd)) f.push('flat/UIFONT drawing'); }
  if (!/'book'\]\) \{/.test(b) && !/'recipe_button', 'book'[,\]]/.test(b)) f.push('build-gui lacks book sheet');
  if (!m.includes('"book"')) f.push('gui.meta lacks book');
  return f;
}
const base = run(src, bld, meta);
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
const brk = (h, b, m, n) => { total++; if (run(h, b, m).length) caught++; else console.log("UNCAUGHT", n); };
for (const [, k] of NEED) brk(src.split(k).join((/\d/.test(k) ? k.replace(/\d+/, (x) => String(+x + 1)) : k.slice(1))), bld, meta, k);
brk(src.replace("H.drawBookRead = function (c) {", "H.drawBookRead = function (c) { c.fillRect(0,0,1,1);"), bld, meta);
brk(src.replace("H.drawBook = function (c) {", "H.drawBook = function (c) { c.fillText('x',0,0);"), bld, meta);
brk(src, bld.replace("'recipe_button', 'book', 'toasts'", "'recipe_button'"), meta);
brk(src, bld, meta.replace('"book"', '"nope"'));
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 4}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
