#!/usr/bin/env node
// b2a12907bcheck.mjs — #12907 (AUDIT-B-2a): 04d's hand-typed terrain_shaper_spline clamps (offset -0.81..2.5, factor 0..8,
// jaggedness 0..1.28) equal the min_value/max_value of the terrain_shaper_spline nodes in the vanilla density_function JSON
// (.mcdata). Breaks its own source ("<n> breaks caught").
import { readFileSync, readdirSync } from 'node:fs';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const dir = MCLITE_ROOT + '.mcdata/1.18.2/data/minecraft/worldgen/density_function/overworld/';
const want = {};
(function walk(n) {
  if (!n || typeof n !== 'object') return;
  if (n.type === 'minecraft:terrain_shaper_spline') want[n.spline] = [n.min_value, n.max_value];
  for (const k in n) walk(n[k]);
})(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(dir + f, 'utf8'))));
const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function probe(E) {
  const C = E.Column, bad = [];
  for (const k of ['offset', 'factor', 'jaggedness']) {
    const w = want[k], g = C.CLAMPS && C.CLAMPS[k];
    if (!w || !g || w[0] !== g[0] || w[1] !== g[1]) bad.push(k);
  }
  return bad;
}
ok(Object.keys(want).length === 3, 'JSON has the three terrain_shaper_spline nodes, got ' + Object.keys(want));
ok(probe(loadEngine({})).length === 0, 'clamps match JSON');
for (const [what, from, to] of [['offset min', 'OFFSET_MIN = -0.81', 'OFFSET_MIN = -0.8'], ['jaggedness max', 'JAG_MAX = 1.28', 'JAG_MAX = 1.3']]) {
  let caught = false;
  try { caught = probe(loadEngine({ patch: (f, s) => f.startsWith('04d') ? s.replace(from, to) : s })).length > 0; } catch (e) { fails.push(e.message); }
  breaks += caught ? 1 : 0; ok(caught, 'anti-vacuity: ' + what);
}
console.log(`${pass} ok, ${breaks} breaks caught, ${fails.length} failed`);
for (const f of fails) console.log('FAIL ' + f);
process.exit(fails.length ? 1 : 0);
