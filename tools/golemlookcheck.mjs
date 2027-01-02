#!/usr/bin/env node
// golemlookcheck.mjs — AUDIT-B-6 R3: IronGolemLookGoal villager search is limited to golem box.expand(6,2,6) (.decomp IronGolemLookGoal.java).
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ extra: ['07_world.js', '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js'] });
const Ai = M.Ai;
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
M.Sky = M.Sky || {}; const _isDay = M.Sky.isDay; M.Sky.isDay = () => true;
function run(v) {
  const e = { x: 0, y: 64, z: 0, width: 1.4, height: 2.7 };
  const g = new Ai.IronGolemLookGoal(e, { random: () => 0, villagers: () => [v] });
  return !!g.canUse();
}
const V = (x, y, z) => ({ x, y, z, width: 0.6, height: 1.95 });
ok(run(V(3, 64, 0)), 'near villager found');
ok(!run(V(0, 64 + 5.5, 0)), 'villager 5.5 above (dist<6 but outside box) refused');
ok(!run(V(0, 64 - 4.5, 0)), 'villager 4.5 below refused');
ok(!run(V(7, 64, 0)), 'beyond 6 refused');
// anti-vacuity: the old sphere-only filter would accept the vertical cases
const sphere = (v) => (v.x * v.x + (v.y - 64) ** 2 + v.z * v.z) <= 36;
for (const v of [V(0, 69.5, 0), V(0, 59.5, 0)]) if (sphere(v) && !run(v)) breaks++;
console.log(fails.length ? 'FAIL  golemlookcheck — ' + fails.join('\n   x ') : `golemlookcheck: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length || breaks < 2 ? 1 : 0);
