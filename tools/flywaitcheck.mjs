#!/usr/bin/env node
// flywaitcheck.mjs — #13444 AUDIT-B-7 R6: FlightMoveControl WAIT branch keeps noGravity only where the ctor arg is true
// (BeeEntity: FlightMoveControl(this,20,true); ParrotEntity/WitherEntity: (…,false)). Anti-vacuity: breaks the table, expects the check to notice.
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ extra: ['02f_tags.js','02g_items.js','07b_behaviour.js','07_world.js','07h_entities.js','14b_physics.js','07i_entitylist.js','07q_effects.js','14j_combat.js','07k_goals.js','07m_breed.js','07n_tame.js','07t_fly.js'] });
const Fl = M.Fly; let bad = 0, caught = 0;
function idleAfterMove(type) {
  const e = { type, x: 0, y: 64, z: 0, yaw: 0, pitch: 0, onGround: false, noGravity: false };
  const mc = new Fl.MoveControl(e);
  e.noGravity = true;          // as after a MOVE_TO tick
  mc.tick();                   // nothing wanted this tick -> WAIT
  return e.noGravity;
}
const want = { bee: true, parrot: false, wither: false };
function run(q) { let n = 0; for (const t in want) if (idleAfterMove(t) !== want[t]) { n++; if (!q) console.log('FAIL ' + t + ' noGravity after WAIT = ' + !want[t]); } return n; }
bad += run();
const saved = Object.assign({}, Fl.KEEP_NO_GRAVITY);
Fl.KEEP_NO_GRAVITY.bee = false; if (run(1) > 0) caught++; else { console.log('FAIL break 1 not caught'); bad++; }
Fl.KEEP_NO_GRAVITY.bee = true; Fl.KEEP_NO_GRAVITY.parrot = true; if (run(1) > 0) caught++; else { console.log('FAIL break 2 not caught'); bad++; }
console.log(caught + ' breaks caught');
process.exit(bad ? 1 : 0);
