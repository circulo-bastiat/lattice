#!/usr/bin/env node
// sitgoalcheck.mjs — AUDIT-B-6 R3: SitGoal.canStart (.decomp SitGoal.java) = tamed && !water && onGround && sitting.
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ extra: ['07_world.js', '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '14j_combat.js', '14d_survival.js'] });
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
// #14659: a zombie's blow on the owner keeps a not-yet-sitting mob up while the owner is within 12 blocks
const P = M.Player = { x: 0, y: 64, z: 0, health: 20, maxHealth: 20, invulnerable: 0, lastHurt: 0, effects: null };
const zombie = { type: 'zombie', x: 1, y: 64, z: 0, health: 20 };
const wolf = (dx) => ({ owner: 'player', x: dx, y: 64, z: 0 });
ok(canUse(wolf(5)), 'unhurt owner: sits');
ok(M.Survival.hurt(P, 'mob', 3, zombie), 'zombie hit lands');
const hurtNear = canUse(wolf(5));
ok(!hurtNear, 'owner 5 away and just hit: does not sit');
ok(canUse(wolf(20)), 'owner 20 away: sits');
ok(!canUse(wolf(11.9)) && canUse(wolf(12)), 'strictly under 12 blocks');
zombie.dead = true; ok(canUse(wolf(5)), 'dead attacker is forgotten'); zombie.dead = false;
for (let i = 0; i < 100; i++) M.Survival.tick(P);
ok(!canUse(wolf(5)), 'still remembered after 100 ticks');
M.Survival.tick(P);
ok(canUse(wolf(5)), 'forgotten after more than 100 ticks');
// anti-vacuity: a SitGoal that only reads e.sitting (the old code) must be caught
const old = function (e) { this.canUse = () => !!e.sitting; };
const oldCan = (o) => !!new old(Object.assign({ tamed: true, inWater: false, onGround: true, sitting: true }, o)).canUse();
for (const o of [{ tamed: false }, { inWater: true }, { onGround: false }]) if (oldCan(o) && !canUse(o)) breaks++;
if (oldCan(wolf(5)) && !hurtNear) breaks++;
console.log(fails.length ? 'FAIL  sitgoalcheck — ' + fails.join('\n   x ') : `sitgoalcheck: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length || breaks < 4 ? 1 : 0);
