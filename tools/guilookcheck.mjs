#!/usr/bin/env node
// guilookcheck.mjs -- #13278: vanilla screens draw via the bitmap font + sheet blits, not UIFONT/fillText/fillRect panels.
import { readFileSync } from 'node:fs';
const hud = readFileSync(new URL('../src/15_hud.js', import.meta.url), 'utf8');
// [function marker, sheet it must blit (or null), uses text]
const SCREENS = [['H.drawTrading = function', "'merchant2'"], ['H.drawHorse = function', "'horse'"], ['H.drawDebug = function', null]];
function body(src, mk) { const i = src.indexOf(mk); if (i < 0) return null; const j = src.indexOf('\n  };', i); return src.slice(i, j); }
function run(src) {
  const f = [];
  for (const [mk, sheet] of SCREENS) {
    const b = body(src, mk);
    if (b === null) { f.push(mk + ' missing'); continue; }
    if (/UIFONT/.test(b)) f.push(mk + ' uses UIFONT');
    if (/\.fillText\(/.test(b)) f.push(mk + ' calls fillText');
    if (!/(Gui|[Gg])\.text\(/.test(b)) f.push(mk + ' does not use Gui.text');
    if (sheet && !new RegExp("blit\\(c, " + sheet).test(b)) f.push(mk + ' does not blit ' + sheet);
  }
  // the merchant offer-list backdrop is the one flat rect (the 1.13 sheet has no list art); a second panel is not allowed
  const t = body(src, 'H.drawTrading = function');
  if (t && (t.match(/#c6c6c6/g) || []).length > 1) f.push('trading: extra flat panel');
  return f;
}
const base = run(hud);
if (base.length) { console.log('FAIL: ' + base.join('; ')); process.exit(1); }
const A = "    G.dim(c, H.w, H.h);\n    G.blit(c, 'merchant2'";
const ins = (x) => hud.replace(A, "    G.dim(c, H.w, H.h);\n    " + x + "\n    G.blit(c, 'merchant2'");
const breaks = [
  ins("c.font = '9px ' + UIFONT;"),
  ins("c.fillText('x', 0, 0);"),
  hud.split("G.blit(c, 'merchant2'").join("G.blit(c, 'xmerchant'"),
  ins("c.fillStyle = '#c6c6c6'; c.fillStyle = '#c6c6c6';"),
  (() => { const a = hud.indexOf('H.drawTrading = function'), z = hud.indexOf('\n  };', a); return hud.slice(0, a) + hud.slice(a, z).replace(/G\.text\(/g, 'c.nope(') + hud.slice(z); })(),
];
let caught = 0;
for (const [i, b] of breaks.entries()) if (run(b).length) caught++; else console.log("missed", i);
console.log(SCREENS.length * 3 + ' assertions, 0 failures, ' + caught + ' breaks caught');
process.exit(caught === breaks.length ? 0 : 1);
