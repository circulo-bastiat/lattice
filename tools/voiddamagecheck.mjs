#!/usr/bin/env node
// voiddamagecheck.mjs -- #14693: the player takes void damage below bottomY-64 in all three dimensions.
//
// Drives the real P.tick + Sv.hurt with a stub Physics that only places the player. Vanilla 1.18.2:
// Entity.attemptTickInVoid (y < bottomY - 64), LivingEntity.tickInVoid damage(OUT_OF_WORLD, 4), which
// creative/spectator invulnerability does not stop (PlayerEntity.damage :820) but the 10-tick hit
// cooldown does. Anti-vacuity: each rule is broken in the source.
import { loadEngine } from './loadsrc.mjs';

const LINE = { overworld: -128, the_nether: -64, the_end: -64 };

function run(patch) {
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  const M = loadEngine({ extra: ['07_world.js', '07i_entitylist.js', '14b_physics.js', '14d_survival.js', '14_player.js'], dom: false, patch });
  const P = M.Player, real = M.Physics;
  M.Input = { uiOpen: true, locked: false, down: () => false };
  M.Physics = { tick: () => {} };
  M.Survival.tick = (e) => { if (e.invulnerable > 0) e.invulnerable--; };
  const go = (dim, y, mode, ticks) => {
    M.World.dimension = dim;
    Object.assign(P, { mode, dead: false, invulnerableGamemode: mode === 1 || mode === 3, x: 0.5, y, z: 0.5, vy: 0,
      health: 20, maxHealth: 20, absorption: 0, invulnerable: 0, lastHurt: 0 });
    for (let t = 0; t < ticks; t++) P.tick();
    return P.health;
  };
  for (const [dim, line] of Object.entries(LINE)) {
    for (const mode of [0, 1, 3]) {
      ok(go(dim, line + 0.5, mode, 30) === 20, `${dim} mode ${mode}: no damage above the void line`);
      const one = go(dim, line - 0.5, mode, 1);
      ok(one === 16, `${dim} mode ${mode}: 4 damage on the first tick, health ${one}`);
      const h = go(dim, line - 0.5, mode, 11);
      ok(h === 12, `${dim} mode ${mode}: the cooldown allows the next hit on tick 11, health ${h}`);
      go(dim, line - 0.5, mode, 60);
      ok(P.dead && P.health === 0, `${dim} mode ${mode}: dies in the void`);
    }
  }
  // below the world is void_air: nothing to stand on, even in an unloaded column
  M.Physics = real;
  M.CFG && ok(real.shapeAt(0, M.CFG.WORLD_MIN_Y - 1, 0) === null, 'no floor under the world');
  ok(real.shapeAt(0, M.CFG.WORLD_MIN_Y, 0) === real.FULL_CUBE, 'an unloaded column inside the world stays solid');
  return fails;
}

const fails = run();
const sub = (file, a, b) => (f, s) => { if (f !== file) return s; if (!s.includes(a)) throw new Error('break anchor gone: ' + a); return s.replace(a, b); };
const breaks = [
  ['the player is never ticked in the void', sub('14_player.js', "Sv.hurt(P, 'outOfWorld', 4);", '')],
  ['one void line for every dimension', sub('07i_entitylist.js', 'W.dimType().minY : -64', '-64 : -64')],
  ['creative is immune', sub('14d_survival.js', "&& type !== 'outOfWorld'", '')],
  ['the world bottom is solid', sub('14b_physics.js', 'if (y < CFG.WORLD_MIN_Y) return null;', 'if (y < CFG.WORLD_MIN_Y) return Ph.FULL_CUBE;')],
  ['no hit cooldown', sub('14d_survival.js', 'bypassInvuln: false, absolute: true', 'bypassInvuln: true, absolute: true')],
  ['creative cooldown never runs out', sub('14_player.js', 'if (P.invulnerable > 0) P.invulnerable--;', '')],
];
let caught = 0;
for (const [name, patch] of breaks) {
  if (run(patch).length) { caught++; console.log('  ✓ break caught: ' + name); } else fails.push('anti-vacuity: not caught: ' + name);
}
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`ok (${caught} breaks caught)`);
