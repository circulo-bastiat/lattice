#!/usr/bin/env node
// #13435: IronGolemWanderAroundGoal.getWanderTarget (.decomp): nextFloat f0, nextFloat <0.3 -> FuzzyTargeting.find(10,7);
// else f0<0.7 villager-first else POI-block-first, each falling back to the other, then find(10,7).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODS = []; for (const m of readFileSync(join(ROOT, 'build.mjs'), 'utf8').matchAll(/'(07[0-9a-z_]+\.js)'/g)) if (!MODS.includes(m[1])) MODS.push(m[1]);
const M = loadEngine({ extra: ['14b_physics.js', '07_world.js'].concat(MODS.filter((f) => f !== '07_world.js')) });
console.log('irongolemwander13435check — IronGolemWanderAroundGoal full getWanderTarget');
const Ai = M.Ai; let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const seq = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };
const e = { x: 0, y: 9, z: 0, despawnCounter: 0 };
function run(Goal, rolls, villagers, pois) {
  const calls = [];
  Ai.fuzzyTarget = () => { calls.push('random'); return { x: 1, y: 9, z: 1 }; };
  Ai.findTowardPositionTarget = (_e, _r, h, v, a, to) => { calls.push(to ? to.x + ',' + to.y + ',' + to.z : 'null'); return { x: 2, y: 9, z: 2 }; };
  M.Village = { canSummonGolem: () => true }; M.Poi = { occupiedPositions: () => pois };
  const g = new Goal(e, 0.6, { random: seq(0.001, ...rolls), villagers: () => villagers });
  return { r: g.canUse(), calls };
}
const V = [{ x: 5, y: 9, z: 5 }], P = [{ x: 3, y: 9, z: 3 }];
function suite(G) {
  let o = run(G, [0.1], V, P); ok(o.r && o.calls.join() === 'random', 'roll<0.3 -> random point only: ' + o.calls);
  // draws: roll(chance)=0.001, f0, second, ...
  const f = (f0, second, ...more) => run(G, [f0, second, ...more], V, P);
  o = f(0.5, 0.9, 0.0); ok(o.calls[0] === '5,9,5', 'f0<0.7: villager first: ' + o.calls);
  o = f(0.8, 0.9, 0.0, 0.0); ok(o.calls[0] === '3.5,9,3.5', 'f0>=0.7: POI block first: ' + o.calls);
  o = run(G, [0.5, 0.9, 0, 0], [], P); ok(o.calls[0] === '3.5,9,3.5', 'no villager -> POI block: ' + o.calls);
  o = run(G, [0.8, 0.9, 0, 0], V, []); ok(o.calls[0] === '5,9,5', 'no POI -> villager: ' + o.calls);
}
Ai.nextIntOf = (_e, r, n) => Math.floor(r() * n);
suite(Ai.IronGolemWanderAroundGoal);
const src = (Ai.IronGolemWanderAroundGoal.__orig || Ai.IronGolemWanderAroundGoal).toString();
const mk = (s) => new Function('Ai', 'NS', 'return ' + s)(Ai, M);
const bad = (s, label) => { breaks++; const b = fails.length; suite(mk(s)); const caught = fails.length > b; fails.length = b; ok(caught, label + ' not noticed'); if (caught) console.log(' ✓ break: ' + label + ' noticed'); };
bad(src.replace('if (f0 < 0.7)', 'if (f0 >= 0.7)'), 'branch order flipped');
bad(src.replace('if (!t) t = findRandomBlockPos();', ''), 'no POI fallback after villager');
bad(src.replace('{ x: pp.x + 0.5, y: pp.y, z: pp.z + 0.5 }', '{ x: pp.x, y: pp.y, z: pp.z }'), 'POI target not bottom-centre');
console.log((fails.length ? 'FAIL\n' + fails.map((f) => ' x ' + f).join('\n') + '\n' : '') + 'irongolemwander13435check: ' + pass + ' assertions, ' + fails.length + ' failures, ' + breaks + ' breaks caught');
process.exit(fails.length ? 1 : 0);
