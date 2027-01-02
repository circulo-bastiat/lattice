#!/usr/bin/env node
// SittingScanningPhase.serverTick (.decomp): no close player after 100 ticks -> Takeoff, then a
// player within 150 -> ChargingPlayer (PhaseType field_7078) with setPathTarget at the player.
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ extra: ['07zzl_enderdragon.js'] });
const ED = M.EnderDragon;
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function run(target) {
  const d = new ED.EnderDragonEntity({ pathNodes: ED.buildPathNodes(() => 60), heightAt: () => 60,
    x: 0, y: 70, z: 0, players: () => [target] });
  d.getPhaseManager().setPhase(ED.PHASE_TYPES.byName.SittingScanning);
  for (let i = 0; i < 100; i++) d.getPhaseManager().getCurrent().serverTick();
  return d.getPhaseManager().getCurrent();
}
const cur = run({ x: 100, y: 70, z: 0 });
ok(cur.getType().name === 'ChargingPlayer', 'far player -> ChargingPlayer, got ' + cur.getType().name);
ok(cur.pathTarget && cur.pathTarget.x === 100 && cur.pathTarget.y === 70, 'charge pathTarget is the player');
// anti-vacuity: player beyond 150 -> stays Takeoff; wrong expectation must be caught
const cur2 = run({ x: 200, y: 70, z: 0 });
ok(cur2.getType().name === 'Takeoff', 'player >150 away -> Takeoff, got ' + cur2.getType().name);
breaks++; if (cur.getType().name === 'StrafePlayer') fails.push('anti-vacuity: old StrafePlayer behaviour not caught');
breaks++; if (cur2.getType().name === 'ChargingPlayer') fails.push('anti-vacuity: out-of-range wrongly charges');
if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log(`${pass} assertions, 0 failures, ${breaks} breaks caught`);
