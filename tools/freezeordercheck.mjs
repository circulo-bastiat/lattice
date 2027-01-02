// freezeordercheck.mjs -- #14919: a mob's TicksFrozen / freeze damage update AFTER travel (.decomp LivingEntity.java:2554-2572): +1 on the tick the
// move takes it into powder snow, -2 on the tick the move takes it out. Driven through the real EL.tickMob; the travel is a scripted stand-in.
import { loadEngine } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MCLITE_ROOT } from './loadsrc.mjs';
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07b_behaviour.js', '07y_equip.js', '07_world.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07q_effects.js', '14j_combat.js'], dom: false, initReg: true });
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
M.Entities.init();
M.Items.init({ items: readFileSync(join(MCLITE_ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'items.meta.json'), 'utf8')).rawBytes });
const { Combat: Cb, Reg: R, States: St, EntityList: EL, Physics: Ph } = M;
const SNOW = R.realFirst[R.id.powder_snow] + R.defaultState[R.id.powder_snow];
let fails = 0, breaks = 0;
// powder snow fills x >= 10; the mob is at x=8 outside, x=12 inside. Moves in on tick ENTER, out on tick LEAVE.
M.World = { get: () => null, getLight: () => 0, getBlock: (x) => (x >= 10 ? SNOW : 0) };
Ph.isInWall = () => false;   // the fake world has no shapes
const ENTER = 3, LEAVE = 160;
function run(age0 = 0) {
  const e = { type: 'cow', x: 8.5, y: 64, z: 0.5, vx: 0, vy: 0, vz: 0, width: 0.6, height: 1.4, health: 100, maxHealth: 100, equip: {}, effects: {}, age: age0, onGround: true };
  let t = 0;
  const travel = Ph.travelMob;
  Ph.travelMob = (m) => { if (t === ENTER) m.x = 12.5; if (t === LEAVE) m.x = 8.5; };
  const rows = [];
  try { for (; t < 200; t++) { EL.tickMob(e); rows.push([e.frozenTicks | 0, e.health]); } } finally { Ph.travelMob = travel; }
  return rows;
}
function diff() {
  let f = 0, hp = 100;
  const rows = run();
  for (let t = 0; t < rows.length; t++) {
    f = t >= ENTER && t < LEAVE ? Math.min(140, f + 1) : Math.max(0, f - 2);
    if ((t + 1) % 40 === 0 && f >= 140) hp -= 1;
    if (rows[t][0] !== f || rows[t][1] !== hp) return `tick ${t}: frozen/health ${rows[t]} want ${f},${hp}`;
  }
  return hp < 100 ? null : 'freeze damage never reached';
}
const d = diff(); if (d) { fails++; console.log('  FAIL ' + d); }
const brk = (c, m) => { if (c) { breaks++; console.log('   ✓ break caught: ' + m); } else { fails++; console.log('  ✗ break NOT caught: ' + m); } };
{ const o = EL.tickHazards, of = EL.tickFreeze; EL.tickHazards = (e) => o(e); EL.tickFreeze = (e, moved) => { if (!moved) of(e); }; brk(!!diff(), 'counter updated before travel (the old order)'); EL.tickHazards = o; EL.tickFreeze = of; }
{ const o = Cb.touchesPowderSnow; let last = false; Cb.touchesPowderSnow = (e) => { const was = last; last = o(e); return was; }; brk(!!diff(), 'stale powder snow state'); Cb.touchesPowderSnow = o; }
console.log(`freezeordercheck: ${1 + breaks} assertions, ${fails} failures, ${breaks} breaks caught`);
process.exit(fails ? 1 : 0);
