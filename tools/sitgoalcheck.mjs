#!/usr/bin/env node
// sitgoalcheck.mjs — AUDIT-B-6 R3: SitGoal.canStart (.decomp SitGoal.java) = tamed && !water && onGround && sitting.
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ extra: ['07_world.js', '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js'] });
const Ai = M.Ai;
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function canUse(o) { const e = Object.assign({ tamed: true, inWater: false, onGround: true, sitting: true }, o); return !!new Ai.SitGoal(e).canUse(); }
ok(canUse({}), 'tamed sitting on ground starts');
ok(!canUse({ tamed: false }), 'untamed never starts');
ok(!canUse({ inWater: true }), 'in water does not start');
ok(!canUse({ onGround: false }), 'airborne does not start');
ok(!canUse({ sitting: false }), 'not sitting does not start');
ok(new Ai.SitGoal({ sitting: true }).canContinueToUse(), 'shouldContinue = isSitting (no gating)');
// anti-vacuity: a SitGoal that only reads e.sitting (the old code) must be caught
const old = function (e) { this.canUse = () => !!e.sitting; };
const oldCan = (o) => !!new old(Object.assign({ tamed: true, inWater: false, onGround: true, sitting: true }, o)).canUse();
for (const o of [{ tamed: false }, { inWater: true }, { onGround: false }]) if (oldCan(o) && !canUse(o)) breaks++;
console.log(fails.length ? 'FAIL  sitgoalcheck — ' + fails.join('\n   x ') : `sitgoalcheck: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length || breaks < 3 ? 1 : 0);
