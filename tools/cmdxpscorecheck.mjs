#!/usr/bin/env node
// cmdxpscorecheck.mjs — #13575: /xp add <n> points adds to the player's Score (PlayerEntity.addExperience -> addScore), levels/set do not; death screen shows it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MCLITE_ROOT } from './loadsrc.mjs';

const src = readFileSync(join(MCLITE_ROOT, 'src/14d_survival.js'), 'utf8');
const hud = readFileSync(join(MCLITE_ROOT, 'src/15_hud.js'), 'utf8');
let pass = 0; const fails = []; let breaks = 0;
function load(s, h) {
  const NS = {}; new Function('MCL', s)(NS);
  const H = {}; try { new Function('MCL', 'H', (h.match(/H\.deathScore = [^\n]*/) || [''])[0].replace('H.deathScore', 'H.deathScore'))(NS, H); } catch (e) { /* */ }
  return { Sv: NS.Survival, ds: H.deathScore };
}
function scenario(s, h) {
  const { Sv, ds } = load(s, h); const o = [];
  const e = {}; Sv.init(e);
  Sv.addXp(e, 10); Sv.addXp(e, 20); o.push(ds(e) === 30);
  Sv.addLevels(e, 5); o.push(ds(e) === 30);             // levels: no score
  Sv.setLevelKeepBar(e, 1); o.push(ds(e) === 30);       // set levels / spending: score kept
  Sv.addXp(e, -4); o.push(ds(e) === 26);                // negative add subtracts (addScore(-4))
  const f = {}; Sv.init(f); o.push(ds(f) === 0);        // fresh/respawned player
  return o;
}
const good = scenario(src, hud);
good.forEach((c, i) => c ? pass++ : fails.push('row ' + i));
const mutants = [
  [src.replace('e.score = (e.score | 0) + points;', ''), hud],
  [src, hud.replace('return (P && P.score) | 0;', 'return (P && P.xpTotal) | 0;')],
  [src.replace('e.score = (e.score | 0) + points;', 'e.score = (e.score | 0) + Math.abs(points);'), hud],
];
for (const [s, h] of mutants) { breaks++; let r; try { r = scenario(s, h); } catch (e) { r = [false]; } if (r.every(Boolean)) fails.push('anti-vacuity: mutant survived'); }
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
