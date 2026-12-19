// #13264 GUI-LOOK-1: the recipe book is drawn from recipe_book.png / recipe_button.png at vanilla's UVs.
// Static check on H.drawRecipeBook's source + the built sheet list; then breaks its own inputs ("n breaks caught").
import fs from 'node:fs';
const src = fs.readFileSync('src/15_hud.js', 'utf8');
const bld = fs.readFileSync('tools/build-gui.mjs', 'utf8');
const meta = JSON.parse(fs.readFileSync('assets/gui.meta.json', 'utf8'));
const metaTxt = JSON.stringify(meta);
function body(s) { const i = s.indexOf('H.drawRecipeBook = function'); const j = s.indexOf('H.drawInventory = function', i); return i < 0 || j < 0 ? '' : s.slice(i, j); }
// every blit the vanilla widgets make (RecipeBookWidget/AnimatedResultButton/RecipeGroupButtonWidget/ToggleButtonWidget/RecipeBook results)
const NEED = [
  ["'recipe_book', [1, 1, 147, 166]", 'book panel (1,1) 147x166'],
  ["153 + (sel ? 35 : 0), 2, 35, 27", 'tab sprite (153,2) 35x27, pressed +35'],
  ["152 + (rb.filter ? 28 : 0), R.filterV(kind) + (", 'filter toggle (152,41), +28 pressed, +18 hover'],
  ["29 + (rb.state(col) === 'green' ? 0 : 25), 206 + (multi ? 25 : 0), 25, 25", 'result frame (29,206) 25x25'],
  ["[1, 208 + (", 'next arrow (1,208)'], ["[14, 208 + (", 'prev arrow (14,208)'],
  ["'recipe_button', [0, hov(", 'book toggle recipe_button.png (0,0) hover v19'], ["? 19 : 0, 20, 18]", 'hover offset 19, 20x18'],
  ["tx + 9 + off, ty + 5", 'single tab icon +9,+5'], ["tx + 3 + off, ty + 5", 'two icons +3'], ["tx + 14 + off, ty + 5", 'two icons +14'],
  ["'compass'", 'compass'], ["'iron_axe', 'golden_sword'", 'equipment icons'], ["'lava_bucket', 'apple'", 'misc icons'], ["'bricks'", 'bricks'], ["'redstone'", 'redstone'],
];
function run(h, b, m) {
  const f = [], bd = body(h);
  if (!bd) return ['drawRecipeBook not found'];
  for (const [k, w] of NEED) if (!bd.includes(k)) f.push('missing: ' + w);
  if (/fillRect|strokeRect|UIFONT|fillText/.test(bd.replace(/\/\/ ghost recipe[\s\S]*$/, '').replace(/\/\/.*$/gm, ''))) f.push('panel/UIFONT draw present');
  if (!/SHEETS\.push\(\[n, rp\]\)/.test(b) || !b.includes("'recipe_book', 'recipe_button'")) f.push('build-gui lacks the sheets');
  if (!m.includes('"recipe_book"') || !m.includes('"recipe_button"')) f.push('gui.meta lacks the sheets');
  return f;
}
const base = run(src, bld, metaTxt);
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
const brk = (h, b, m) => { total++; if (run(h, b, m).length) caught++; else 0; };
for (const [k] of NEED) brk(src.replace(k, /\d/.test(k) ? k.replace(/\d+/, (x) => String(+x + 1)) : k.replace("'", "'Z")), bld, metaTxt);
brk(src.replace('H.drawRecipeBook = function (c, kind, o) {', 'H.drawRecipeBook = function (c, kind, o) { c.fillRect(0,0,1,1);'), bld, metaTxt);
brk(src.replace("g.text(c, 'Search...'", "c.fillText('Search...'"), bld, metaTxt);
brk(src, bld.replace("'recipe_book', 'recipe_button'", "'x'"), metaTxt);
brk(src, bld, metaTxt.replace('"recipe_button"', '"nope"'));
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 4}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
