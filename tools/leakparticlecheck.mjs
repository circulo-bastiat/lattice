#!/usr/bin/env node
// leakparticlecheck.mjs — #13583: BlockLeakParticle family (dripping/falling/landing lava, water, honey, obsidian tear,
// dripstone; falling spore blossom), small_flame / soul_fire_flame / item_snowball, and their vanilla display-tick sources.
// Vanilla read off .decomp (BlockLeakParticle, CryingObsidianBlock, WetSpongeBlock, SporeBlossomBlock, TorchBlock, ClientWorld).
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const okAv = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
const f = Math.fround, near = (a, b) => Math.abs(a - b) < 1e-6;
const M = loadEngine({ extra: ['07zx_particle.js', '07zzc_lightning.js', '07zzv2_leaks.js'], dom: false });
const Px = M.Particle; Px.init();
const seq = (v) => { let i = 0; return () => v[i++ % v.length]; };
const sp = (t, r = 0.5) => Px.spawn(t, 1, 5, 3, 0, 0, 0, seq([r]));

// -- constants per class
let p = sp('dripping_water');
ok(p.gravityStrength === f(f(0.06) * f(0.02)) && p.maxAge === 40 && near(p.red, 0.2) && near(p.green, 0.3) && p.blue === 1, 'dripping_water: gravity .06*.02, maxAge 40, water colour');
p = sp('dripping_honey'); ok(p.maxAge === 100 && p.gravityStrength === f(f(f(0.06) * f(0.02)) * f(0.01)) && near(p.red, 0.622), 'dripping_honey: maxAge 100, x0.01 gravity');
p = sp('dripping_obsidian_tear'); ok(p.maxAge === 100 && p.obsidianTear && near(p.blue, 0.890625), 'dripping_obsidian_tear');
p = sp('falling_honey'); ok(p.gravityStrength === f(0.01) && near(p.green, 0.448), 'falling_honey gravity 0.01');
p = sp('falling_spore_blossom'); ok(p.gravityStrength === f(0.005) && near(p.green, 0.5) && p.maxAge === Math.floor(64 / f(0.5)), 'falling_spore_blossom: .005, nextBetween(.1,.9)');
p = sp('landing_honey'); ok(p.maxAge === Math.floor(128 / 0.6), 'landing_honey 128/(r*.8+.2)');
p = sp('landing_obsidian_tear'); ok(p.maxAge === Math.floor(28 / 0.6) && p.obsidianTear, 'landing_obsidian_tear 28/..');
p = sp('landing_lava'); ok(p.maxAge === Math.floor(16 / 0.6) && near(p.green, 0.2857143), 'landing_lava 16/..');
p = sp('falling_lava'); ok(p.maxAge === Math.floor(64 / 0.6) && p.gravityStrength === f(0.06), 'falling_lava 64/.., gravity .06');
okAv(sp('falling_lava').maxAge !== sp('landing_lava').maxAge, 'falling and landing lifetimes differ');
p = sp('small_flame'); const pf = sp('flame');
ok(p.type === 'flame' && p.kind === 'small_flame' && near(p.scale, pf.scale * 0.5), 'small_flame = flame x0.5');
p = sp('soul_fire_flame'); ok(p.kind === 'soul_fire_flame' && near(p.scale, pf.scale), 'soul_fire_flame = flame');
p = sp('item_snowball'); ok(p && p.type === 'item_crack', 'item_snowball is a snowball crack');
okAv(!sp('small_flame').scale || near(sp('small_flame').scale * 2, sp('soul_fire_flame').scale), 'small differs from soul');

