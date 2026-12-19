// #13404: breaks the damage-slice producer's own data/engine side; every break must be caught.
import { measure, measureNonLiving, judge, judgeNonLiving, factsFor, loadCtx } from './mobproof/damage-slice.mjs';
const ctx = loadCtx(); let bad = 0, caught = 0;
const clone = (x) => JSON.parse(JSON.stringify(x));
const base = await measure('chicken'), imm = await measure('ghast'), cow = await measure('cow');
const F = (m) => factsFor(m, ctx);
for (const [m, o] of [['chicken', base], ['ghast', imm], ['cow', cow]]) { const r = judge(m, F(m), o); if (!r.pass) { bad++; console.log('baseline ' + m + ' wrong: ' + r.failed.join('; ')); } }
const brk = (n, m, o, f) => { const r = judge(m, f || F(m), o); if (!r.pass) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
const mod = (o, fn) => { const c = clone(o); fn(c); return c; };
const hp = (rows, fn) => rows.forEach((x, i) => { x.health = fn(x.health, i, x); });
brk('wrong max health', 'cow', cow, { ...F('cow'), maxHealth: 11 });
brk('engine knockback resistance', 'cow', mod(cow, (c) => { c.attrs.kbRes = 0.5; }));
brk('engine invents armor', 'cow', mod(cow, (c) => { c.attrs.armor = 2; }));
brk('fire immunity lost', 'ghast', mod(imm, (c) => { c.fireImmune = false; }));
brk('fire immunity invented', 'cow', mod(cow, (c) => { c.fireImmune = true; }));
brk('immune mob burns', 'ghast', mod(imm, (c) => hp(c.fire, (h, i) => h - (i > 30 ? 1 : 0))));
brk('immune mob takes lava', 'ghast', mod(imm, (c) => hp(c.lava, (h, i) => h - (i > 2 ? 4 : 0))));
brk('non-immune takes no lava', 'cow', mod(cow, (c) => hp(c.lava, () => c.melee[0].health)));
brk('no fire damage', 'cow', mod(cow, (c) => hp(c.fire, () => c.melee[0].health)));
brk('melee window never ends', 'cow', mod(cow, (c) => c.melee.forEach((x) => { if (x.invulnerableTime === 0) x.invulnerableTime = 3; })));
brk('melee hit1 doubled', 'cow', mod(cow, (c) => hp(c.melee, (h, i) => (h < c.melee[0].health ? h - 1 : h))));
brk('hurtTime wrong', 'cow', mod(cow, (c) => c.melee.forEach((x) => { if (x.hurtTime === 9) x.hurtTime = 10; })));
brk('drowning never', 'cow', mod(cow, (c) => hp(c.drown, () => c.melee[0].health)));
brk('breather drowns', 'cow', cow, { ...F('cow'), breathes: true });
brk('drown first tick off by one', 'cow', mod(cow, (c) => hp(c.drown, (h, i) => (i >= 44 ? Math.min(h, c.melee[0].health - 2) : h))));
brk('void harmless', 'cow', mod(cow, (c) => hp(c.void, () => c.melee[0].health)));
brk('magic reduced', 'cow', mod(cow, (c) => hp(c.magic, (h, i) => (i > 1 ? c.melee[0].health - 1 : h))));
brk('wither effect refused', 'cow', mod(cow, (c) => { c.eff.wither = false; }));
brk('fall off by one', 'cow', mod(cow, (c) => { c.fallv[10] += 1; }));
brk('chicken falls', 'chicken', mod(base, (c) => { c.fallv[20] = 17; }));
const nl = { ret: true, removed: true, again: false };
if (!judgeNonLiving('leash_knot', nl).pass) { bad++; console.log('baseline knot wrong'); }
for (const [n, o] of [['knot survives', { ...nl, ret: false, removed: false }], ['removed knot hittable', { ...nl, again: true }]]) if (!judgeNonLiving('leash_knot', o).pass) caught++; else { bad++; console.log('NOT CAUGHT ' + n); }
if (!judgeNonLiving('evoker_fangs', { ret: true, removed: false }).pass) caught++; else { bad++; console.log('NOT CAUGHT fangs hurt'); }
if (!judgeNonLiving('boat', { ret: false, removed: true }).pass) caught++; else { bad++; console.log('NOT CAUGHT boat'); }
{ const k = await measureNonLiving('leash_knot'); if (!judgeNonLiving('leash_knot', k).pass) { bad++; console.log('real knot hit wrong ' + JSON.stringify(k)); } }
console.log(bad ? 'FAIL' : `mobproofdamageslicecheck ok: ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
