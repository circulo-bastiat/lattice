// #13276: menu screens (Select World, Create World, buffet, flat, title Options) draw the dirt options background, not the panorama.
import fs from 'fs';
const rd = f => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
function run(files) {
  const bad = [];
  for (const [f, src] of Object.entries(files)) {
    if (/drawPanorama/.test(src) && f !== '15m_title.js') bad.push(f + ': panorama drawn outside TitleScreen');
    if (f !== '15m_title.js' && f !== '15mp_progress.js' && !/Progress\.drawBackground/.test(src)) bad.push(f + ': no dirt background');
  }
  if (!/drawListBackground\(c, w, hh, s, L\.list\.top/.test(files['15mw_selectworld.js'])) bad.push('select world list lacks EntryListWidget background');
  if (/rgba\(0,0,0,0\.45\)/.test(files['15mw_selectworld.js'])) bad.push('flat list panel');
  const p = files['15mp_progress.js'];
  if (!/globalAlpha = 0\.5/.test(p)) bad.push('list tint 32 missing');
  if (!/createLinearGradient\(0, top \* s, 0, \(top \+ 4\) \* s\)/.test(p) || !/\(bottom - 4\)/.test(p)) bad.push('4px shadows missing');
  return bad;
}
const names = ['15mw_selectworld.js', '15mc_createworld.js', '15mf_flatcustomize.js', '15mp_progress.js'];
const good = Object.fromEntries(names.map(n => [n, rd(n)]));
good['15_hud.js'] = (rd('15_hud.js').match(/titleView === 'options'[\s\S]{0,200}/) || [''])[0];
const b0 = run(good); if (b0.length) { console.log('FAIL', b0); process.exit(1); }
let caught = 0;
const muts = [
  ['15mw_selectworld.js', s => s.replace('NS.Progress.drawBackground', 'T0.drawPanorama')],
  ['15mc_createworld.js', s => s.replace('NS.Progress.drawBackground', 'NS.Title.drawPanorama')],
  ['15mf_flatcustomize.js', s => s.replace('NS.Progress.drawBackground', 'NS.Title.drawPanorama')],
  ['15_hud.js', s => s.replace('Progress.drawBackground', 'Title.drawPanorama')],
  ['15mw_selectworld.js', s => s.replace('drawListBackground', 'x')],
  ['15mp_progress.js', s => s.replace('globalAlpha = 0.5', 'globalAlpha = 0.9')],
  ['15mp_progress.js', s => s.split('(bottom - 4)').join('(bottom - 5)')],
];
for (const [f, fn] of muts) { const m = { ...good, [f]: fn(good[f]) }; if (run(m).length) caught++; }
console.log(`menubgcheck: ${caught} breaks caught`);
process.exit(caught === muts.length ? 0 : 1);
