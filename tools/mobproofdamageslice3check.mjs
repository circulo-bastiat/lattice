// #13406: breaks the slice-47-69 damage producer's own data/engine side; every break must be caught.
import { measure3, judge3, judgeCrystal, factsFor3, chainFacts, armorDealt } from './mobproof/damage-slice3.mjs';
import { measureNonLiving, loadCtx } from './mobproof/damage-slice.mjs';
const ctx = loadCtx(); let bad = 0, caught = 0; const clone = (x) => JSON.parse(JSON.stringify(x)), mod = (o, fn) => { const c = clone(o); fn(c); return c; };
const O = {}; for (const m of ['drowned', 'skeleton', 'blaze', 'spider', 'wither_skeleton', 'villager', 'magma_cube']) O[m] = await measure3(m);
const F = (m) => factsFor3(m, ctx);
for (const m of Object.keys(O)) { const r = judge3(m, F(m), O[m]); if (!r.pass) { bad++; console.log('baseline ' + m + ' wrong: ' + r.failed.join('; ')); } }
const brk = (n, m, o, f) => { const r = judge3(m, f || F(m), o); if (!r.pass) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
const hp = (rows, fn) => rows.forEach((x, i) => { x.health = fn(x.health, i, x); });
const mg = O.magma_cube, dr = O.drowned, sk = O.skeleton, bl = O.blaze, sp = O.spider, ws = O.wither_skeleton, vi = O.villager;
brk('zombie-family armor lost', 'drowned', mod(dr, (c) => { c.equipArmor = 0; }));
brk('skeleton invents armor', 'skeleton', mod(sk, (c) => { c.equipArmor = 2; }));
brk('armor ignored on melee', 'drowned', mod(dr, (c) => hp(c.melee, (h, i, x) => (h < c.melee[0].health ? h - 0.06 : h))));
brk('lava bypasses armor', 'drowned', mod(dr, (c) => hp(c.lava, (h, i) => (i > 2 ? c.melee[0].health - 4 : h))));
brk('armor reduces drowning (magma cube, the #13406 engine bug)', 'magma_cube', mod(mg, (c) => hp(c.drown, (h, i) => (i >= 45 ? c.melee[0].health - 1.12 : h))));
brk('undead drowns', 'skeleton', mod(sk, (c) => hp(c.drown, (h, i) => (i >= 45 ? c.melee[0].health - 2 : h))));
brk('living does not drown', 'villager', mod(vi, (c) => hp(c.drown, () => c.melee[0].health)));
brk('undead accepts poison', 'skeleton', mod(sk, (c) => { c.eff.poison = true; }));
brk('undead accepts regeneration', 'skeleton', mod(sk, (c) => { c.eff.regen = true; }));
brk('spider takes poison', 'spider', mod(sp, (c) => { c.eff.poison = true; }));
brk('wither skeleton takes wither', 'wither_skeleton', mod(ws, (c) => { c.eff.wither = true; }));
brk('villager refuses wither', 'villager', mod(vi, (c) => { c.eff.wither = false; }));
brk('blaze not hurt by water', 'blaze', mod(bl, (c) => hp(c.drown, () => c.melee[0].health)));
brk('blaze water damage doubled', 'blaze', mod(bl, (c) => hp(c.drown, (h, i) => (i >= 1 ? h - 1 : h))));
brk('blaze burns twice a window', 'blaze', mod(bl, (c) => hp(c.drown, (h, i) => (i >= 6 ? h - 1 : h))));
brk('blaze loses fire immunity', 'blaze', mod(bl, (c) => { c.fireImmune = false; }));
brk('knockback resistance invented', 'villager', mod(vi, (c) => { c.attrs.kbRes = 0.6; }));
brk('void harmless', 'villager', mod(vi, (c) => hp(c.void, () => c.melee[0].health)));
brk('wrong max health', 'villager', vi, { ...F('villager'), maxHealth: 21 });
brk('decomp says undead villager', 'villager', vi, { ...F('villager'), undead: true });
brk('decomp says armored skeleton', 'skeleton', sk, { ...F('skeleton'), armor: 2 });
brk('fall off by one', 'villager', mod(vi, (c) => { c.fallv[10] += 1; }));
if (armorDealt(1, 2) === 1 || Math.abs(armorDealt(1, 2) - 0.94) > 1e-6) { bad++; console.log('armorDealt formula wrong'); } else caught++;
// decomp walker: a faked tree must change the answer
const fake = { A: 'class A extends B { }', B: 'class B extends C { boolean hurtByWater() { return true; } }', C: 'class C { EntityGroup getGroup() { return EntityGroup.UNDEAD; } }' };
const cf = chainFacts('A', (c) => fake[c] ?? null); if (cf.undead && cf.hurtByWater) caught++; else { bad++; console.log('chainFacts did not read the chain'); }
if (!chainFacts('A', (c) => (fake[c] || '').replace('UNDEAD', 'DEFAULT')).undead) caught++; else { bad++; console.log('NOT CAUGHT group edit'); }
const crystal = await measureNonLiving('end_crystal'); if (!judgeCrystal(crystal).pass) { bad++; console.log('real crystal wrong ' + JSON.stringify(crystal)); }
for (const [n, o] of [['crystal survives', { ret: false, removed: false }], ['crystal hit refused', { ret: false, removed: true }]]) if (!judgeCrystal(o).pass) caught++; else { bad++; console.log('NOT CAUGHT ' + n); }
console.log(bad ? 'FAIL' : `mobproofdamageslice3check ok: ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
