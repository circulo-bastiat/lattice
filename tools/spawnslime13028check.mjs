#!/usr/bin/env node
// #13028: AUDIT-C4 spawning survivor: Spawn.RULES.slime underground branch `rnd(10) === 0` (negated -> never spawns).
import { loadEngine } from './loadsrc.mjs';

function all(mut) {
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07_world.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '07zd_slime.js'], dom: false, patch: mut ? (n, t) => (n === '07l_spawn.js' ? t.replace(mut[0], mut[1]) : t) : undefined });
  const f = [];
  const Spawn = M.Spawn, Sl = M.Slime;
  M.Diff.value = 'normal';
  Spawn.CLEAR_CHECK = false;
  Sl.isSlimeChunk = () => true;
  const rule = Spawn.RULES.slime;
  if (rule(0, 20, 0, 'spawner', () => 0) !== true) f.push('rnd==0 in slime chunk must pass');
  if (rule(0, 20, 0, 'spawner', () => 3) !== false) f.push('rnd!=0 must refuse');
  if (rule(0, 45, 0, 'spawner', () => 0) !== false) f.push('y>=40 must refuse');
  Sl.isSlimeChunk = () => false;
  if (rule(0, 20, 0, 'spawner', () => 0) !== false) f.push('non slime chunk must refuse');
  return f;
}
const A = 'if (rnd(10) === 0 && slimeChunk && y < 40)';
const cuts = [
  [A, 'if (!rnd(10) === 0 && slimeChunk && y < 40)'],
  [A, 'if (rnd(10) !== 0 && slimeChunk && y < 40)'],
  [A, 'if (rnd(10) === 0 && !slimeChunk && y < 40)'],
  [A, 'if (rnd(10) === 0 && slimeChunk && y < 400)'],
];
const base = all(); let breaks = 0;
for (const c of cuts) { if (!process.argv.includes('--nocheck') && all(c).length) breaks++; }
console.log('spawnslime13028check - baseline ' + (base.length ? 'dirty: ' + base.join('; ') : 'clean') + ', ' + breaks + ' breaks caught');
if (base.length || breaks < cuts.length) { console.log('FAIL spawnslime13028check'); process.exit(1); }
console.log('PASS spawnslime13028check - ' + breaks + ' breaks caught');
