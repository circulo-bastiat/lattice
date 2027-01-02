#!/usr/bin/env node
// endcrystalcagecheck.mjs - #13597 (AUDIT-B-10): arrows on CAGED end crystals.
// The cage is the REAL EndTerrain.generateSpike output (guarded spike: iron-bars ring + lid, 04za_end.js); the arrow is a real
// EL.spawn('arrow') driven by Cb.tickArrow. Vanilla: PersistentProjectileEntity.tick raycasts blocks first and an entity is only
// hit on [pos, blockHit], so iron bars (collision shape) stop the arrow and the crystal inside survives. Unguarded pillar = control.
//   node tools/endcrystalcagecheck.mjs [--verbose]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

const rdj = (f) => JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', f), 'utf8'));
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const okAv = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
console.log('endcrystalcagecheck -- arrows vs a caged end crystal (real generateSpike cage, real Cb.tickArrow)');

const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07d_mining.js', '07e_loot.js', '07h_entities.js',
  '14b_physics.js', '14c_raycast.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '14d_survival.js', '14j_combat.js',
  '07za_explosion.js', '07zzl_enderdragon.js', '07zzn_endcrystal.js', '07zw_mobnbt.js', '04za_end.js'];
function freshEngine() {
  const M = loadEngine({ extra: EXTRA, dom: false });
  M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
  const W = M.World, CH = M.CH;
  M.Behave.init(W); M.Entities.init(); M.EntityList.init(); M.Ai.init(); M.Spawn.init(); M.Combat.init();
  M.Explosion.init(); M.EnderDragon.init(); M.EndCrystal.init(); W.init(1);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) {
    const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c);
  }
  M.EndTerrain.init(12345n);
  return M;
}
// build a spike with the real generator; returns the crystal entity standing where the generator says it goes
function scene(guarded) {
  const M = freshEngine(), W = M.World, EL = M.EntityList;
  const spike = { centerX: 8, centerZ: 8, radius: 3, height: 70, guarded };
  const spec = M.EndTerrain.generateSpike({ get: (x, y, z) => W.getBlock(x, y, z), set: (x, y, z, s) => W.setBlock(x, y, z, s) }, spike, null, null);
  const crystal = EL.spawn('end_crystal', spec.x, spec.y, spec.z, {});
  return { M, W, EL, Cb: M.Combat, crystal, spike };
}
// fly an arrow (speed 1) from (x,y,z) along (vx,vy,vz) until it is removed or stuck; returns the arrow
function shoot(sc, x, y, z, vx, vy, vz) {
  const shooter = { type: 'skeleton', x: x - 3 * vx, y, z: z - 3 * vz, removed: false };
  const a = sc.EL.spawn('arrow', x, y, z, { vx, vy, vz, shooter });
  a.noGravity = true;   // a dead-straight line of fire: the check is about the bars, not the ballistic arc
  for (let t = 0; t < 40 && !a.removed && !a.stuck; t++) sc.Cb.tickArrow(a);
  return a;
}
const DIRS = { east: [13.5, 72, 8.5, -1, 0, 0], west: [2.5, 72, 8.5, 1, 0, 0], south: [8.5, 72, 13.5, 0, 0, -1], north: [8.5, 72, 2.5, 0, 0, 1],
               'low-east': [13.5, 71, 8.2, -1, 0, 0], top: [8.5, 80, 8.5, 0, -1, 0] };

// 1. every side of the real cage stops the arrow: crystal survives, arrow embeds in a block
for (const [name, a] of Object.entries(DIRS)) {
  const sc = scene(true);
  ok(sc.W.getBlock(10, 72, 8) !== 0 && sc.crystal.removed !== true, `${name}: the generated cage stands and the crystal is alive before the shot`);
  const arrow = shoot(sc, ...a);
  ok(sc.crystal.removed !== true, `${name}: an arrow shot at the caged crystal does NOT destroy it (iron bars stop the segment before the entity test)`);
  ok(arrow.stuck === true && arrow.removed !== true, `${name}: the arrow embeds in the cage instead of passing through`);
  ok(sc.W.getBlock(8, 71, 8) === 0, `${name}: the crystal's cell was not blown open (no explosion)`);
}

// 2. anti-vacuity: the same shots at the UNCAGED spike (control) do destroy the crystal -> the cage is what protects it
for (const [name, a] of Object.entries(DIRS)) {
  const sc = scene(false);
  const arrow = shoot(sc, ...a);
  okAv(sc.crystal.removed === true && arrow.removed === true, `${name}: same arrow, unguarded spike -> crystal destroyed and arrow consumed`);
}

// 3. anti-vacuity: removing ONE bars block from the real cage opens exactly that line of fire
{
  const sc = scene(true);
  sc.W.setBlock(10, 72, 8, 0);
  const arrow = shoot(sc, ...DIRS.east);
  okAv(sc.crystal.removed === true, 'east: with the single bars block at (10,72,8) broken the same arrow destroys the crystal');
  const sc2 = scene(true);
  sc2.W.setBlock(10, 72, 8, 0);
  shoot(sc2, ...DIRS.west);
  okAv(sc2.crystal.removed !== true, 'west: breaking the EAST bars does not open the WEST side (the test is per-face, not a global switch)');
}

// 4. a cage whose bars are replaced by air entirely is no cage (the generator's bars are the only protection)
{
  const sc = scene(true);
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 0; dy <= 3; dy++)
    if (dy > 0) sc.W.setBlock(8 + dx, 70 + dy, 8 + dz, 0);
  const arrow = shoot(sc, ...DIRS.top);
  okAv(sc.crystal.removed === true, 'top: cage cleared -> the arrow destroys the crystal');
}

console.log(`\n${pass} checks passed, ${breaks} anti-vacuity break(s) proved (${breaks} breaks caught), ${fails.length} failed`);
if (fails.length) { for (const f of fails) console.log('  x ' + f); process.exit(1); }
