// #13273 GUI-LOOK-10: command block / jigsaw / structure screens use widgets.png buttons + bitmap-font text fields. Static check + breaks its own inputs.
import fs from 'node:fs';
const hud = fs.readFileSync('src/15_hud.js', 'utf8');
const NEED = [
  ['H.drawCommandBlock = function', 'g.dim(c, H.w, H.h)', 'dimmed world'],
  ['H.drawCommandBlock = function', "vbtn(c, k, cx - 154, (gh >> 2) + 132, 150, 'Done'", 'Done at h/4+132'],
  ['H.drawCommandBlock = function', "vfield(c, k, cx - 150, 50, 300,", 'console field 300x20 at (w/2-150, 50)'],
  ['H.drawCommandBlock = function', "vbtn(c, k, cx - 50, 165, 100,", 'conditional button'],
  ['H.drawCommandBlock = function', "vbtn(c, k, cx + 130, ty, 20,", 'track output 20x20'],
  ['H.drawJigsaw = function', "vfield(c, k, cx - 152, y, 300,", 'jigsaw 300x20 fields'],
  ['H.drawJigsaw = function', "vbtn(c, k, cx + 54, 180, 100, 'Generate'", 'generate button'],
  ['H.drawStructure = function', "var rx = [cx - 102, cx - 61, cx + 21, cx + 62]", 'rotate buttons (vanilla offsets)'],
  ['H.drawStructure = function', "vbtn(c, k, cx + 104, 185, 50, 'SAVE'", 'save button'],
  ['function vbtn', 'O.drawButton(c, x, y, w, label,', 'button blits widgets.png via Options.drawButton'],
  ['function vfield', 'focused ? 0xFFFFFFFF : 0xFFA0A0A0', 'text field border white/grey'],
  ['function vfield', 'g.text(c, shown', 'bitmap font text'],
];
function seg(h, start) {
  const a = h.indexOf(start); if (a < 0) return '';
  const e = h.indexOf('\n  };\n', a), e2 = h.indexOf('\n  }\n', a);
  return h.slice(a, e2 > 0 && (e < 0 || e2 < e) ? e2 : e);
}
function run(h) {
  const f = [];
  for (const [s, k, why] of NEED) if (!seg(h, s).includes(k)) f.push('missing: ' + why);
  for (const s of ['H.drawCommandBlock = function', 'H.drawJigsaw = function', 'H.drawStructure = function']) {
    const d = seg(h, s);
    if (/UIFONT|fillText|fillRect|[^v]button\(c,/.test(d)) f.push('flat/UIFONT draw in ' + s);
  }
  return f;
}
const base = run(hud);
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
for (const [s, k] of NEED) { total++; const i = hud.indexOf(k, hud.indexOf(s)); if (run(hud.slice(0, i) + k.slice(0, -1) + '\u0001' + hud.slice(i + k.length)).length) caught++; }
for (const fn of ['H.drawCommandBlock = function (c) {', 'H.drawJigsaw = function (c) {', 'H.drawStructure = function (c) {']) {
  total++; if (run(hud.replace(fn, fn + ' c.fillText(1);')).length) caught++;
  total++; if (run(hud.replace(fn, fn + ' button(c,1,1,1,1,"x");')).length) caught++;
}
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 3}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
