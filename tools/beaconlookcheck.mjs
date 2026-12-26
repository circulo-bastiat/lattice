// #13267 GUI-LOOK-4: the beacon screen is drawn from beacon.png at BeaconScreen's offsets (no fillRect panel, no UIFONT).
import fs from 'node:fs';
const src = fs.readFileSync('src/15_hud.js', 'utf8');
const bld = fs.readFileSync('tools/build-gui.mjs', 'utf8');
const meta = fs.readFileSync('assets/gui.meta.json', 'utf8');
const body = (s) => { const i = s.indexOf('H.drawBeacon = function'); const j = s.indexOf('H.beaconClick = function', i); return i < 0 || j < 0 ? '' : s.slice(i, j); };
const NEED = [
  ["'beacon', [0, 0, 230, 219], ox, oy", 'background (0,0) 230x219'],
  ["['netherite_ingot', 20], ['emerald', 41], ['diamond', 63], ['gold_ingot', 86], ['iron_ingot', 108]", 'payment icon x offsets'],
  ["oy + 109 * s", 'payment icon y 109'],
  ["!q.on ? 44 : picked ? 22 : hov ? 66 : 0, 219, 22, 22", 'button states u 0/22/44/66 v 219 22x22'],
  ["[90, 220, 18, 18]", 'done tick (90,220)'], ["[112, 220, 18, 18]", 'cancel cross (112,220)'],
  ["'mob_effects', [(ei % 8) * 18", 'effect sprite 18x18'], ["q.x + 2) * s, oy + (q.y + 2)", 'icon inset +2'],
  ["ox + 62 * s", 'primary title x 62'], ["ox + 169 * s", 'secondary title x 169'], ["0xE0E0E0", 'title colour 14737632'],
];
function run(h, b, m) {
  const f = [], bd = body(h);
  if (!bd) return ['drawBeacon not found'];
  for (const [k, w] of NEED) if (!bd.includes(k)) f.push('missing: ' + w);
  if (/fillText|UIFONT|strokeRect/.test(bd)) f.push('UIFONT/fillText');
  if ((bd.match(/fillRect/g) || []).length !== 1) f.push('extra fillRect panel (only the slot highlight is allowed)');
  if (!/\['beacon', 'assets\/minecraft\/textures\/gui\/container\/beacon\.png'\]/.test(b)) f.push('build-gui lacks beacon sheet');
  if (!m.includes('"beacon"')) f.push('gui.meta lacks beacon');
  return f;
}
const base = run(src, bld, meta);
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
const brk = (h, b, m) => { total++; if (run(h, b, m).length) caught++; };
for (const [k] of NEED) brk(src.split(k).join(k.replace(/\d+/, (x) => String(+x + 1))), bld, meta);
brk(src.replace("H.drawBeacon = function (c) {", "H.drawBeacon = function (c) { c.fillRect(0,0,1,1);"), bld, meta);
brk(src.replace("g.text(c, 'Primary Power'", "c.fillText('Primary Power'"), bld, meta);
brk(src, bld.replace("['beacon', 'assets", "['x', 'assets"), meta);
brk(src, bld, meta.replace('"beacon"', '"nope"'));
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 4}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
