#!/usr/bin/env node
// structgolden-zvillage.mjs — #14752: every piece of a zombie village (all five types) against the REAL 1.18.2 server on flat ground
// (tools/golden/structgolden-zvillage-1.18.2.json, tools/structgolden-zvillage-pregen.mjs): same template pieces, in the same creation
// order, with the same rotation and the same six-number bounding box. Flat ground removes the worldgen-height deviation, so no tolerance.
import fs from 'node:fs';
import { flatVillages, VARIANTS, TOP } from './zvillage-engine.mjs';
const G = JSON.parse(fs.readFileSync(new URL('./golden/structgolden-zvillage-1.18.2.json', import.meta.url), 'utf8'));
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const eng = {};
for (const [, biome] of VARIANTS) { const F = flatVillages(G.seed, biome); for (const r of G.rows) if (r.biome === biome) eng[biome + r.rx + ',' + r.rz] = F.start(r.rx, r.rz); }
const key = (p) => p.tpl + ' ' + p.rot + ' [' + p.bb.join(',') + ']';
function compare(rows) {
  const bad = [], n = {};
  for (const r of rows) {
    const van = r.starts.find((x) => x.id === 'village_' + r.variant), e = eng[r.biome + r.rx + ',' + r.rz];
    const at = r.variant + ' ' + r.cx + ',' + r.cz;
    if (!van || !e || e.cx !== r.cx || e.cz !== r.cz || e.name !== van.id) { bad.push(at + ': start server ' + (van && van.id) + ' engine ' + (e && e.name)); continue; }
    const vp = van.pieces.filter((p) => p.tpl).map(key), ep = e.pieces.map(key);   // a feature element (decor) has no template
    if (!vp[0].startsWith('village/' + r.variant + '/zombie/')) { bad.push(at + ': server start is not a zombie town centre: ' + vp[0]); continue; }
    const i = vp.findIndex((k, j) => k !== ep[j]);
    if (i >= 0 || vp.length !== ep.length) bad.push(at + ': piece ' + (i < 0 ? vp.length : i) + ' server ' + vp[i < 0 ? vp.length : i] + ' engine ' + ep[i < 0 ? vp.length : i] + ' (' + vp.length + ' vs ' + ep.length + ')');
    else { const a = n[r.variant] = n[r.variant] || { starts: 0, pieces: 0, zombie: 0 }; a.starts++; a.pieces += vp.length; a.zombie += vp.filter((k) => k.includes('/zombie/')).length; }
  }
  return { bad, n };
}
const base = compare(G.rows);
ok(G.top === TOP, 'golden flat height ' + G.top + ' is not the engine harness height ' + TOP);
ok(base.bad.length === 0, base.bad.length + ' of ' + G.rows.length + ' zombie villages differ: ' + base.bad.slice(0, 5).join(' | '));
for (const [v] of VARIANTS) ok(base.n[v] && base.n[v].starts >= 4 && base.n[v].zombie > 100, v + ': need >= 4 identical zombie villages with > 100 zombie pieces, got ' + JSON.stringify(base.n[v]));
const breakIt = (what, f) => { const m = JSON.parse(JSON.stringify(G.rows)); f(m.find((r) => r.variant === 'desert').starts.find((x) => x.id === 'village_desert').pieces.filter((p) => p.tpl)); if (compare(m).bad.length === 1) breaks++; else fails.push('anti-vacuity: ' + what + ' not caught'); };
breakIt('one box top moved by 1', (p) => { p[p.length - 1].bb[4]++; });
breakIt('one rotation changed', (p) => { p[5].rot = p[5].rot === 'NONE' ? 'CLOCKWISE_90' : 'NONE'; });
breakIt('one template changed', (p) => { p[7].tpl = p[7].tpl.replace('/zombie/', '/'); });
breakIt('one piece removed', (p) => { p[p.length - 1].tpl = null; });
console.log(Object.entries(base.n).map(([v, a]) => v + ': ' + a.starts + ' villages, ' + a.pieces + ' pieces (' + a.zombie + ' zombie) identical').join('; '));
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught (${G.rows.length} zombie villages vs the real 1.18.2 server)`);
for (const f of fails) console.log('  ✗ ' + f);
process.exit(fails.length ? 1 : 0);
