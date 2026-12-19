#!/usr/bin/env node
// particlecollide13629check.mjs — #13629 (AUDIT-B-9 R11): falling_dust, campfire smoke and fishing particles run their
// own tick but still call Particle.move with collidesWithWorld=true (BlockFallingDustParticle/CampfireSmokeParticle/
// FishingParticle .decomp); the engine translated them straight through blocks. Floor stub at y=0 via Physics.clip.
import { loadEngine } from './loadsrc.mjs';
let N = 0;
function run(patch) {
  const E = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07b_behaviour.js', '07_world.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07zx_particle.js', '14j_combat.js', '14c_raycast.js'], dom: false,
    ...(patch ? { patch: (f, t) => (f === '07zx_particle.js' ? patch(t) : t) } : {}) });
  const P = E.Particle, f = [];
  const ok = (c, m) => { N++; if (!c) f.push(m); };
  try {
    P.init();
    E.Physics.clip = (x0, y0, z0, x1, y1, z1, axis, d) => (axis === 1 && d < 0 ? Math.max(d, -y0) : d);
    const r = () => 0.5;
    for (const [type, extra] of [['falling_dust', { color: [1, 1, 1] }], ['campfire_cosy_smoke'], ['fishing']]) {
      P.list.length = 0;
      const p = P.spawn(type, 0, 0.05, 0, 0, 0, 0, r, extra);
      if (!p) { ok(false, type + ' spawned'); continue; }
      p.vx = 0; p.vy = -1; p.vz = 0; p.maxAge = 100;
      P.tick();
      ok(p.y >= 0, type + ' must not sink through the floor: y=' + p.y);
    }
    P.list.length = 0;
    const d = P.spawn('falling_dust', 0, 0.05, 0, 0, 0, 0, r, { color: [1, 1, 1] });
    d.vy = -1; d.vx = d.vz = 0; d.maxAge = 100; d.rotationSpeed = 0.5; d.angle = 1; P.tick();
    P.tick();
    ok(d.angle === 0 || Math.abs(d.angle) < 1e-9 || d.onGround, 'falling dust angle zeroed on ground (angle=' + d.angle + ')');
    // generic Particle.tick branch: classes that keep collidesWithWorld=true stop at the floor; Ascending(false)/Spell etc. do not.
    for (const type of ['flame', 'lava', 'snowflake', 'end_rod', 'smoke', 'soul', 'note']) {
      P.list.length = 0;
      const g = P.spawn(type, 0, 0.05, 0, 0, 0, 0, r);
      if (!g) { ok(false, type + ' spawned'); continue; }
      g.vx = 0; g.vy = -1; g.vz = 0; g.maxAge = 100; g.gravityStrength = 0; g.velocityMultiplier = 1;
      P.tick();
      ok(g.y >= 0, type + ' (generic branch) must not sink through the floor: y=' + g.y);
    }
    for (const type of ['dust', 'dust_color_transition']) {
      P.list.length = 0;
      const g = P.spawn(type, 0, 0.05, 0, 0, 0, 0, r, { color: [1, 0, 0], toColor: [0, 0, 1], scale: 1 });
      if (!g) { ok(false, type + ' spawned'); continue; }
      g.vx = 0; g.vy = -1; g.vz = 0; g.maxAge = 100; g.velocityMultiplier = 1;
      P.tick();
      ok(g.y >= 0, type + ' must not sink through the floor: y=' + g.y);
    }
    {
      P.list.length = 0;
      const c = P.spawn('item_crack', 0, 0.05, 0, 0, 0, 0, r, 'snowball');
      if (!c) ok(false, 'item_crack spawned');
      else { c.vx = 0; c.vy = -1; c.vz = 0; c.maxAge = 100; c.gravityStrength = 0; c.velocityMultiplier = 1; P.tick(); ok(c.y >= 0, 'item_crack must not sink through the floor: y=' + c.y); }
    }
    P.list.length = 0;
    const a = P.spawn('ash', 0, 0.05, 0, 0, 0, 0, r);
    if (a) { a.vx = 0; a.vy = -1; a.vz = 0; a.maxAge = 100; a.gravityStrength = 0; a.velocityMultiplier = 1; P.tick(); ok(a.y < 0, 'ash (collidesWithWorld false) still passes through: y=' + a.y); }
    // worldEvent 2005 = BoneMealItem.createParticles: reads the block (air -> nothing), height = outline max Y, y-1 must be non-air
    {
      const W = E.World, st = E.States.stateOf('sand'), stone = E.States.stateOf('stone');
      const gb = W.getBlock; W.getBlock = (x, y, z) => (y === 4 ? st : y < 4 ? stone : 0);
      P.list.length = 0; const nAir = P.worldEvent(2005, 3, 6, 3, 0, () => 0.5);
      ok(nAir === 0 && P.list.length === 0, '2005 on air spawns nothing (' + nAir + ')');
      P.list.length = 0; const nOp = P.worldEvent(2005, 3, 4, 3, 0, () => 0.5);
      ok(nOp === 45 && P.list.every((q) => q.y >= 5), '2005 on an opaque cube: 15*3 particles one cell up (' + nOp + ')');
      W.getBlock = gb;
    }
  } catch (e) { f.push('threw: ' + e.message); }
  return f;
}
const fails = [];
const base = run(null); if (base.length) fails.push(...base);
const cuts = {
  'falling dust no collide': (t) => t.replace(/Px\.collideMove\(p, p\.vx, p\.vy, p\.vz\);         \/\/ Particle\.move: collidesWithWorld[^\n]*/, 'p.x += p.vx; p.y += p.vy; p.z += p.vz;'),
  'campfire no collide': (t) => t.replace(/Px\.collideMove\(p, p\.vx, p\.vy, p\.vz\);       \/\/ Particle\.move collides \(Campfire[^\n]*/, 'p.x += p.vx; p.y += p.vy; p.z += p.vz;'),
  'fishing no collide': (t) => t.replace(/Px\.collideMove\(p, p\.vx, p\.vy, p\.vz\);         \/\/ Particle\.move collides \(FishingParticle[^\n]*/, 'p.x += p.vx; p.y += p.vy; p.z += p.vz;'),
  'bonemeal 2005 ignores block': (t) => t.replace('if (id === 1505 || id === 2005) {', 'if (id === 1505) {'),
  'dust not tabled': (t) => t.replace('dust: true, dust_color_transition: true,', ''),
  'item_crack not tabled': (t) => t.replace('item_crack: true };', '};'),
  'generic no collide': (t) => t.replace('var pcol = Px.COLLIDES[p.type] === true;', 'var pcol = false;'),
};
let breaks = 0;
for (const [name, fn] of Object.entries(cuts)) {
  const g = run((t) => { const o = fn(t); if (o === t) throw new Error('cut did not apply: ' + name); return o; });
  if (g.length) breaks++; else fails.push('cut not noticed: ' + name);
}
if (fails.length) { console.log('particlecollide13629check FAIL\n' + fails.join('\n')); process.exit(1); }
console.log(` assertions passed .. ${N / (Object.keys(cuts).length + 1) | 0}`);
console.log(' failures ........... 0');
console.log(` breaks caught ...... ${breaks}`);
