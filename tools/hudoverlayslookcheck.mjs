#!/usr/bin/env node
// hudoverlayslookcheck.mjs — #13279. Tab list / scoreboard sidebar / spectator hotbar / click prompt use the bitmap font and
// spectator_widgets.png icons at vanilla offsets (SpectatorHud, TeleportSpectatorMenu, SpectatorMenu, TeamTeleportSpectatorMenu).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => readFileSync(join(ROOT, f), 'utf8');
const slice = (s, a, b) => { const i = s.indexOf(a); if (i < 0) return ''; const j = s.indexOf(b, i); return s.slice(i, j < 0 ? i + 3000 : j); };
function run(S) {
  const f = [], no = (c, m) => { if (!c) f.push(m); };
  for (const k of ['pl', 'sb']) { no(!/monospace|fillText|UIFONT/.test(S[k]), k + ': system font used'); no(/g\.text\(/.test(S[k]), k + ': no bitmap text'); }
  const sp = slice(S.hud, 'H.drawSpectatorMenu = function', '\n  };');   // this function only: what follows it (the held map) has its own text rules
  no(!/monospace|fillText|slice\(0, ?3\)/.test(sp), 'spectator: font/abbreviation');
  for (const [id, x] of [['teleport', 0], ['team', 16], ['close', 128], ['prev', 144], ['next', 160]]) no(new RegExp(id + ': ' + x + '\\b').test(sp), 'spectator icon ' + id + ' u=' + x);
  no(/'spectator_widgets', \[ICON\[cmd\.id\], 0, 16, 16\]/.test(sp), 'spectator: 16x16 blit');
  no(/r\.x \+ 3 \* s \+ i \* 20 \* s/.test(sp) && /r\.y \+ 3 \* s/.test(sp), 'spectator: icon offset (center-90+i*20+2, y+3)');
  no(/8, 8, 8, 8/.test(sp) && /40, 8, 8, 8/.test(sp) && /12 \* s/.test(sp), 'spectator: head 8,8 + hat 40,8 at 12x12');
  no(/g\.WIDGET\.selector/.test(sp), 'spectator: selector');
  no(/ix \+ \(17 \* s\)/.test(sp) && /iy \+ 9 \* s/.test(sp), 'spectator: key label at +19-2-w, +9');
  no(/spectator_widgets/.test(S.bg), 'build-gui lacks spectator_widgets');
  const cp = slice(S.hud, 'H.drawClickPrompt = function', 'H.underwaterOverlayQuad');
  no(!/font|fillText/.test(cp) && /g\.text\(/.test(cp), 'click prompt: system font');
  return f;
}
const S = { pl: rd('src/15k_playerlist.js'), sb: rd('src/15k3_scoreboardhud.js'), hud: rd('src/15_hud.js'), bg: rd('tools/build-gui.mjs') };
const base = run(S);
if (base.length) { console.error('FAIL\n' + base.join('\n')); process.exit(1); }
const breaks = [
  ['pl', s => s + "\nc.font='9px monospace';"], ['sb', s => s.replace('g.text(', 'c.fillText(')],
  ['hud', s => s.replace('close: 128', 'close: 127')], ['hud', s => s.replace('H.drawSpectatorMenu = function (c) {', m => m + " c.fillText('x', 0, 0);")],
  ['hud', s => s.replace('r.y + 3 * s', 'r.y + 2 * s')], ['hud', s => s.replace('40, 8, 8, 8', '41, 8, 8, 8')],
  ['hud', s => s.replace("g.text(c, t, H.w * 0.5", "c.fillText(t, H.w * 0.5")], ['bg', s => s.split('spectator_widgets').join('x')],
];
let caught = 0;
for (const [k, fn] of breaks) { const T = { ...S, [k]: fn(S[k]) }; if (T[k] === S[k]) continue; if (run(T).length) caught++; else console.error('NOT caught: ' + fn); }
const total = breaks.filter(([k, fn]) => fn(S[k]) !== S[k]).length;
if (caught !== total || total < 6) { console.error('FAIL breaks ' + caught + '/' + total); process.exit(1); }
console.log('hudoverlayslookcheck OK — ' + caught + ' breaks caught');
