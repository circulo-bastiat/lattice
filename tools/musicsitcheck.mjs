#!/usr/bin/env node
// musicsitcheck.mjs — #13582: S.ambientTick must pick MusicType from the live situation: dragon bar in the End -> DRAGON,
// open credits -> CREDITS (MinecraftClient.getMusicType). Anti-vacuity: cut each wire and see it fail.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(cut) {
  return loadEngine({ extra: ['02j_sounds.js'], dom: false, patch: (f, t) => {
    if (f !== '02j_sounds.js' || !cut) return t;
    if (!t.includes(cut[0])) throw new Error('cut not found: ' + cut[0]);
    return t.replace(cut[0], cut[1]);
  } });
}
function first(M, dim, extra) {
  const S = M.Sound; const played = []; S.play = (ev) => { played.push(ev); return null; };
  S.tracker = null; S.mooder = null;
  M.EntityList = { list: extra.dragon ? [{ bossBar: { name: 'Ender Dragon' } }] : [] };
  M.Credits = extra.credits ? { view: {} } : null;
  const P = { x: 0.5, y: 70, z: 0.5, dimension: dim, mode: 0, eyeHeight: 1.62 };
  const W = { biomeAt3: () => 'the_end', getLight: () => 15 };
  for (let i = 0; i < 200; i++) S.ambientTick({ P, W, rnd: () => 0 });
  return played.filter((e) => e.startsWith('music.'))[0] || null;
}
const M = trial();
ok(first(M, 'end', { dragon: true }) === 'music.dragon', 'dragon bar in the End -> music.dragon');
ok(first(M, 'end', {}) === 'music.end', 'End without dragon -> music.end');
ok(first(M, 'overworld', {}) === 'music.game', 'overworld -> music.game');
ok(first(M, 'overworld', { credits: true }) === 'music.credits', 'credits open -> music.credits');
const cuts = [["df = !!(eo && eo.bossBar", "df = false && !!(eo && eo.bossBar"], ["var cr = g.credits !== undefined ? !!g.credits : !!(NS.Credits && NS.Credits.view);", "var cr = false;"]];
const exp = [['end', { dragon: true }, 'music.dragon'], ['overworld', { credits: true }, 'music.credits']];
cuts.forEach((c, i) => { breaks++; const r = first(trial(c), exp[i][0], exp[i][1]); if (r !== exp[i][2]) { pass++; console.log('  ✓ break caught'); } else fails.push('anti-vacuity ' + i); });
for (const f of fails) console.log('  ✗ ' + f);
console.log(`assertions passed ..... ${pass}\nfailures ........... ${fails.length}\n${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
