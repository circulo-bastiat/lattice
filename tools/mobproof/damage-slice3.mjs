// #13406 MOBPROOF-DAMAGE-3: damage-taken proof for roster slice 47-69 (drowned .. villager): armor, undead group, effect immunities,
// fire/lava, drowning (incl. hurtByWater), void, magic, fall, end crystal.  Own producer + own rows (does NOT touch the matrix driver, #9189):
//   node tools/mobproof/damage-slice3.mjs [outdir]  ->  <outdir>/damage-slice-47-69.json
// Reuses the slice-1 measurement scene (the real lockstep NoAI path); judges with decomp facts the slice-1 judge could not know:
//   armor attribute through the ctor chain (zombie family 2.0) => armorDealt(), lava is NOT bypassesArmor (DamageSource.LAVA), fire/drown/void/magic are,
//   EntityGroup.UNDEAD => canBreatheInWater + regeneration/poison refused, SpiderEntity refuses poison, WitherSkeleton refuses wither,
//   hurtByWater() (blaze, enderman) => DROWN 1.0 every tick while wet, gated by the 20/10 invulnerability window.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measure, scenes, measureNonLiving, decompFacts, factsFor, loadCtx, roster, ALIAS, A1, A3, A4 } from './damage-slice.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..', '..'), F = Math.fround;
export const SLIME_SIZE = 4;   // SlimeEntity.setSize: max health size*size, MagmaCubeEntity.setSize: armor size*3
let IDX = null;
const src = (c) => { if (!IDX) { IDX = {}; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(join(d, e.name)); else if (e.name.endsWith('.java')) IDX[e.name.slice(0, -5)] = join(d, e.name); } }; walk(join(ROOT, '.decomp', 'net', 'minecraft', 'entity')); } return IDX[c] ? readFileSync(IDX[c], 'utf8') : null; };
/** decomp facts by walking the superclass chain (first override wins; `chain` is injectable for tests) */
export function chainFacts(cls, read = src) {
  const f = { undead: null, hurtByWater: null, noPoison: false, noWither: false, chain: [] };
  for (let c = cls; c && !f.chain.includes(c);) {
    f.chain.push(c); const t = read(c); if (t == null) break;
    if (f.undead === null) { const m = t.match(/EntityGroup getGroup\(\)\s*\{\s*return ([^;]+);/); if (m) f.undead = /UNDEAD/.test(m[1]); }
    if (f.hurtByWater === null) { const m = t.match(/boolean hurtByWater\(\)\s*\{\s*return (\w+);/); if (m) f.hurtByWater = m[1] === 'true'; }
    const ce = t.match(/boolean canHaveStatusEffect\(StatusEffectInstance \$\$0\)\s*\{\s*return \$\$0\.getEffectType\(\) == StatusEffects\.(\w+) \? false/);
    if (ce) { if (ce[1] === 'field_5899') f.noPoison = true; if (ce[1] === 'field_5920') f.noWither = true; }
    const p = t.match(/class \w+ extends (\w+)/); c = p ? p[1] : null;
  }
  return { ...f, undead: f.undead === true, hurtByWater: f.hurtByWater === true };
}
/** DamageUtil.getDamageLeft (armor, toughness 0) + the float32 the engine stores */
export const armorDealt = (amount, armor, tough = 0) => { if (!armor) return amount; const f = 2 + tough / 4, g = Math.min(20, Math.max(armor - amount / f, armor * 0.2)); return F(amount * F(1 - g / 25)); };
export async function measure3(mob) {
  const Z = await scenes(), M = Z.harnessM();
  for (const k of ['Enderman', 'Slime']) if (M[k] && M[k].init) M[k].init();   // 17_main.js boots these; the lockstep harness does not
  const sl = mob === 'slime' || mob === 'magma_cube', orig = M.Slime && M.Slime.setSize;
  if (sl) M.Slime.setSize = (e, size, heal) => orig(e, SLIME_SIZE, heal);   // == summon NBT Size:3 (a bare spawn is size 1 = 1 health, dies on the first probe)
  let o; try { o = await measure(mob); } finally { if (sl) M.Slime.setSize = orig; }
  o.equipArmor = null;
  if (sl) M.Slime.setSize = (e, size, heal) => orig(e, SLIME_SIZE, heal);
  try { Z.engineZombieTrace(0, { mob: ALIAS[mob] || mob, noAI: true, T: 3, extra: (EL, e, t) => { if (t === 1) o.equipArmor = M.Equip.armorOf(e).armor; return null; } }); } finally { if (sl) M.Slime.setSize = orig; }
  return o;
}
export function factsFor3(mob, ctx) { const f = factsFor(mob, ctx), fr = ctx.falls[ALIAS[mob] || mob]; const sl = mob === 'slime' || mob === 'magma_cube'; return { ...f, ...chainFacts(fr ? fr.cls : null), armor: mob === 'magma_cube' ? SLIME_SIZE * 3 : f.armorDecomp, maxHealth: sl ? SLIME_SIZE * SLIME_SIZE : f.maxHealth }; }
export function judge3(mob, f, o) {
  const failed = [], checked = []; const eq = (w, got, want) => { checked.push(w); if (!(Math.abs(got - want) < 1e-4) && got !== want) failed.push(`${w}: engine ${got}, vanilla ${want}`); };
  const hp = (r) => r.map((x) => x.health), h0 = o.melee[0].health, first = (r, h) => r.findIndex((x) => x.health < h), A = f.armor || 0;
  eq('maxHealth', h0, f.maxHealth); eq('knockbackResistance', o.attrs ? o.attrs.kbRes : null, f.kbRes);
  eq('armor in the damage path (Equip.armorOf, decomp ctor chain)', o.equipArmor, A);
  eq('fireImmune (jar entity type)', o.fireImmune ? 1 : 0, f.fireImmune ? 1 : 0); eq('fireImmune via Combat', o.fireImmuneCb ? 1 : 0, f.fireImmune ? 1 : 0);
  const m = hp(o.melee), i1 = first(o.melee, h0);
  eq('melee hit1 dealt (armor applied)', i1 < 0 ? NaN : h0 - m[i1], armorDealt(A1, A));
  if (i1 >= 0) {
    eq('hurtTime after hit', o.melee[i1].hurtTime, 9); eq('invulnerableTime after hit', o.melee[i1].invulnerableTime, 19);
    eq('window ends 20 ticks after the hit', o.melee.findIndex((x, i) => i > i1 && x.invulnerableTime === 0) - i1, 19);
    const i3 = m.findIndex((x, i) => i > i1 && x < m[i1]); eq('melee hit3 (bigger, in window) dealt armor(diff)', i3 < 0 ? NaN : m[i1] - m[i3], armorDealt(A3 - A1, A));
    eq('hit2 swallowed', m.slice(i1, i3).every((x) => x === m[i1]) && i3 - i1 >= 4 ? 1 : 0, 1);
    const i4 = m.findIndex((x, i) => i > i3 + 5 && x < m[i3]); eq('melee hit4 after the window dealt', i4 < 0 ? NaN : m[i3] - m[i4], armorDealt(A4, A));
  }
  const fh = hp(o.fire), drops = []; let prev = fh[0]; fh.forEach((x, i) => { if (x < prev) drops.push([i, prev - x]); prev = Math.min(prev, x); });
  if (f.fireImmune) { eq('fire (immune) damage', fh[0] - Math.min(...fh), 0); eq('fire (immune) fireTicks cleared', o.fire.every((x, i) => i < 5 || !(x.fireTicks > 0)) ? 1 : 0, 1); }
  else { eq('fire first hit ~ignite tick', drops.length && drops[0][0] <= 4 ? 1 : 0, 1); eq('fire dmg 1.0 each (IN_FIRE/ON_FIRE bypass armor)', drops.every((d) => d[1] === 1) ? 1 : 0, 1); eq('fire interval 20', drops.slice(1).every((d, i) => d[0] - drops[i][0] === 20) ? 1 : 0, 1); }
  const lh = hp(o.lava); if (f.fireImmune) eq('lava (immune) damage', h0 - Math.min(...lh), 0); else eq('lava damage within 5 ticks (LAVA does not bypass armor)', h0 - Math.min(...lh.slice(0, 5)), Math.min(armorDealt(4, A), h0));
  const dh = hp(o.drown), d0 = dh[0], fd = first(o.drown, d0);
  if (f.hurtByWater) {   // blaze / enderman: DROWN 1.0 at the first wet tick (the enderman then teleports away 9 of 10, so only the blaze is followed)
    eq('hurtByWater first tick', fd, 1); eq('hurtByWater dmg 1.0', fd < 0 ? NaN : d0 - dh[fd], 1);
    if (mob === 'blaze') { const d2 = dh.findIndex((x, i) => i > fd && x < dh[fd]); eq('hurtByWater repeat after the 10-tick window', d2 - fd, 10); }
  } else if (f.undead || f.breathes) eq('drowning immune (canBreatheInWater = group UNDEAD)', fd, -1);
  else { eq('first drown tick', fd, 45); if (fd > 0 && dh[fd] > 0) eq('drown dmg 2.0', d0 - dh[fd], Math.min(2, d0)); if (dh[fd] > 2) eq('second drown at +20', dh[fd + 20] < dh[fd] ? 1 : 0, 1); }
  eq('void damage 4.0', h0 - Math.min(...hp(o.void)), Math.min(4, h0)); eq('magic damage (bypass armor) 2.0', h0 - Math.min(...hp(o.magic)), Math.min(2, h0));
  eq('can have wither effect', o.eff && o.eff.wither ? 1 : 0, f.noWither ? 0 : 1);
  eq('can have poison effect', o.eff && o.eff.poison ? 1 : 0, f.undead || f.noPoison ? 0 : 1);
  eq('can have regeneration effect', o.eff && o.eff.regen ? 1 : 0, f.undead ? 0 : 1);
  for (const d of Object.keys(o.fallv)) { const want = f.fall(+d); if (want !== null) eq(`fall ${d}`, o.fallv[d], want); }
  return { pass: failed.length === 0, checked, notCovered: ['slime/magma sizes other than 4 (health size*size, armor size*3 are the same two formulas)', 'strider-like water rules outside the slice', 'enderman teleport-after-damage (random)', 'arrow/explosion/wither-tick per mob = their own lockstep lanes', 'knockback vector (NoAI victim)'], failed };
}
export function judgeCrystal(o) {
  const failed = []; if (o.ret !== true || o.removed !== true) failed.push(`end_crystal hit: engine ret ${o.ret} removed ${o.removed}; EndCrystalEntity.damage removes it (+ explosion) and returns true`);
  return { pass: !failed.length, checked: ['non-living end_crystal: any non-dragon damage kills it'], notCovered: ['explosion power 6 on the neighbours'], failed };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { execFileSync } = await import('node:child_process');
  try { console.log(execFileSync(process.execPath, [join(HERE, '..', 'mobproofdamageslice3check.mjs')], { encoding: 'utf8' }).trim().split('\n').pop()); } catch (e) { console.log('damage-slice3: break check FAILED\n' + (e.stdout || '')); process.exit(1); }
  const [a, b] = [47, 69], ctx = loadCtx(), out = {}; let bad = 0;
  for (const m of roster().slice(a - 1, b)) {
    out[m] = m === 'end_crystal' ? judgeCrystal(await measureNonLiving(m)) : judge3(m, factsFor3(m, ctx), await measure3(m));
    if (!out[m].pass) { bad++; console.log('FAIL ' + m + ': ' + out[m].failed.join('; ')); }
  }
  const dir = process.argv[2] || join(HERE, 'out'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `damage-slice-${a}-${b}.json`), JSON.stringify(out, null, 1));
  console.log(`damage-slice ${a}-${b}: ${Object.keys(out).length} mobs, ${bad} with mismatches`); process.exit(bad ? 1 : 0);
}
