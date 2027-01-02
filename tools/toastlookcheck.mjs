// #13274 GUI-LOOK-11: toasts are drawn from toasts.png at ToastManager/AdvancementToast/RecipeToast/TutorialToast/SystemToast offsets.
import fs from 'node:fs';
const src = fs.readFileSync('src/15_hud.js', 'utf8');
const bld = fs.readFileSync('tools/build-gui.mjs', 'utf8');
const meta = fs.readFileSync('assets/gui.meta.json', 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a); const j = s.indexOf(b, i + 1); return i < 0 || j < 0 ? '' : s.slice(i, j); };
const body = (s) => cut(s, 'H.toastSlide = function', 'H.drawToast = function');
const NEED = [
  ['B(0, 0, 160, 32, 0, 0)', 'advancement frame (0,0) 160x32'], ['T(toastTr(o.header), 30, 7, col)', 'header y 7'], ['T(lines[0], 30, 18, 0xffffff)', 'title y 18'],
  ['icon(o.icon && o.icon.item, 0, 0, 16)', 'icon'], ['c.translate(8 * s, 8 * s)', 'icon at 8,8'], ['(1500 - (el - 600)) / 300', 'two-line fade 1500/300'],
  ['B(0, 32, 160, 32, 0, 0)', 'recipe frame v=32'], ['30, 7, 0x500050', 'recipe title colour'],
  ['B(0, 96, 160, 32, 0, 0)', 'tutorial frame v=96'], ['B(176 + uv[0] * 20, uv[1] * 20, 20, 20, 6, 6)', 'tutorial icon'], ['c.fillRect(3 * s, 28 * s, 154 * s, s)', 'progress bar'],
  ['B(0, 64, 160, 32, 0, 0)', 'system frame v=64'], ['part(16, yy', 'system middle slices'], ['T(toastTr(o.title), 18, 7, 0xffff00)', 'system title'],
  ['e.x = H.w - 160 * s * p', 'slide from the right'], ['e.y = i * 32 * s', 'slot height 32'], ['i < 5', '5 slots'], ['/ 600)', '600 ms slide'], ['k *= k', 'squared easing'], ['dur = 5000', '5000 ms display'],
];
function run(h, b, m) {
  const f = [], bd = body(h);
  if (!bd) f.push('body not found');
  for (const [k, w] of NEED) if (!(k === 'i < 5' || k === 'dur = 5000' ? h : bd).includes(k)) f.push('missing: ' + w);
  if (/fillText|UIFONT|strokeRect/.test(bd)) f.push('UIFONT text');
  if (/rgba\(30,30,30|rgba\(0,0,0,0\.55\)/.test(bd)) f.push('flat panel');
  if (!/'toasts'\]\) \{|'book', 'toasts'/.test(b)) f.push('build-gui lacks toasts sheet');
  if (!m.includes('"toasts"')) f.push('gui.meta lacks toasts');
  return f;
}
const base = run(src, bld, meta);
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
const brk = (h, b, m, n) => { total++; if (run(h, b, m).length) caught++; else console.log('UNCAUGHT', n); };
for (const [k] of NEED) brk(src.split(k).join('/*x*/'), bld, meta, k);
brk(src.replace('H.toastSlide = function (e, now) {', "H.toastSlide = function (e, now) { c.fillText('x',0,0);"), bld, meta, 'fillText');
brk(src, bld.replace("'book', 'toasts'", "'book'"), meta, 'sheet');
brk(src, bld, meta.replace('"toasts"', '"nope"'), 'meta');
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 4}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
