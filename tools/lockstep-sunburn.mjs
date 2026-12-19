#!/usr/bin/env node
// lockstep-sunburn -- #13559 (DMG-FIRE-LAVA-SUN, undead daylight burning + the helmet rule + burn duration), per ROSTER mob -> mobproof/out/damage-sun.json.
// The rule is derived from .decomp, not from the engine: the extends chain of each roster mob's class decides who burns (ZombieEntity.tickMovement: burnsInDaylight() && isAffectedByDaylight(),
// HuskEntity.burnsInDaylight=false; AbstractSkeletonEntity.tickMovement; PhantomEntity.tickMovement), setOnFireFor(8) = 160 ticks, a damageable helmet takes nextInt(2) damage INSTEAD of the fire
// (zombie + skeleton branches; Phantom has no helmet branch), breaking at max durability, fireImmune mobs (entity-types tsv) hold the counter but are not isOnFire. Every other mob is proven NOT to burn:
// its class is outside the three roots (immunity row, with the chain as evidence). The engine half is the real Cb.tickDaylightBurn in a stubbed noon world, as equipcheck section 7.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
const TD = dirname(fileURLToPath(import.meta.url)), ROOT = join(TD, '..'), AS = join(ROOT, 'assets');
if (!existsSync(join(AS, 'entities.json'))) { console.log('lockstep-sunburn: SKIP - assets missing'); process.exit(1); }
const roster = Object.keys(JSON.parse(readFileSync(join(TD, 'mobl3-mobs.json'), 'utf8')).mobs);
const imm = new Map(readFileSync(join(TD, 'golden', 'entity-types-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => { const c = l.split('\t'); return [c[0], c[3] === '1']; }));
const MOBD = join(ROOT, '.decomp', 'net', 'minecraft', 'entity', 'mob');
if (!existsSync(MOBD)) { console.log('lockstep-sunburn: SKIP - .decomp missing'); process.exit(1); }
const camel = (s) => s.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const src = (cls) => { const f = join(MOBD, cls + '.java'); return existsSync(f) ? readFileSync(f, 'utf8') : null; };
/** extends chain of a roster mob's class, from the decomp */
const chain = (mob) => { const c = []; let cls = camel(mob) + 'Entity'; while (cls && c.length < 8) { const s = src(cls); if (!s) break; c.push(cls); const m = /class \w+ extends (\w+)/.exec(s); cls = m && m[1]; } return c; };
/** decomp rule: { kind, helmet } or null */
const ruleOf = (mob) => {
  const ch = chain(mob);
  if (!ch.length) return { burns: false, why: 'no decomp mob class named ' + camel(mob) + 'Entity (engine-only key / player / projectile)' };
  const root = ch.find((c) => c === 'ZombieEntity' || c === 'AbstractSkeletonEntity' || c === 'PhantomEntity');
  if (!root) return { burns: false, why: 'chain ' + ch.join('>') + ' never reaches Zombie/AbstractSkeleton/Phantom tickMovement' };
  if (root === 'ZombieEntity' && ch.some((c) => /burnsInDaylight\(\)\s*\{\s*return false/.test(src(c) || ''))) return { burns: false, why: 'burnsInDaylight() returns false in ' + ch.join('>') };
  return { burns: true, helmet: root !== 'PhantomEntity', why: ch.join('>') };
};
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07_world.js', '07h_entities.js', '09b_sky.js', '14b_physics.js', '07y_equip.js', '07i_entitylist.js', '07l_spawn.js', '14i_hand.js', '14j_combat.js', '14d_survival.js'] });
{ const meta = JSON.parse(readFileSync(join(AS, 'items.meta.json'), 'utf8')); M.Items.init({ items: readFileSync(join(AS, 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes }); }
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(AS, 'entities.json'), 'utf8')) });
M.Entities.init(); M.EntityList.init(); M.Equip.init(); M.Hand.init(); M.Combat.init();
const Eq = M.Equip, IT = M.Items, Cb = M.Combat, S = M.Sky, W = M.World;
S.weather = S.newWeather(); S.dayTime = 6000; W.getLight = () => (15 << 4); W.canSeeSky = () => true;
const mk = (type) => ({ type, x: 0.5, y: 61, z: 0.5, height: 1.95, maxHealth: 20, health: 20, remainingFireTicks: 0, equip: [] });
const MAXD = IT.durability[IT.of('leather_helmet')];
/** engine observation of one mob: bare sun tick, then a helmeted sun tick, then a helmet at 1 durability left until it breaks */
const observe = (mob, night) => {
  const saved = S.dayTime; if (night) S.dayTime = 18000;
  const o = {};
  const a = mk(mob); o.bareRet = Cb.tickDaylightBurn(a, () => 0); o.bareTicks = a.remainingFireTicks | 0; o.bareOn = !!a.isOnFire;
  const b = mk(mob); Eq.setEquipped(b, IT.HEAD, Eq.stackOf('leather_helmet')); o.helmRet = Cb.tickDaylightBurn(b, () => 0);
  o.helmTicks = b.remainingFireTicks | 0; const hs = Eq.getEquipped(b, IT.HEAD); o.helmD = hs ? hs.d | 0 : null;
  const c = mk(mob); const st = Eq.stackOf('leather_helmet'); st.d = MAXD - 1; Eq.setEquipped(c, IT.HEAD, st);
  let r = 0; for (let i = 0; i < 2 && Eq.getEquipped(c, IT.HEAD); i++) { { let k = 0; Cb.tickDaylightBurn(c, () => (k++ === 0 ? 0 : 0.99)); } r++; }
  o.broke = !Eq.getEquipped(c, IT.HEAD); o.breakTicks = c.remainingFireTicks | 0;
  S.dayTime = saved; return o;
};
const judge = (mob, o, rule, fi) => {
  const f = [];
  if (!rule.burns) { if (o.bareRet || o.bareTicks || o.bareOn || o.helmRet || o.helmTicks) f.push('engine burns a mob the decomp does not (' + rule.why + ')'); return f; }
  if (!o.bareRet || o.bareTicks !== 160) f.push('bare: setOnFireFor(8) = 160 ticks expected, got ret ' + o.bareRet + ' ticks ' + o.bareTicks);
  if (o.bareOn === fi) f.push('isOnFire ' + o.bareOn + ' but fireImmune ' + fi);
  if (rule.helmet) {
    if (o.helmTicks !== 0) f.push('helmet: the mob caught fire (' + o.helmTicks + ') instead of the helmet taking the sun');
    if (!(o.helmD === 0 || o.helmD === 1)) f.push('helmet damage ' + o.helmD + ', vanilla nextInt(2) = 0 or 1');
    if (!o.broke) f.push('helmet at durability-1 did not break at max');
    if (o.breakTicks !== 0) f.push('the sun tick that breaks the helmet also ignited the mob (' + o.breakTicks + ')');
  } else if (o.helmTicks !== 160) f.push('no helmet branch (Phantom): helmet must not stop the fire, ticks ' + o.helmTicks);
  return f;
};
const out = {}; let bad = 0, n = 0, breaks = 0;
for (const m of roster) {
  const rule = ruleOf(m), fi = imm.get(m) === true, o = observe(m, false), night = observe(m, true), f = judge(m, o, rule, fi);
  if (night.bareRet || night.bareTicks) f.push('burned at night');
  if (rule.burns && f.length === 0 && night.helmD) f.push('helmet worn at night');
  n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.slice(0, 3).join('; ')); }
  out[m] = { pass: !f.length, checked: [rule.burns ? 'daylight burn (.decomp ' + rule.why + '): setOnFireFor(8)=160 ticks' + (fi ? ', fireImmune: counter set, not on fire' : '') + (rule.helmet ? ', helmet takes nextInt(2) damage instead and breaks at max' : ', no helmet branch') + ', nothing at night'
    : 'does NOT burn in daylight: ' + rule.why], failed: f };
}
const burners = roster.filter((m) => ruleOf(m).burns);
const brk = (c, w) => { n++; if (c) { breaks++; console.log('✓ break caught: ' + w); } else { bad++; console.log('NOT CAUGHT ' + w); } };
{ const r = ruleOf('zombie'), o = observe('zombie');
  brk(judge('zombie', { ...o, bareTicks: 100 }, r, false).length > 0, 'wrong burn duration');
  brk(judge('zombie', { ...o, helmTicks: 160 }, r, false).length > 0, 'helmet ignored');
  brk(judge('zombie', { ...o, helmD: 5 }, r, false).length > 0, 'helmet damage out of range');
  brk(judge('zombie', { ...o, broke: false }, r, false).length > 0, 'helmet never breaks');
  brk(judge('zombie', o, r, true).length > 0, 'fire-immune flag mismatch');
  brk(judge('husk', observe('zombie'), ruleOf('husk'), false).length > 0, 'husk treated as burner');
  brk(judge('zombie', observe('cow'), r, false).length > 0, 'burner that does not burn');
  brk(judge('phantom', { ...observe('phantom'), helmTicks: 0 }, ruleOf('phantom'), false).length > 0, 'phantom stopped by helmet');
  brk(burners.length >= 7 && burners.includes('skeleton') && burners.includes('phantom') && !burners.includes('husk'), 'burner set ' + burners.join(',')); }
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-sun.json'), JSON.stringify(out));
console.log(`${breaks} breaks caught: lockstep-sunburn ${roster.length} mobs, burners ${burners.join(' ')}`);
process.exit(bad ? 1 : 0);
