// #13277: no title route reaches the legacy flat create-world panel; every 'create' route is CreateWorldScreen or SelectWorldScreen.
import { readFileSync } from 'fs';
const src = readFileSync(new URL('../src/15_hud.js', import.meta.url), 'utf8');
const rules = [
  ['drawCreateWorld gone', s => !/drawCreateWorld/.test(s)],
  ['saved world sends create to SelectWorld', s => /titleView === 'create' && H\.titleHasSave && NS\.SelectWorld\) NS\.SelectWorld\.open\(\)/.test(s)],
  ['create view draws NS.CreateWorld', s => /titleView === 'create' && NS\.CreateWorld\) return NS\.CreateWorld\.draw/.test(s)],
  ['not-ready fallback is the splash fill', s => /g\.ready\) \{ c\.fillStyle = '#EF323D'/.test(s)],
  ['create keys go to CreateWorld regardless of save', s => /NS\.CreateWorld && H\.titleView === 'create'\) return NS\.CreateWorld\.key/.test(s)],
];
let bad = 0;
for (const [n, f] of rules) if (!f(src)) { console.log('FAIL titleroutecheck: ' + n); bad++; }
let caught = 0;
const breaks = [
  s => s + '\nH.drawCreateWorld = function(){};',
  s => s.replace("c.fillStyle = '#EF323D'; c.fillRect(0, 0, H.w, H.h); return;", 'return H.drawCreateWorld(c);'),
  s => s.replace("H.titleHasSave && NS.SelectWorld) NS.SelectWorld.open()", "false) 0"),
  s => s.replace("NS.CreateWorld && H.titleView === 'create') return NS.CreateWorld.key", "NS.CreateWorld && !H.titleHasSave && H.titleView === 'create') return NS.CreateWorld.key"),
];
for (const b of breaks) { const m = b(src); if (rules.some(([, f]) => !f(m))) caught++; }
if (caught !== breaks.length) { console.log('FAIL titleroutecheck: only ' + caught + '/' + breaks.length + ' breaks caught'); bad++; }
if (bad) process.exit(1);
console.log('titleroutecheck: ok, ' + rules.length + ' checks passed, ' + caught + ' breaks caught');
