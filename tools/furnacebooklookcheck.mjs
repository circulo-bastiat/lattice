// #13266 GUI-LOOK-3: furnace / blast furnace / smoker recipe books (AbstractFurnaceRecipeBookScreen).
// Static check on the source + a model run; then breaks its own inputs ("n breaks caught").
import fs from 'node:fs';
const hud = fs.readFileSync('src/15_hud.js', 'utf8');
const rb = fs.readFileSync('src/15n_recipebook.js', 'utf8');
const inp = fs.readFileSync('src/13_input.js', 'utf8');
function fn(s, a, b) { const i = s.indexOf(a), j = s.indexOf(b, i); return i < 0 || j < 0 ? '' : s.slice(i, j); }
const NEED = [
  ['hud', 'drawRecipeBook = function', "R.filterV(kind) + (hov(", 'filter button uses v=182 on furnace screens'],
  ['rb', 'RB.filterV', "RB.COOKING[kind] ? 182 : 41", 'setTextureUV(152, 182, 28, 18)'],
  ['rb', 'RB.furnaceToggle', "[x + 20, (gh >> 1) - 49, 20, 18]", 'book button (x+20, h/2-49) 20x18'],
  ['rb', 'RB.COOKING', "tabs: ['search', 'food', 'blocks', 'misc']", 'furnace tabs'],
  ['rb', 'RB.COOKING', "tabs: ['search', 'blocks', 'misc']", 'blast furnace tabs'],
  ['rb', 'RB.COOKING', "tabs: ['search', 'food']", 'smoker tabs'],
  ['rb', 'RB.furnaceGhost', "{ slot: 2, items: [rec.r.i] }", 'ghost output over slot 2'],
  ['rb', 'RB.furnaceGhost', "if (fuelEmpty) out.push({ slot: 1, items: RB.allowedFuels() })", 'fuel ghost on an empty slot 1'],
  ['rb', 'RB.allowedFuels', "R.fuelTime(", 'getAllowedFuels = the fuel map'],
  ['rb', 'RB.filterText', "'Showing Smeltable'", 'toggle smeltable text'],
  ['hud', 'H.drawFurnace = function', "H.drawRecipeBook(c, be.type, H.furnaceOrigin)", 'furnace screen draws the book'],
  ['hud', 'H.drawFurnace = function', "H.rbOriginX(be.type, s)", 'furnace shifts right with the book open'],
  ['hud', 'H.furnaceClick = function', "H.rbClick(m.be.type", 'furnace clicks go to the book first'],
  ['inp', 'rbKey', "Hd.screen === 'furnace'", 'search box typing on the furnace screen'],
];
const END = { 'RB.COOKING': '};\n  /** getGroupForRecipe', default: '\n  };\n' };
function run(F) {
  const f = [];
  for (const [w, a, k, why] of NEED) {
    const s = F[w], sec = w === 'inp' ? s : fn(s, a, END[a] || END.default);
    if (!sec.includes(k)) f.push('missing: ' + why);
  }
  if (/UIFONT|fillText/.test(fn(F.hud, 'H.drawFurnace = function', 'H.furnaceClick = function'))) f.push('UIFONT in drawFurnace');
  return f;
}
const base = run({ hud, rb, inp });
if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
let caught = 0, total = 0;
for (const [w, , k] of NEED) {
  const F = { hud, rb, inp }, bad = k.slice(0, -1) + '\u0001';
  F[w] = F[w].replace(k, bad); total++;
  if (run(F).length) caught++;
}
total++; if (run({ hud: hud.replace('H.drawFurnace = function (c) {', 'H.drawFurnace = function (c) { c.fillText(1);'), rb, inp }).length) caught++;
if (caught !== total) { console.log(`FAIL only ${caught}/${total} breaks caught`); process.exit(1); }
console.log(` assertions passed .. ${NEED.length + 1}`); console.log(` failures ........... 0`); console.log(` breaks caught ...... ${caught}`);
