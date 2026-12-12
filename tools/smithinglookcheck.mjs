// #13270 GUI-LOOK-7: the smithing screen is drawn from smithing.png at ForgingScreen's offsets (no fillRect panel, no UIFONT).
import fs from 'node:fs';
const src = fs.readFileSync('src/15_hud.js', 'utf8');
const bld = fs.readFileSync('tools/build-gui.mjs', 'utf8');
const meta = fs.readFileSync('assets/gui.meta.json', 'utf8');
const body = (s) => { const i = s.indexOf('H.drawSmithing = function'); const j = s.indexOf('H.smithingClick = function', i); return i < 0 || j < 0 ? '' : s.slice(i, j); };
const NEED = [
  ["'smithing', [0, 0, 176, 166], ox, oy", 'background (0,0) 176x166'],
  ["[0, 166 + (M.slotGet(m.slots[0]) ? 0 : 16), 110, 16], ox + 59 * s, oy + 20 * s", 'text field 110x16 at (59,20), v 166/182'],
  ["[176, 0, 28, 21], ox + 99 * s, oy + 45 * s", 'invalid arrow (176,0) 28x21 at (99,45)'],
  ["!M.slotGet(m.slots[2])", 'arrow only with empty output'],
  ["ox + 60 * s, oy + 18 * s", 'title 60,18'],
];
function run(h, b, m) {
  const f = [], bd = body(h);
  if (!bd) return ['drawSmithing not found'];
  for (const [k, w] of NEED) if (!bd.includes(k)) f.push('missing: ' + w);
  if (/fillText|UIFONT|strokeRect/.test(bd)) f.push('UIFONT/fillText');
  if ((bd.match(/fillRect/g) || []).length !== 1) f.push('extra fillRect panel (only the slot highlight is allowed)');
  if (!/images\.smithing = [^\n]*SHEETS\.push\(\['smithing', mp\]\)/.test(b) || !b.includes('container/smithing.png')) f.push('build-gui lacks smithing sheet');
  if (!m.includes('"smithing"')) f.push('gui.meta lacks smithing');
  return f;
}
const base = run(src, bld, meta);
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
const brk = (h, b, m) => { total++; if (run(h, b, m).length) caught++; };
for (const [k] of NEED) brk(src.split(k).join(k.replace(/\d+/, (x) => String(+x + 1))), bld, meta);
brk(src.replace("H.drawSmithing = function (c) {", "H.drawSmithing = function (c) { c.fillRect(0,0,1,1);"), bld, meta);
brk(src.replace("g.text(c, 'Upgrade Gear'", "c.fillText('Upgrade Gear'"), bld, meta);
brk(src, bld.replace("SHEETS.push(['smithing'", "SHEETS.push(['x'"), meta);
brk(src, bld, meta.replace('"smithing"', '"nope"'));
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 4}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