// -- the chain, on a flat floor at y=0
M.Physics = M.Physics || {};
M.Physics.clip = (x0, y0, z0, x1, y1, z1, ax, d) => (ax === 1 && d < 0) ? Math.max(d, 0 - y0) : d;
const run = (type, y, n) => { Px.list.length = 0; const q = Px.spawn(type, 1, y, 3, 0, 0, 0, seq([0.5])); const seen = [type]; for (let i = 0; i < n; i++) { Px.tick && Px.tick(); for (const e of Px.list) if (!seen.includes(e.type)) seen.push(e.type); } return seen; };
let chain = run('dripping_water', 3, 400);
ok(chain.join() === 'dripping_water,falling_water,rain', 'dripping_water -> falling_water -> splash: ' + chain);
chain = run('dripping_lava', 3, 400); ok(chain.join() === 'dripping_lava,falling_lava,landing_lava', 'lava chain: ' + chain);
chain = run('dripping_honey', 3, 600); ok(chain.join() === 'dripping_honey,falling_honey,landing_honey', 'honey chain: ' + chain);
chain = run('dripping_obsidian_tear', 3, 600); ok(chain.join() === 'dripping_obsidian_tear,falling_obsidian_tear,landing_obsidian_tear', 'obsidian chain: ' + chain);
chain = run('dripping_dripstone_lava', 3, 400); ok(chain.join() === 'dripping_dripstone_lava,falling_dripstone_lava,landing_lava', 'dripstone lava chain: ' + chain);
chain = run('dripping_dripstone_water', 3, 400); ok(chain.join() === 'dripping_dripstone_water,falling_dripstone_water,rain', 'dripstone water chain: ' + chain);
okAv(run('falling_spore_blossom', 3, 300).join() === 'falling_spore_blossom', 'spore blossom ends with no next particle');
// dripping lasts exactly maxAge+1 ticks then spawns the next
Px.list.length = 0; Px.spawn('dripping_water', 1, 3, 3, 0, 0, 0, seq([0.5]));
let t = 0; while (Px.list.length && Px.list[0].type === 'dripping_water' && t < 100) { Px.tick(); t++; }
ok(t === 41, 'dripping_water turns into falling on tick 41 (got ' + t + ')');
// lava dripping colour by age: after 1 tick maxAge 39 at the colour step
Px.list.length = 0; const dl = Px.spawn('dripping_lava', 1, 3, 3, 0, 0, 0, seq([0.5])); Px.tick();
ok(dl.red === 1 && near(dl.green, 16 / (40 - 40 + 16)) && near(dl.blue, 4 / (40 - 40 + 8)), 'dripping_lava colour from age');

