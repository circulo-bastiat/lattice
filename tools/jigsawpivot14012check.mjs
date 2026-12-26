#!/usr/bin/env node
// #14012: vanilla PosRuleTest measures |current pos - pivot| (StructureStart.place pivot = centre x, minY, centre z of the first
// piece box). The engine measured the absolute world coordinate, so high_rampart's y-ramp (0..100 -> 0..0.05) saturated.
import { loadEngine } from './loadsrc.mjs';
import fs from 'node:fs';
const M = loadEngine({ extra: ['07l_spawn.js'], dom: false });
M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const JG = M.Jigsaw, S = M.States;
const SRC = fs.readFileSync(new URL('../src/04t_jigsaw.js', import.meta.url), 'utf8');
const rule = (axis, kind) => ({ processor_type: 'minecraft:rule', rules: [{
  input_predicate: { predicate_type: 'minecraft:always_true' }, location_predicate: { predicate_type: 'minecraft:always_true' },
  position_predicate: { predicate_type: kind || 'minecraft:axis_aligned_linear_pos', axis, min_chance: 0, max_chance: 1, min_dist: 0, max_dist: 10 },
  output_state: { Name: 'minecraft:air' } }] });
function probe(JGx) {
  const bad = [], st = S.stateOf('stone');
  const run = (spec, y, piv) => { let n = 0; for (let i = 0; i < 400; i++) if (JGx.runProcs([JGx.compileProcessor(spec, 't')], st, i, y, 3, typeof piv === 'function' ? piv(i) : piv) === 0) n++; return n; };
  // world y 90 but pivot y 90: distance 0 -> chance 0 -> never replaced (the absolute-y bug replaced everything)
  if (run(rule('y'), 90, [0, 90, 0]) !== 0) bad.push('pivot y: distance 0 must never fire');
  if (run(rule('y'), 100, [0, 90, 0]) !== 400) bad.push('pivot y: distance 10 must always fire');
  const mid = run(rule('y'), 95, [0, 90, 0]);
  if (mid < 120 || mid > 280) bad.push('pivot y: distance 5 ~ half, got ' + mid);
  if (run(rule('x'), 5, (i) => [i, 0, 0]) !== 0) bad.push('pivot x');
  if (run(rule('z'), 3, [0, 0, 3]) !== 0) bad.push('pivot z');
  return bad;
}
const base = probe(JG);
if (base.length) { console.log('FAIL baseline: ' + base.join('; ')); process.exit(1); }
const cuts = [
  ['ctx.y - (ctx.py | 0)', 'ctx.y'],
  ['ctx.x - (ctx.px | 0) : (axis', 'ctx.x : (axis'],
  ['ctx.z - (ctx.pz | 0)));   // |current', 'ctx.z));   // |current'],
  ['_ctx.py = p.pivY | 0;', '_ctx.py = 0;'],
];
let breaks = 0;
for (const [a, b] of cuts) {
  if (!SRC.includes(a)) { console.log('FAIL: cut text missing: ' + a); process.exit(1); }
  const M2 = loadEngine({ extra: ['07l_spawn.js'], dom: false, patch: (name, text) => name.endsWith('04t_jigsaw.js') ? text.replace(a, b) : text });
  M2.Gen.init(1337, Object.assign(M2.Gen.defaults(), { climate: 'vanilla' }));
  const caught = probe(M2.Jigsaw).length > 0;
  if (!caught) { console.log('FAIL: cut survived: ' + a); process.exit(1); }
  breaks++;
}
console.log(`jigsawpivot14012check: 5 assertions, 0 failures, ${breaks} breaks caught`);
