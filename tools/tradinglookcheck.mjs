// #13281 GUI-LOOK-17: the trading screen is MerchantScreen drawn from villager2.png at vanilla's offsets (no fillRect panel, no UIFONT).
import fs from 'node:fs';
const src = fs.readFileSync('src/15_hud.js', 'utf8');
const bld = fs.readFileSync('tools/build-gui.mjs', 'utf8');
const meta = fs.readFileSync('assets/gui.meta.json', 'utf8');
const body = (s) => { const i = s.indexOf('H.drawTrading = function'); const j = s.indexOf('H.drawTradingFallback = function', i); return i < 0 || j < 0 ? '' : s.slice(i, j); };
const NEED = [
  ["'merchant2', [0, 0, 276, 166], x, y, s", 'background (0,0) 276x166'],
  ["[dis ? 25 : 15, 171, 10, 9], x + 60 * s", 'arrow (15,171)/(25,171) 10x9 at x0+60'],
  ["[311, 0, 28, 21], x + 182 * s, y + 35 * s", 'out-of-stock cross (311,0) 28x21 at (182,35)'],
  ["[0, 186, 102, 5], x + 136 * s, y + 16 * s", 'xp bar (0,186) 102x5 at (136,16)'],
  ["[0, 191, px + 1, 5]", 'xp fill (0,191)'],
  ["[0, 199, 6, 27]", 'scroller (0,199) 6x27'],
  ["[6, 199, 6, 27]", 'disabled scroller (6,199)'],
  ["[0, 176, 9, 2], x + 17 * s", 'discount strike (0,176) 9x2'],
  ["in1: [136, 37], in2: [162, 37], out: [220, 37]", 'slots 136/162/220,37'],
  ["x + 5 * s, by = y + ry * s", 'row buttons at x0+5'],
  ["(49 + 138 - ", 'title centre 49+138'],
  ["push(bx, by, 89 * s, 20 * s", 'row hit rect 89x20'],
];
function run(h, b, m) {
  const f = [], bd = body(h);
  if (!bd) return ['drawTrading not found'];
  for (const [k, w] of NEED) if (!bd.includes(k)) f.push('missing: ' + w);
  if (/fillText|UIFONT|strokeRect|fillRect/.test(bd)) f.push('fillRect/UIFONT/fillText');
  if (!/images\.merchant2 = [^\n]*SHEETS\.push\(\['merchant2', vp\]\)/.test(b) || !b.includes('container/villager2.png')) f.push('build-gui lacks villager2 sheet');
  if (!m.includes('"merchant2"')) f.push('gui.meta lacks merchant2');
  return f;
}
const base = run(src, bld, meta);
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
const brk = (h, b, m) => { total++; if (run(h, b, m).length) caught++; };
for (const [k] of NEED) brk(src.split(k).join(k.replace(/\d+/, (x) => String(+x + 1))), bld, meta);
brk(src.replace("H.drawTrading = function (c) {", "H.drawTrading = function (c) { c.fillRect(0,0,1,1);"), bld, meta);
brk(src.replace("G.text(c, 'Trades'", "c.fillText('Trades'"), bld, meta);
brk(src, bld.replace("SHEETS.push(['merchant2'", "SHEETS.push(['x'"), meta);
brk(src, bld, meta.replace('"merchant2"', '"nope"'));
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 4}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