// -- sources
const got = []; Px.spawn = (n, x, y, z) => { got.push({ n, x, y, z }); return {}; };
let blocks = {}; const key = (x, y, z) => x + ',' + y + ',' + z;
M.World = { getBlock: (x, y, z) => blocks[key(x, y, z)] || 0, biomeAt3: () => 0 };
const Lk = M.Leaks, S = M.States;
const co = S.stateOf('crying_obsidian'), air = 0;
const rr = (v) => seq(v);
// crying obsidian: nextInt(5)==0 (r<0.2), face = floor(r*6): 0=DOWN
got.length = 0;
ok(Lk.cryingObsidian(10, 20, 30, rr([0.1, 0.0, 0.25, 0.5, 0.75])) === 1 && got[0].n === 'dripping_obsidian_tear', 'crying obsidian: down face emits');
ok(near(got[0].x, 10.25) && near(got[0].y, 20 + 0.5 - 0.6) && near(got[0].z, 30.5), 'down face: x,z random, y = 0.5 - 0.6');
ok(Lk.cryingObsidian(10, 20, 30, rr([0.5])) === 0, 'roll above 1/5: nothing');
ok(Lk.cryingObsidian(10, 20, 30, rr([0.1, 0.2])) === 0, 'UP face never drips');
blocks[key(10, 19, 30)] = S.stateOf('stone'); blocks[key(10, 20, 30)] = co; got.length = 0;
ok(Lk.cryingObsidian(10, 20, 30, rr([0.1, 0.0, 0.5, 0.5, 0.5])) === 0, 'a full solid face below blocks it');
okAv(Lk.cryingObsidian(10, 20, 30, rr([0.1, 0.0, 0.5, 0.5, 0.5])) === 0 && got.length === 0, 'blocked drip spawned nothing');
// wet sponge east face
blocks = {}; got.length = 0;
ok(Lk.wetSponge(0, 0, 0, rr([0.9, 0.5, 0.5, 0.5])) === 1 && got[0].n === 'dripping_water' && near(got[0].x, 1) && near(got[0].y, 0.4) && near(got[0].z, 0.5), 'wet sponge east: x+1, y+r*0.8, z+r');
got.length = 0; Lk.wetSponge(0, 0, 0, rr([0.1, 0.5, 0.5]));
ok(near(got[0].y, -0.05) && near(got[0].x, 0.5), 'wet sponge down: y-0.05');
got.length = 0; Lk.wetSponge(0, 0, 0, rr([0.4, 0.5, 0.5, 0.5]));
ok(near(got[0].z, 0.05), 'wet sponge north: z+0.05');
// spore blossom
got.length = 0; Lk.sporeBlossom(4, 9, 7, rr([0.25, 0.75]));
ok(got[0].n === 'falling_spore_blossom' && near(got[0].x, 4.25) && near(got[0].y, 9.7) && near(got[0].z, 7.75), 'spore blossom: x+r, y+0.7, z+r');
// torches
got.length = 0; blocks[key(0, 0, 0)] = S.stateOf('soul_torch');
ok(Lk.torch(S.stateOf('soul_torch'), 0, 0, 0, rr([0.5])) === 2 && got[0].n === 'smoke' && got[1].n === 'soul_fire_flame' && near(got[1].y, 0.7), 'soul_torch: smoke + soul_fire_flame at y+0.7');
got.length = 0; Lk.torch(S.stateOf('torch'), 0, 0, 0, rr([0.5])); ok(got[1].n === 'flame', 'torch: flame');
got.length = 0; Lk.torch(S.stateOf('stone'), 0, 0, 0, rr([0.5])); okAv(got.length === 0, 'stone: nothing');
// leaves in rain
got.length = 0; const hr = Lk.hasRain; Lk.hasRain = () => true;
got.length = 0; ok(Lk.leaves(2, 10, 2, rr([1 / 15 + 0.01, 0.25, 0.75])) === 1 && got[0].n === 'dripping_water' && near(got[0].y, 9.95), 'leaves in rain: nextInt(15)==1 -> y-0.05');
Lk.hasRain = () => false; got.length = 0; ok(Lk.leaves(2, 10, 2, rr([1 / 15 + 0.01, 0.25, 0.75])) === 0, 'no rain: nothing');
Lk.hasRain = hr;
// fluid drip: leak under a full block ceiling
const full = { min: 0, max: 1, minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
M.Weather = M.Weather || {}; M.Weather.fluidOf = (st) => st === 77 ? [1, 8] : [0, 0];
got.length = 0; const shp = (x, y, z) => (y === 11 ? full : null);
got.length = 0; blocks[key(5, 10, 5)] = 3;
ok(Lk.leakBelow(5, 11, 5, 3, 'dripping_water', false, rr([0.25, 0.75]), shp) === 1 && near(got[0].y, 10.95) && near(got[0].x, 5.25), 'water over a floor under... y-0.05 under a full block with air below it');
got.length = 0; ok(Lk.leakBelow(5, 11, 5, 3, 'dripping_lava', false, rr([0.5]), (x, y) => (y === 11 || y === 10 ? full : null)) === 0, 'full block on a full block: no leak');
okAv(got.length === 0, 'no leak spawned');

console.log(fails.join('\n'));
console.log(`${pass + breaks} assertions, ${fails.length} failures, ${breaks} breaks caught`);
console.log(`${breaks} breaks caught (of ${breaks})`);
process.exit(fails.length ? 1 : 0);
