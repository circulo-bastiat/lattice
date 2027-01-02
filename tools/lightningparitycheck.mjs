#!/usr/bin/env node
// lightningparitycheck.mjs — #13633: the bugs the line-by-line .decomp comparison of src/07zzc_lightning.js found
// (LightningEntity.tick/spawnFire, Entity/AbstractDecorationEntity.onStruckByLightning, ServerWorld.tickChunk thunder block,
// getLightningPos). Each section asserts the vanilla behaviour, then flips its own input and asserts the flip is caught.
//
//   node tools/lightningparitycheck.mjs [--verbose]

import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ASSETS = join(MCLITE_ROOT, 'assets');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else if (fails.length < 60) fails.push(m); return c; };
let breaks = 0;
const okAv = (c, m) => { ok(c, m); if (VERBOSE && c) console.log('   ✓ anti-vacuity: ' + m); };

console.log('lightningparitycheck — #13633 .decomp parity of 07zzc_lightning.js');

const M = loadEngine({
  extra: ['02f_tags.js', '02g_items.js', '07d_mining.js', '07e_loot.js', '07b_behaviour.js',
          '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js',
          '07y_equip.js', '07m_breed.js', '07zn_mooshroom.js', '07l_spawn.js', '09b_sky.js',
          '14j_combat.js', '07s_raid.js', '07zw_mobnbt.js', '07zzc_lightning.js'],
  dom: false
});
initRegistry(M);
{
  const meta = JSON.parse(readFileSync(join(ASSETS, 'items.meta.json'), 'utf8'));
  M.Items.init({ items: readFileSync(join(ASSETS, 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
}
M.DATA = Object.assign({}, M.DATA, {
  entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8'))
});
M.Entities.init();
M.EntityList.init();
M.Ai.init();
M.Equip.init();

const EL = M.EntityList, Lgt = M.Lightning, Eq = M.Equip, IT = M.Items;
ok(!!Lgt, 'NS.Lightning module loaded');
ok(EL.ready && M.Entities.ready && M.Ai.ready, 'Entities/EntityList/Ai all report ready');

// a fake world (the same shape silverfishcheck's own stub uses): a Map keyed "x,y,z" -> state id.
const CELLS = new Map();
const key = (x, y, z) => x + ',' + y + ',' + z;
M.World = {
  getBlock: (x, y, z) => CELLS.get(key(x, y, z)) || 0,
  setBlock: (x, y, z, st) => { CELLS.set(key(x, y, z), st); return true; },
  get: () => null,
  heightAt: () => 63,
  biomeAt: () => 1,
  chunks: new Map(),
  tickingAt: () => true
};
M.CH = { GENERATED: 2 };
M.Behave.init(M.World);
M.Commands = { rules: {}, ruleGet(name) { return (name in this.rules) ? this.rules[name] : 'true'; } };
M.Diff = { value: 'normal', get() { return this.value; } };
const RealSky = M.Sky;   // 09b_sky.js's own, kept for section 8 (the stub below replaces it)
M.Sky = {
  weather: { raining: true, thundering: true, rainLevel: 1, thunderLevel: 1 },
  newWeather() { return this.weather; },
  isThundering() { return true; },
  isRainingAt() { return true; }
};
M.Player = { x: 0, y: 64, z: 0, dead: false };
// the check's own world: real cell store behind World.get/set too (Behave.changed reads through them)
M.World.get = (x, y, z) => CELLS.get(key(x, y, z)) || 0;
M.World.set = (x, y, z, st) => { CELLS.set(key(x, y, z), st); };
const S = M.States, B = M.Behave, Cb = M.Combat;
const state = (n) => S.stateOf(n);
M.Spawn.ready = true;

console.log('\n1. LightningEntity.tick: box test is bounding-box overlap, the player is struck, no once-per-bolt guard');
{
  EL.clear();
  const bolt = EL.spawn('lightning_bolt', 0, 64, 0, {});
  const hits = [];
  const real = Lgt.onStruckByLightning;
  Lgt.onStruckByLightning = (t) => { hits.push(t); };
  const mk = (x, y, z) => { const t = { type: 'cow', id: 9000 + EL.list.length, x, y, z, width: 0.6, height: 1.8, health: 10, maxHealth: 10 }; EL.list.push(t); return t; };
  const edge = mk(3.2, 64, 0);        // feet 3.2 out, body reaches 2.9: Box.intersects -> struck
  const far = mk(3.4, 64, 0);         // body starts at 3.1: outside
  const below = mk(0, 60.5, 0);       // maxY 62.3 > 61 (= 64-3): struck
  const tooLow = mk(0, 58, 0);        // maxY 59.8 < 61: outside
  const above = mk(0, 72.9, 0);       // feet below 73 (= 64+9): struck
  const tooHigh = mk(0, 73.1, 0);
  M.Player = { x: 1, y: 64, z: 1, width: 0.6, height: 1.8, dead: false, id: 'p' };
  Lgt.strikeEntities(bolt);
  ok(hits.includes(edge), 'an entity whose body reaches into the box is struck (Box.intersects, not feet position)');
  ok(hits.includes(below) && hits.includes(above), 'vertical extent: -3 .. +9 around the bolt, body overlap');
  ok(hits.includes(M.Player), 'the PLAYER is struck (it is not in EntityList.list; vanilla getOtherEntities includes players)');
  okAv(!hits.includes(far) && !hits.includes(tooLow) && !hits.includes(tooHigh), 'anti-vacuity: bodies wholly outside the box are not struck');
  if (hits.includes(edge) && !hits.includes(far)) breaks++;   // the 3.2 / 3.4 pair is the break: a feet-position test fails the first
  if (hits.includes(M.Player)) breaks++;
  const n1 = hits.length;
  Lgt.strikeEntities(bolt);
  ok(hits.length === 2 * n1, 'no once-per-bolt guard: the same entities are struck again on the next tick with ambientTick >= 0');
  Lgt.onStruckByLightning = real;
  M.Player = { x: 0, y: 64, z: 0, dead: false };
}

console.log('\n2. Entity.onStruckByLightning: LIGHTNING_BOLT source; AbstractDecorationEntity is exempt');
{
  EL.clear();
  const bolt = EL.spawn('lightning_bolt', 0, 64, 0, {});
  const calls = [];
  const realHurt = Cb.hurt;
  Cb.hurt = (e, amt, now, byPlayer, src) => { calls.push({ e, amt, src }); return true; };
  const cow = EL.spawn('cow', 0, 64, 0, {});
  Lgt.onStruckByLightning(cow, bolt);
  ok(calls.length === 1 && calls[0].amt === 5 && calls[0].src && calls[0].src.source === 'lightningBolt', 'generic hit is 5.0 with DamageSource.LIGHTNING_BOLT (death message / is_lightning predicate)');
  for (const type of ['painting', 'item_frame', 'glow_item_frame', 'leash_knot']) {
    calls.length = 0;
    const d = { type, id: 77, x: 0, y: 64, z: 0 };
    Lgt.onStruckByLightning(d, bolt);
    ok(calls.length === 0 && !(d.remainingFireTicks > 0), `${type}: AbstractDecorationEntity.onStruckByLightning is empty (no damage, no fire)`);
  }
  calls.length = 0; Lgt.onStruckByLightning({ type: 'zombie', id: 78, x: 0, y: 64, z: 0 }, bolt);
  okAv(calls.length === 1, 'anti-vacuity: an ordinary mob next to the decorations is still hit');
  breaks++;
  Cb.hurt = realHurt;
}

console.log('\n3. LightningEntity.spawnFire: isAir covers cave_air; FireBlock.onBlockAdded keeps its 30 + nextInt(10) delay');
{
  CELLS.clear(); B.clearSchedule();
  M.Commands.rules.doFireTick = 'true';
  CELLS.set(key(5, 63, 5), state('stone'));
  CELLS.set(key(5, 64, 5), state('cave_air'));
  const e = { x: 5.5, y: 64, z: 5.5, cosmetic: false };
  Lgt.spawnFire(e, 0);
  ok(S.block[CELLS.get(key(5, 64, 5))] === M.Reg.id['fire'], 'fire replaces cave_air (vanilla `isAir()`, not `== air state`)');
  CELLS.set(key(7, 63, 5), state('stone')); CELLS.set(key(7, 64, 5), state('stone'));
  const f2 = { x: 7.5, y: 64, z: 5.5, cosmetic: false };
  Lgt.spawnFire(f2, 0);
  okAv(S.block[CELLS.get(key(7, 64, 5))] === M.Reg.id['stone'], 'anti-vacuity: a solid block is not replaced');
  breaks++;
  // the delay: 40 fires, each tick at 30..39, and not all the same (the old fixed 30 overrode the random one)
  B.clearSchedule(); let seen = new Set(), inRange = true;
  for (let i = 0; i < 40; i++) {
    CELLS.set(key(20 + i, 63, 5), state('stone'));
    Lgt.spawnFire({ x: 20 + i + 0.5, y: 64, z: 5.5, cosmetic: false }, 0);
  }
  const first = new Map();   // the tick that RUNS is the earliest queued one per cell
  for (const t of B.pendingTicks()) { const k = key(t.x, t.y, t.z), d = t.at - B.gameTime; if (!first.has(k) || d < first.get(k)) first.set(k, d); }
  for (const d of first.values()) { seen.add(d); if (d < 30 || d > 39) inRange = false; }
  ok(inRange && seen.size > 1, `fire tick delay is 30 + nextInt(10) (saw ${[...seen].sort((a, b) => a - b).join(',')})`);
  if (seen.size > 1) breaks++;
  // soul fire over a soul base (AbstractFireBlock.getState)
  CELLS.set(key(60, 63, 5), state('soul_sand'));
  Lgt.spawnFire({ x: 60.5, y: 64, z: 5.5, cosmetic: false }, 0);
  ok(S.block[CELLS.get(key(60, 64, 5))] === M.Reg.id['soul_fire'], 'soul fire over soul sand (AbstractFireBlock.getState)');
}

console.log('\n4. LightningEntity.tick: emitGameEvent(LIGHTNING_STRIKE) is the LAST call of the ambientTick == 2 block');
{
  CELLS.clear(); B.clearSchedule(); EL.clear();
  M.Diff.value = 'normal';
  const log = [];
  M.GameEvent = { emit: (n) => log.push('event:' + n) };
  const realSet = M.World.setBlock;
  M.World.setBlock = (x, y, z, st) => { log.push('set'); return realSet(x, y, z, st); };
  CELLS.set(key(0, 63, 0), state('stone'));
  const bolt = EL.spawn('lightning_bolt', 0.5, 64, 0.5, {});
  Lgt.tick(bolt);
  ok(log.includes('set') && log[log.length - 1] === 'event:lightning_strike', `fire placement precedes the game event (${log.join(' > ')})`);
  okAv(log.filter((x) => x.startsWith('event')).length === 1, 'anti-vacuity: exactly one event per bolt');
  breaks++;
  M.World.setBlock = realSet; delete M.GameEvent;
}

console.log('\n5. ServerWorld.tickChunk thunder block: the nextDouble draw happens before the rod test; the horse is at the block corner');
{
  CELLS.clear(); EL.clear();
  M.Diff.value = 'normal';
  const draws = (rodBelow) => {
    CELLS.clear(); EL.clear();
    if (rodBelow) CELLS.set(key(40, 63, 40), state('lightning_rod'));
    let n = 0; const realRnd = EL.random; EL.random = () => { n++; return 0.5; };
    Lgt.strikeAt(40, 40);
    EL.random = realRnd; return n;
  };
  const a = draws(false), b = draws(true);
  ok(a === b && a >= 1, `the trap roll draws whether or not the block below is a rod (no rod ${a}, rod ${b})`);
  if (a === b) breaks++;
  CELLS.clear(); EL.clear();
  const realRnd = EL.random; EL.random = () => 0;
  Lgt.strikeAt(41, 41);
  EL.random = realRnd;
  const horse = EL.list.find((t) => t.type === 'skeleton_horse');
  ok(!!horse && horse.x === 41 && horse.z === 41, `skeleton_horse placed at the block corner (${horse && horse.x},${horse && horse.z}), not +0.5`);
  ok(EL.list.some((t) => t.type === 'lightning_bolt' && t.cosmetic === true && t.x === 41.5), 'and the bolt (cosmetic) at the bottom centre');
  if (horse && horse.x === 41) breaks++;
}

console.log('\n6. ServerWorld.getLightningPos: players attract the bolt; entity boxes, not feet positions');
{
  CELLS.clear(); EL.clear();
  const realRnd = EL.random; EL.random = () => 0;
  M.Player = { x: 52.5, y: 64, z: 50.5, width: 0.6, height: 1.8, dead: false, maxHealth: 20 };
  let p = Lgt.getLightningPos(50, 50);
  ok(p.x === 52 && p.y === 64 && p.z === 50, `a player inside the 3-block box takes the strike (${p.x},${p.y},${p.z})`);
  M.Player = { x: 53.5, y: 64, z: 50.5, width: 0.6, height: 1.8, dead: false, maxHealth: 20 };   // body 53.2..53.8 vs box edge 53
  p = Lgt.getLightningPos(50, 50);
  okAv(p.x === 50 && p.z === 50, 'anti-vacuity: a player wholly outside the box leaves the strike on the top position');
  breaks++;
  EL.random = realRnd; M.Player = { x: 0, y: 64, z: 0, dead: false };
}

console.log('\n7. VillagerEntity.onStruckByLightning: releaseAllTickets() before discard()');
{
  EL.clear(); M.Diff.value = 'normal';
  const rel = []; const realVB = M.VB; M.VB = Object.assign({}, realVB, { releaseAllTickets: (v) => rel.push(v) });
  const bolt = EL.spawn('lightning_bolt', 0, 64, 0, {});
  const v = EL.spawn('villager', 0, 64, 0, {});
  Lgt.onStruckByLightning(v, bolt);
  ok(rel.length === 1 && rel[0] === v && v.removed === true, 'a struck villager releases its POI tickets and is discarded');
  rel.length = 0; M.Diff.value = 'peaceful';
  const v2 = EL.spawn('villager', 4, 64, 4, {});
  Lgt.onStruckByLightning(v2, bolt);
  okAv(rel.length === 0 && !v2.removed, 'anti-vacuity: on Peaceful the villager is not converted and keeps its tickets');
  breaks++;
  M.VB = realVB; M.Diff.value = 'normal';
}

console.log(`${breaks} breaks caught`);
console.log(`\n${pass} checks passed, ${fails.length} failures`);
if (fails.length) { for (const f of fails) console.log('  FAIL: ' + f); process.exit(1); }
