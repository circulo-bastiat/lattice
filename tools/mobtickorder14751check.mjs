#!/usr/bin/env node
// mobtickorder14751check.mjs -- #14751: EL.tickMob order and the hazard tables against .decomp LivingEntity/Entity.
// Real path: EL.spawn + EL.tickOne. Every row would fail on the pre-fix code.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

const MCL = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07b_behaviour.js', '07c_blockentity.js', '07h_entities.js',
  '07i_entitylist.js', '07q_effects.js', '09c_weather.js', '14b_physics.js', '14j_combat.js'], dom: false });
const rdj = (f) => JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', f), 'utf8'));
MCL.Items.init({ items: readFileSync(join(MCLITE_ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: rdj('items.meta.json').rawBytes });
MCL.DATA = Object.assign({}, MCL.DATA, { entities: rdj('entities.json') });
const S = MCL.States, EL = MCL.EntityList, Ph = MCL.Physics, Cb = MCL.Combat;
const st = (n) => S.stateOf(n) | 0;
const cells = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
const W = { getBlock: (x, y, z) => (y === 9 ? st('stone') : (cells.get(key(x, y, z)) | 0)), setBlock(x, y, z, id) { cells.set(key(x, y, z), id); return true; }, canSurvive: () => true, getLight: () => 0 };
MCL.World = W;
const SHAPED = () => new Set([st('stone'), st('soul_sand'), st('farmland')]);
const solid = SHAPED();
Ph.shapeAt = (x, y, z) => { const b = W.getBlock(x, y, z); return !solid.has(b) ? null : (b === st('stone') ? Ph.FULL_CUBE : [[0, 0, 0, 1, 0.875, 1]]); };
Ph.solidAt = (x, y, z) => Ph.shapeAt(x, y, z) !== null;
Ph.blockAt = (x, y, z) => W.getBlock(Math.floor(x), Math.floor(y), Math.floor(z));
MCL.Entities.init(); MCL.Behave.init(null); EL.init(); if (Cb.init) Cb.init();

const fails = []; let pass = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
function mob(type, x, y, z) { cells.clear(); EL.clear(); const e = EL.spawn(type, x, y, z, {}); e.aiDisabled = false; e.ai = { tick: () => {} }; e.onGround = true; return e; }

function suffocation() {
  const e = mob('pig', 0.5, 10, 0.5); const h = e.health;
  cells.set(key(0, 10, 0), st('stone')); EL.tickOne(e);
  return { dmg: h - e.health, hurtTime: e.hurtTime };
}
let r = suffocation();
ok(r.dmg === 1 && r.hurtTime === Cb.HURT_DURATION - 1, 'in-wall: 1 damage, HurtTime 9 on the hit tick, got ' + JSON.stringify(r));

function eyeIn(type, block, y) {
  const e = mob(type, 0.5, y, 0.5); cells.set(key(0, 10, 0), st(block));
  const h = e.health; EL.suffocate(e); return h - e.health;
}
// spider eye 0.65 of height 0.9: feet at 9.3 -> eye 9.95 (stone floor row), not 0.85*0.9 = 10.065 (inside the cell at y 10)
ok(eyeIn('spider', 'stone', 9.3) === 1 && Ph.isInWall({ x: 0.5, y: 9.3, z: 0.5, width: 1.4, height: 0.9 }) === true, 'spider eye sample');
{ const e = mob('spider', 0.5, 10.3, 0.5); cells.set(key(0, 11, 0), st('stone')); const h = e.health; EL.suffocate(e); ok(h === e.health, 'spider eye 10.95 is below the block at y 11 (0.85*h would reach 11.065)'); }
ok(eyeIn('silverfish', 'soul_sand', 10.5) === 1, 'soul sand suffocates below its 14/16 top');
ok(eyeIn('silverfish', 'farmland', 10.5) === 1, 'farmland suffocates');

function snap(type) { const e = mob(type, 0.5, 10, 0.5); e.vx = 0.002; EL.tickOne(e); return e.x - 0.5; }
ok(snap('pig') === 0, 'a mob velocity under 0.003 snaps to 0 before travel');

function burn() {
  const e = mob('pig', 0.5, 10, 0.5); const h = e.health; e.remainingFireTicks = 100; EL.tickOne(e);
  return { dmg: h - e.health, hurtTime: e.hurtTime };
}
r = burn();
ok(r.dmg === 1 && r.hurtTime === Cb.HURT_DURATION - 1, 'on fire: HurtTime 9 on the hit tick, got ' + JSON.stringify(r));

// #14920: every baseTick hit precedes the countdown: HurtTime 9 and timeUntilRegen max-1 on the hit tick
const WANT = JSON.stringify({ dmg: true, hurtTime: Cb.HURT_DURATION - 1, inv: Cb.INVULNERABLE_TICKS - 1 });
function hitOn(kind) {
  const e = mob('pig', 0.5, 10, 0.5);
  if (kind === 'lava') { cells.set(key(0, 10, 0), st('lava')); EL.tickOne(e); }   // the first baseTick only primes lava
  if (kind === 'drown') { cells.set(key(0, 10, 0), st('water')); e.air = -19; }
  if (kind === 'wall') cells.set(key(0, 10, 0), st('stone'));
  const h = e.health; EL.tickOne(e);
  return JSON.stringify({ dmg: h > e.health, hurtTime: e.hurtTime, inv: e.invulnerableTime });
}
for (const k of ['lava', 'drown', 'wall']) ok(hitOn(k) === WANT, k + ' hit: want ' + WANT + ', got ' + hitOn(k));

{ // sun burn: the fire half already ran this tick, so ignition itself deals nothing
  const e = mob('zombie', 0.5, 10, 0.5), keep = Cb.tickDaylightBurn, h = e.health;
  Cb.tickDaylightBurn = (m) => { Cb.igniteForSeconds(m, 8); return true; };
  EL.tickOne(e); Cb.tickDaylightBurn = keep;
  ok(e.health === h && e.remainingFireTicks === 160, 'sun ignition: no damage on the ignite tick, got ' + (h - e.health) + ' fire ' + e.remainingFireTicks);
}

// anti-vacuity: break what each section reads and expect the section to notice
function broke(f) { if (f()) breaks++; else fails.push('anti-vacuity: break not caught ' + f); }
broke(() => { const k = EL.suffocate; EL.suffocate = () => false; const x = suffocation(); EL.suffocate = k; return x.dmg !== 1; });
broke(() => { const k = Cb.eyeHeightOf; Cb.eyeHeightOf = () => 3; const x = eyeIn('silverfish', 'soul_sand', 10.5); Cb.eyeHeightOf = k; return x === 0; });
broke(() => { const k = Ph.SUFFOCATES_SHORT; Ph.SUFFOCATES_SHORT = {}; const x = eyeIn('silverfish', 'soul_sand', 10.5); Ph.SUFFOCATES_SHORT = k; return x === 0; });
broke(() => { const k = EL.VEL_CUT; EL.VEL_CUT = 0; const x = snap('pig'); EL.VEL_CUT = k; return x !== 0; });
broke(() => { const t = Cb.tickEntity; Cb.tickEntity = () => {}; const x = burn(); Cb.tickEntity = t; return x.dmg !== 1; });

for (const k of ['lava', 'drown', 'wall']) broke(() => { const t = Cb.tickEntity; Cb.tickEntity = (e, hits) => { t(e); if (hits) hits(e); }; const x = hitOn(k); Cb.tickEntity = t; return x !== WANT; });   // the pre-#14920 order
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `mobtickorder14751check: ${pass} passed, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
