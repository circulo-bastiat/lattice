#!/usr/bin/env node
// particle11726check.mjs - #11726 (AUDIT-MAP). SoulParticle, SnowflakeParticle, CurrentDownParticle (client/particle),
// ported from .decomp into Px.spawn / Px.tick of 07zx_particle.js. Each rule is re-run against a source mutant that cuts it.
import { loadEngine } from './loadsrc.mjs';
let N = 0;
function run(patch) {
  const E = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07b_behaviour.js', '07_world.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07zx_particle.js', '14j_combat.js', '14c_raycast.js'], dom: false,
    ...(patch ? { patch: (f, t) => (f === '07zx_particle.js' ? patch(t) : t) } : {}) });
  const P = E.Particle, f = [];
  const ok = (c, m) => { N++; if (!c) f.push(m); };
  try {
    P.init(); P.list.length = 0;
    const r = () => 0.5;
    const s = P.spawn('soul', 1, 2, 3, 0.1, 0.2, 0.3, r);
    ok(s && s.alpha === 1 && s.velocityMultiplier === 0.96 && s.maxAge === 17 && Math.abs(s.x - 1) < 1e-9, 'SoulParticle ctor: maxAge 17, alpha 1, drag .96');
    ok(Math.abs(s.vx - 0.1) < 0.01 && Math.abs(s.vy - 0.2) < 0.01, 'SoulParticle velocity = caller + jitter*0.01');
    const n = P.spawn('snowflake', 0, 0, 0, 0, 0, 0, r);
    ok(n && n.gravityStrength === 0.225 && n.red === 0.923 && n.green === 0.964 && n.blue === 0.999, 'SnowflakeParticle gravity + colour');
    ok(n.maxAge === Math.floor(16 / 0.6) + 2 && Math.abs(n.scale - 0.1 * 1.25) < 1e-9, 'SnowflakeParticle maxAge/scale');
    n.vx = n.vy = n.vz = 1; n.gravityStrength = 0; P.list.length = 0; P.list.push(n); const clip0 = E.Physics.clip; E.Physics.clip = (x0, y0, z0, x1, y1, z1, axis, d) => d; P.tick(); E.Physics.clip = clip0;   // #13629: snowflake collides; free space here
    ok(Math.abs(n.vx - 0.95) < 1e-9 && Math.abs(n.vy - 0.9) < 1e-9, 'SnowflakeParticle tick *0.95/*0.9');
    const c = P.spawn('current_down', 0, 0, 0, 0, 0, 0, r);
    ok(c && c.maxAge === 60 && c.vy === -0.05 && c.gravityStrength === 0.002, 'CurrentDownParticle ctor');
    const gb = E.World.getBlock, W = E.Reg.id.water;
    const ws = [...Array(E.States.block.length).keys()].find((i) => E.States.block[i] === W);
    E.World.getBlock = () => ws;
    P.list.length = 0; P.list.push(c); const y0 = c.y; P.tick();
    ok(P.list.length === 1 && c.y < y0 && c.age === 1, 'CurrentDownParticle sinks in water');
    E.World.getBlock = () => 0; P.tick();
    ok(P.list.length === 0, 'CurrentDownParticle dies out of water');
    E.World.getBlock = gb;
    P.list.length = 0; P.MAX = 5000;
    let sb = null; for (let i = 0; i < 1000; i++) sb = P.spawn('spore_blossom_air', 0, 0, 0, 0, 0, 0, r);
    ok(sb && sb.group === 'spore_blossom_air' && sb.gravityStrength === 0.01 && sb.maxAge >= 500 && sb.maxAge <= 1000 && Math.abs(sb.y + 0.125) < 1e-9, 'SporeBlossomAir ctor');
    ok(P.spawn('spore_blossom_air', 0, 0, 0, 0, 0, 0, r) === null && P.groupCount('spore_blossom_air') === 1000, 'ParticleGroup caps SPORE_BLOSSOM_AIR at 1000');
    P.list.length = 0;
    const bp = P.spawn('bubble_pop', 0, 0, 0, 0, 0, 0, r);
    ok(bp && bp.maxAge === 4 && Math.abs(bp.gravityStrength * 0.04 - 0.008) < 1e-9 && bp.velocityMultiplier === 1, 'BubblePopParticle ctor');
    P.tick(); ok(Math.abs(bp.vy + 0.008) < 1e-9 && Math.abs(bp.y + 0.008) < 1e-9, 'BubblePopParticle tick gravity');
    P.list.length = 0;
    const rp = P.spawn('reverse_portal', 0, 0, 0, 1, 2, 3, r);
    ok(rp && rp.maxAge === 61 && Math.abs(rp.scale - 0.1 * 0.6 * 1.5) < 1e-9, 'ReversePortalParticle ctor: maxAge 61, scale*1.5');
    P.tick(); ok(Math.abs(rp.x - 1 / 61) < 1e-9 && Math.abs(rp.z - 3 / 61) < 1e-9, 'ReversePortalParticle tick pos += v*age/maxAge');
    P.list.length = 0;
    const ls = P.spawn('large_smoke', 0, 0, 0, 0.1, 0.2, 0.3, r), sm = P.spawn('smoke', 0, 0, 0, 0.1, 0.2, 0.3, r);
    ok(ls && sm && Math.abs(ls.scale - sm.scale * 2.5) < 1e-9 && ls.maxAge === Math.round(sm.maxAge * 2.5) && ls.gravityStrength === -0.1 && ls.velocityMultiplier === 0.96, 'LargeFireSmokeParticle: FireSmoke with size 2.5 (scale, maxAge)');
    P.list.length = 0;
    const fp = P.spawn('fishing', 0, 0, 0, 0.5, 0.25, 0.125, r);
    ok(fp && fp.maxAge === 13 && fp.vx === 0.5 && fp.vy === 0.25 && fp.gravityStrength === 0, 'FishingParticle ctor: maxAge (int)(8/0.6)=13, velocity=caller');
    const m0 = fp.maxAge; P.tick();
    ok(fp.maxAge === m0 - 1 && Math.abs(fp.x - 0.5) < 1e-9 && Math.abs(fp.vx - 0.49) < 1e-9 && Math.abs(fp.vy - 0.245) < 1e-9, 'FishingParticle tick: move then *0.98, maxAge counts down');
    fp.maxAge = 1; P.tick();
    ok(P.list.length === 1 && fp.maxAge === 0, 'FishingParticle survives maxAge 1 (maxAge-- <= 0 tests the old value)');
    P.tick();
    ok(P.list.length === 0, 'FishingParticle dies when maxAge-- <= 0');
    P.list.length = 0;
    const cs = P.spawn('campfire_signal_smoke', 0, 0, 0, 0, 0.1, 0, r), cc = P.spawn('campfire_cosy_smoke', 0, 0, 0, 0, 0.1, 0, r);
    ok(cs && cc && cs.maxAge === 305 && cc.maxAge === 105 && cs.alpha === 0.95 && cc.alpha === 0.9 && Math.abs(cc.scale - 0.1 * 0.75 * 2 * 3) < 1e-9, 'CampfireSmoke ctor: maxAge 280/80+nextInt(50), alpha .95/.9, scale*3');
    ok(Math.abs(cc.vy - (0.1 + 0.001)) < 1e-6 && Math.abs(cc.gravityStrength - 3e-6) < 1e-10, 'CampfireSmoke velocity = caller + nextFloat/500, gravity 3e-6');
    P.list.length = 0; P.list.push(cc); cc.age = cc.maxAge - 60; const al0 = cc.alpha; P.tick();
    ok(Math.abs(cc.alpha - (al0 - 0.015)) < 1e-6 && cc.age === cc.maxAge - 59, 'CampfireSmoke fades 0.015/tick in the last 60 ticks');
    cc.age = cc.maxAge; P.tick();
    ok(P.list.length === 0, 'CampfireSmoke dies at maxAge');
    P.list.length = 0;
    const rd = P.spawn('dust', 0, 0, 0, 0, 0, 0, r, null, { color: [1, 0.5, 0], scale: 2 });
    ok(rd && rd.velocityMultiplier === 0.96 && rd.slide && rd.maxAge === Math.floor(8 / 0.6) * 2 | 0 && Math.abs(rd.red - 0.9 * 1 * 0.8) < 1e-9 && Math.abs(rd.green - 0.9 * 0.5 * 0.8) < 1e-9, 'RedDust ctor: darken, maxAge*scale, drag .96');
    ok(Math.abs(rd.scale - 0.15 * 0.75 * 2) < 1e-9 && rd.blue === 0, 'RedDust scale*0.75*effect scale');
    const rv = P.spawn('dust', 0, 0, 0, 1, 0, 0, r, null, { color: [1, 1, 1], scale: 1 });
    ok(Math.abs(rv.vx - 0.1) < 0.002, 'AbstractDust velocity *0.1');
    const dt = P.spawn('dust_color_transition', 0, 0, 0, 0, 0, 0, r, null, { color: [1, 0, 0], toColor: [0, 0, 1], scale: 1 });
    const c0 = P.colorOf(dt); dt.age = 5; const c1 = P.colorOf(dt);
    ok(dt.startColor && c0[0] > c1[0] && c0[2] < c1[2] && Math.abs(c0[0] - 0.8 * 0.9) < 1e-9 && Math.abs(c1[0] - 0.72 * (1 - 5 / (dt.maxAge + 1))) < 1e-9, 'DustColorTransition lerps start->end with age/(maxAge+1)');
    P.list.length = 0;
    const eg = P.spawn('enchant', 10, 20, 30, 1, 2, 3, r);
    ok(eg && eg.maxAge === 35 && Math.abs(eg.scale - 0.1 * 0.45) < 1e-9 && eg.x === 11 && eg.y === 22 && Math.abs(eg.red - 0.9 * 0.7) < 1e-9 && eg.blue === 0.7, 'EnchantGlyph ctor: start+v, maxAge 30+nextInt(10), scale, colour');
    P.tick(); const ef = 1 - 1 / 35, eq = Math.pow(1 / 35, 4);
    ok(Math.abs(eg.x - (10 + ef)) < 1e-5 && Math.abs(eg.y - (20 + 2 * ef - eq * 1.2)) < 1e-5, 'EnchantGlyph tick: start + v*(1-age/maxAge), sink');
    eg.age = 9; P.tick(); const e2 = 1 - 10 / 35, q2 = Math.pow(10 / 35, 4);
    ok(Math.abs(eg.y - (20 + 2 * e2 - q2 * 1.2)) < 1e-5, 'EnchantGlyph sink term mid-flight');
    eg.age = eg.maxAge; P.tick(); ok(P.list.length === 0, 'EnchantGlyph dies at maxAge');
    P.list.length = 0;
    const fd = P.spawn('falling_dust', 0, 0, 0, 0, 0, 0, r, null, { color: [0.2, 0.4, 0.6] });
    ok(fd && fd.maxAge === Math.floor(Math.max(Math.floor(32 / 0.6) * 0.9, 1)) && Math.abs(fd.scale - 0.15 * 0.675) < 1e-6 && fd.red === 0.2, 'FallingDust ctor: maxAge (int)(32/..)*0.9, scale*0.675');
    P.tick(); ok(Math.abs(fd.vy + 0.003) < 1e-6 && fd.age === 1, 'FallingDust tick gravity 0.003');
    fd.vy = -1; P.tick(); ok(Math.abs(fd.vy + 0.14) < 1e-6, 'FallingDust terminal velocity -0.14');
    P.list.length = 0;
    const bm = P.spawn('block_marker', 1, 2, 3, 0, 0, 0, r, null, 7);
    ok(bm && bm.maxAge === 80 && bm.gravityStrength === 0 && bm.state === 7 && P.sizeOf(bm) === 0.5, 'BlockMarker: maxAge 80, no gravity, size 0.5');
    P.tick(); ok(bm.y === 2 && bm.age === 1, 'BlockMarker hangs in place');
  } catch (e) { f.push('threw: ' + e.message); }
  return f;
}
const base = run(null);
if (base.length) { console.log('FAIL baseline: ' + base.join('; ')); process.exit(1); }
const muts = [
  ['soul drag', (t) => t.replace('gravityStrength: 0, velocityMultiplier: 0.96, alpha: 1,', 'gravityStrength: 0, velocityMultiplier: 0.9, alpha: 1,')],
  ['soul maxAge', (t) => t.replace('Math.floor(8 / (r() * 0.8 + 0.2)) + 4, scale: baseScale * 1.5', 'Math.floor(8 / (r() * 0.8 + 0.2)) + 3, scale: baseScale * 1.5')],
  ['snow gravity', (t) => t.replace('gravityStrength: 0.225', 'gravityStrength: 0.2')],
  ['snow colour', (t) => t.replace('green: 0.964', 'green: 0.9')],
  ['snow tick', (t) => t.replace('p.vy *= 0.9; p.vz *= 0.95; }   // Snow', 'p.vy *= 0.95; p.vz *= 0.95; }   // Snow')],
  ['snow maxAge', (t) => t.replace('(r() * 0.8 + 0.2)) + 2;', '(r() * 0.8 + 0.2)) + 1;')],
  ['current maxAge', (t) => t.replace('Math.floor(r() * 60) + 30', 'Math.floor(r() * 60) + 20')],
  ['current vy', (t) => t.replace("vx: 0, vy: -0.05, vz: 0, gravityStrength: 0.002", "vx: 0, vy: -0.5, vz: 0, gravityStrength: 0.002")],
  ['bubblepop maxAge', (t) => t.replace('age: 0, maxAge: 4, scale: baseScale }', 'age: 0, maxAge: 5, scale: baseScale }')],
  ['bubblepop gravity', (t) => t.replace('gravityStrength: 0.2, velocityMultiplier: 1, age: 0, maxAge: 4', 'gravityStrength: 0.1, velocityMultiplier: 1, age: 0, maxAge: 4')],
  ['revportal maxAge', (t) => t.replace('Math.floor(r() * 2) + 60', 'Math.floor(r() * 2) + 40')],
  ['revportal scale', (t) => t.replace('* 0.2 + 0.5) * 1.5,', '* 0.2 + 0.5),')],
  ['revportal tick', (t) => t.replace('p.x += p.vx * rf;', 'p.x += p.vx;')],
  ['largesmoke size', (t) => t.replace("type === 'large_smoke' ? 2.5 : 1", "type === 'large_smoke' ? 2 : 1")],
  ['largesmoke age', (t) => t.replace('* smSize)),', ')),')],
  ['fishing maxAge', (t) => t.replace("gravityStrength: 0, velocityMultiplier: 0.98, age: 0, maxAge: Math.floor(8 / (r() * 0.8 + 0.2))", "gravityStrength: 0, velocityMultiplier: 0.98, age: 0, maxAge: Math.floor(9 / (r() * 0.8 + 0.2))")],
  ['fishing drag', (t) => t.replace('p.vx *= 0.98; p.vy *= 0.98; p.vz *= 0.98;\n      } else if (p.currentDown', 'p.vx *= 0.9; p.vy *= 0.98; p.vz *= 0.98;\n      } else if (p.currentDown')],
  ['fishing death', (t) => t.replace('if (p.maxAge-- <= 0) { list.splice(i, 1); continue; }\n        Px.collideMove(p, p.vx, p.vy, p.vz);         // Particle.move collides (FishingParticle', 'if (--p.maxAge <= 0) { list.splice(i, 1); continue; }\n        Px.collideMove(p, p.vx, p.vy, p.vz);         // Particle.move collides (FishingParticle')],
  ['dust drag', (t) => t.replace('gravityStrength: 0, velocityMultiplier: 0.96, slide: true, alpha: 1,\n            red: dk', 'gravityStrength: 0, velocityMultiplier: 0.98, slide: true, alpha: 1,\n            red: dk')],
  ['dust v', (t) => t.replace('* 0.01 + (vx || 0)) * 0.1,', '* 0.01 + (vx || 0)),')],
  ['dust scale', (t) => t.replace('baseScale * 0.75 * de.scale', 'baseScale * de.scale')],
  ['dust maxAge', (t) => t.replace('* de.scale, 1) | 0', ', 1) | 0')],
  ['dust darken', (t) => t.replace('(r() * 0.2 + 0.8) * c * s', '(r() * 0.2 + 0.7) * c * s')],
  ['dust lerp', (t) => t.replace('p.maxAge + 1), s0', 'p.maxAge), s0')],
  ['campfire maxAge', (t) => t.replace('(cfSig ? 280 : 80)', '(cfSig ? 280 : 60)')],
  ['campfire fade', (t) => t.replace('Math.fround(0.015)', 'Math.fround(0.15)')],
  ['campfire scale', (t) => t.replace('scale: baseScale * 3, alpha: cfSig', 'scale: baseScale * 2, alpha: cfSig')],
  ['campfire death', (t) => t.replace('if (p.age++ < p.maxAge && !(p.alpha <= 0))', 'if (p.age++ < p.maxAge + 5 && !(p.alpha <= 0))')],
  ['enchant maxAge', (t) => t.replace('Math.floor(r() * 10) + 30', 'Math.floor(r() * 10) + 20')],
  ['enchant sink', (t) => t.replace('Math.fround(egq * Math.fround(1.2))', 'Math.fround(egq)')],
  ['enchant start', (t) => t.replace('x: x + (vx || 0), y: y + (vy || 0)', 'x: x, y: y + (vy || 0)')],
  ['falling gravity', (t) => t.replace('Math.fround(0.003), -Math', 'Math.fround(0.03), -Math')],
  ['falling terminal', (t) => t.replace('-Math.fround(0.14)', '-Math.fround(0.5)')],
  ['falling maxAge', (t) => t.replace('Math.fround(0.9)), 1) | 0', '1), 1) | 0')],
  ['group cap', (t) => t.replace('>= Px.GROUP_MAX[p.group]', '>= 1001')],
  ['spore gravity', (t) => t.replace('gravityStrength: 0.01, velocityMultiplier: 1, age: 0, maxAge: 500', 'gravityStrength: 0.1, velocityMultiplier: 1, age: 0, maxAge: 500')],
  ['marker maxAge', (t) => t.replace('age: 0, maxAge: 80, scale: 0.5 }', 'age: 0, maxAge: 60, scale: 0.5 }')],
  ['marker size', (t) => t.replace("return 0.5;         // BlockMarker", "return 0.6;         // BlockMarker")],
  ['marker gravity', (t) => t.replace("blockMarker: true, state: extra, x: x, y: y, z: z, vx: vx || 0, vy: vy || 0, vz: vz || 0,\n            gravityStrength: 0", "blockMarker: true, state: extra, x: x, y: y, z: z, vx: vx || 0, vy: vy || 0, vz: vz || 0,\n            gravityStrength: 1")],
];
let caught = 0;
for (const [name, fn] of muts) {
  const probe = (t) => { const o = fn(t); if (o === t) throw new Error('mutant did not change source (no-op): ' + name); return o; };
  let f; try { f = run(probe); } catch (e) { console.log('FAIL ' + e.message); process.exit(1); }
  if (f.length) { caught++; console.log('   ✓ cutting ' + name + ' fails: ' + f[0].slice(0, 70)); } else console.log('  FAIL cutting ' + name + ' went unnoticed');
}
console.log(` assertions passed .. ${N / (muts.length + 1) | 0}`);
console.log(` failures ........... ${muts.length - caught}`);
console.log(` breaks caught ...... ${caught}`);
process.exit(caught === muts.length ? 0 : 1);
