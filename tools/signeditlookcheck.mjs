// #13272 GUI-LOOK-9: SignEditScreen drawn from entity/sign.png + widgets.png + the bitmap font (no fillRect panel, no UIFONT).
import fs from 'node:fs';
const src = fs.readFileSync('src/15_hud.js', 'utf8');
const bld = fs.readFileSync('tools/build-gui.mjs', 'utf8');
const meta = fs.readFileSync('assets/gui.meta.json', 'utf8');
const body = (s) => { const i = s.indexOf('H.drawSignEdit = function'); const j = s.indexOf('H.signKey = function', i); return i < 0 || j < 0 ? '' : s.slice(i, j); };
const NEED = [
  ["'sign', [2, 2, 24, 12]", 'board front u2 v2 24x12'], ["'sign', [2, 16, 2, 14]", 'post front u2 v16 2x14'],
  ['M = 3.90625', 'model scale 93.75*2/3/16'], ['123.046875', 'model origin y'], ['29.296875', 'wall sign drop 0.3125*93.75'],
  ['0.9765625', 'text scale 0.0104167*93.75'], ['91.796875', 'text origin y'], ['y0 + i * 9.765625', '10 units per line'],
  ['0x000000', 'black sign colour'], ['40 * k', 'title y 40'], ['bY = (gh / 4 | 0) + 120', 'Done y h/4+120'],
  ['bx = cx - 100', 'Done x w/2-100'], ['200 * k, 20 * k', 'Done 200x20'],
];
function run(h, b, m) {
  const f = [], bd = body(h);
  if (!bd) return ['drawSignEdit not found'];
  for (const [k, w] of NEED) if (!bd.includes(k)) f.push('missing: ' + w);
  if (/fillText|UIFONT|strokeRect|fillRect/.test(bd)) f.push('UIFONT/fillRect');
  if (!/\['sign', 'assets\/minecraft\/textures\/entity\/sign\.png'\]/.test(b)) f.push('build-gui lacks sign sheet');
  if (!m.includes('"sign"')) f.push('gui.meta lacks sign');
  return f;
}
const base = run(src, bld, meta);
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
const brk = (h, b, m) => { total++; if (run(h, b, m).length) caught++; };
for (const [k] of NEED) brk(src.split(k).join(k.replace(/\d+/, (x) => String(+x + 1))), bld, meta);
brk(src.replace("H.drawSignEdit = function (c) {", "H.drawSignEdit = function (c) { c.fillRect(0,0,1,1);"), bld, meta);
brk(src.replace("G.text(c, t,", "c.fillText(t,"), bld, meta);
brk(src, bld.replace("['sign', 'assets", "['x', 'assets"), meta);
brk(src, bld, meta.replace('"sign"', '"nope"'));
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 4}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
