// #13404 MOBPROOF-DAMAGE-1: damage-taken proof, roster slice (default 1-23, MOBPROOF_SLICE=a-b). Producer for its own rows:
//   node tools/mobproof/damage-slice.mjs [outdir]  ->  <outdir>/damage-slice-<a>-<b>.json   (does NOT touch the matrix driver, #9189 wires it in)
// Per mob, THROUGH the real path (the lockstep NoAI scene: EL.tick -> Cb.tickEntity/tickInVoid/tickMobAir/tickHazards, Cb.hurt):
//   melee gate (20/10 tick window, 2nd hit swallowed, bigger hit dealt diff), armor (decomp ctor chain's GENERIC_ARMOR value, 0 for this slice, so dealt == amount),
//   fire (ignite 5 s: immune takes none, else 1 / 20 ticks), lava (immune none, else 4 + burning), drowning (decomp canBreatheInWater chain; 2.0 first at tick 45),
//   void (4.0 on every living mob, bypasses all), fall (decomp chain tsv), magic (bypasses armor), wither/poison effect immunity (decomp), knockbackResistance (jar tsv).
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectFall, fallRows } from '../mobproofstep.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), T = join(HERE, '..'), ROOT = join(T, '..'), F = Math.fround;
const rows = (f) => readFileSync(join(T, 'golden', f), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
export const ALIAS = { fish: 'cod', llama_decor: 'llama' };
// ── decomp facts ──
let IDX = null;
const decompSrc = (c) => { if (!IDX) { IDX = {}; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(join(d, e.name)); else if (e.name.endsWith('.java')) IDX[e.name.slice(0, -5)] = join(d, e.name); } }; walk(join(ROOT, '.decomp', 'net', 'minecraft', 'entity')); } return IDX[c] ? readFileSync(IDX[c], 'utf8') : null; };
/** walk the superclass chain: { armor: declares GENERIC_ARMOR (field_23724) somewhere, breathes: first canBreatheInWater override's value, group } */
export function decompFacts(cls, src = decompSrc) {
  let c = cls, armor = false, breathes = null; const seen = [];
  while (c && !seen.includes(c)) {
    seen.push(c); const t = src(c); if (t == null) break;
    if (armor === false) { const am = t.match(/EntityAttributes\.(?:field_23724|GENERIC_ARMOR),\s*([\d.]+)/); if (am) armor = +am[1]; }
    if (breathes === null) { const m = t.match(/boolean canBreatheInWater\(\)\s*\{\s*return ([^;]+);/); if (m) breathes = m[1].trim() === 'true' ? true : /UNDEAD/.test(m[1]) ? 'undead' : /false/.test(m[1]) ? false : '?'; }
    const p = t.match(/class \w+ extends (\w+)/); c = p ? p[1] : null;
  }
  return { armor: armor || 0, breathes: breathes === null ? false : breathes };   // LivingEntity.canBreatheInWater = group == UNDEAD (none of this slice is undead)
}
const SKIP_DROWN = { bee: 'BeeEntity own water rule', strider: 'StriderEntity water damage (isSensitiveToWater)' };
// ── engine scenes ──
let EZ = null;
export async function scenes() { if (!EZ) EZ = await import('../referee/lockstep/zombielane.mjs'); return EZ; }
export const A1 = 1, A2 = 1, A3 = 1.5, A4 = 1;   // melee probe amounts (small: a 3-health cod must survive them)
export async function measure(mob0) {
  const Z = await scenes(), mob = ALIAS[mob0] || mob0, M = Z.harnessM();
  const run = (opts, hook) => Z.engineZombieTrace(0, { mob, noAI: true, ...opts, extra: (EL, e, t) => { if (hook) hook(M, e, t); return null; } });
  const Cb = () => M.Combat, o = { fallv: {}, eff: null };
  o.melee = run({ T: 30 }, (M, e, t) => { if (t === 0) { e.__r = []; } const r = t === 1 ? 1 : t === 2 ? 2 : t === 6 ? 3 : t === 27 ? 4 : 0; if (r) e.__r.push(Cb().hurt(e, [0, A1, A2, A3, A4][r], undefined, false, null)); });
  o.fire = run({ T: 70 }, (M, e, t) => { if (t === 1) Cb().igniteForSeconds(e, 5); });
  o.lava = run({ lava: true, T: 12 });
  o.drown = run({ pool: true, T: 130, build: (h) => { const water = h.M.States.stateOf('water'); for (let x = -3; x <= 25; x++) for (let z = -1; z <= 1; z++) for (let y = 2; y <= 6; y++) h.w.set(x, y, z, water); } }, (M, e, t) => { if (t === 0) e.air = 25; });
  o.void = run({ T: 8 }, (M, e, t) => { if (t === 1) e.y = -130; });
  o.magic = run({ T: 6 }, (M, e, t) => { if (t === 1) Cb().hurt(e, 2, undefined, false, { source: 'magic', bypassArmor: true }); });
  o.big = run({ T: 6 }, (M, e, t) => { if (t === 1) Cb().hurt(e, 1, undefined, false, null); });
  o.effects = run({ T: 3 }, (M, e, t) => { if (t === 1) o.eff = { wither: M.Effects.canHaveStatusEffect(e, 'wither'), poison: M.Effects.canHaveStatusEffect(e, 'poison'), regen: M.Effects.canHaveStatusEffect(e, 'regeneration') }; });
  for (const d of [2, 3, 3.5, 4, 5.5, 10, 20]) run({ T: 4 }, (M, e, t) => { if (t === 1) { e.pendingFallDamage = 0; M.Physics.landed(e, d, -1); o.fallv[d] = e.pendingFallDamage; } });
  o.attrs = M.Entities.attrsOf(mob);
  o.fireImmuneCb = M.Combat.fireImmuneOf({ type: mob });
  o.fireImmune = M.Entities.fireImmune(mob) === true;
  return o;
}

/** non-living roster entries (no health): what the engine does on a hit, vs the decomp class */
export async function measureNonLiving(mob) {
  const Z = await scenes(), M = Z.harnessM(), o = {};
  if (mob === 'leash_knot') {   // no EntityList row: Tm.knots
    const k = M.Tame.getOrCreateKnot(5, 3, 5); o.ret = M.Tame.damageKnot(k); o.removed = k.removed; o.again = M.Tame.damageKnot(k); return o;
  }
  Z.engineZombieTrace(0, { mob, noAI: true, T: 4, extra: (EL, e, t) => { if (t === 1) { o.hasHealth = e.maxHealth !== undefined; o.ret = M.Combat.hurt(e, 3, undefined, false, null); o.removed = !!e.removed; } return null; } });
  return o;
}
// ── judge: pure in (mob, facts, measured) so the check can corrupt either side ──
const NONLIVING = { boat: 'BoatEntity.damage (own lane lockstep-boatdamage): a 3-damage hit is accepted, the boat survives', evoker_fangs: 'Entity.damage: false', llama_spit: 'Entity.damage: false', leash_knot: 'AbstractDecorationEntity.damage: kill() + true' };
export function judgeNonLiving(mob, o) {
  const f = [];
  if (mob === 'leash_knot') { if (o.ret !== true || o.removed !== true) f.push(`leash_knot hit: engine ret ${o.ret} removed ${o.removed}, decomp kill()+true`); if (o.again !== false) f.push('a removed knot is invulnerable (isRemoved): second hit must be false'); }
  else if (mob === 'boat') { if (o.ret !== true || o.removed) f.push(`boat hit 3: ret ${o.ret} removed ${o.removed}; decomp accepts the hit, breaks only past 40`); }
  else { if (o.ret !== false || o.removed) f.push(`${mob} hit: ret ${o.ret} removed ${o.removed}; Entity.damage returns false`); }
  return { pass: f.length === 0, checked: ['non-living ' + NONLIVING[mob]], notCovered: ['knot/boat via arrows/explosions'], failed: f };
}
export function judge(mob, facts, o) {
  const failed = [], checked = []; const eq = (what, got, want) => { checked.push(what); if (!(Math.abs(got - want) < 1e-4) && got !== want) failed.push(`${what}: engine ${got}, vanilla ${want}`); };
  const hp = (r) => r.map((x) => x.health), h0 = o.melee[0].health, first = (r, h) => r.findIndex((x) => x.health < h);
  eq('maxHealth', h0, facts.maxHealth); eq('knockbackResistance', o.attrs ? o.attrs.kbRes : null, facts.kbRes);
  eq('armor attribute (decomp ctor chain)', o.attrs ? o.attrs.armor : null, facts.armorDecomp);
  eq('fireImmune (jar entity type)', o.fireImmune ? 1 : 0, facts.fireImmune ? 1 : 0); eq('fireImmune via Combat', o.fireImmuneCb ? 1 : 0, facts.fireImmune ? 1 : 0);
  // melee gate: hit1 dealt A1 (armor 0 => exact), hit2 (== lastHurt) swallowed, hit3 dealt A3-A1, window of 20 ticks, hit4 after the window dealt A4
  const m = hp(o.melee), i1 = first(o.melee, h0);
  eq('melee hit1 dealt', i1 < 0 ? NaN : h0 - m[i1], A1);
  if (i1 >= 0) {
    eq('hurtTime after hit', o.melee[i1].hurtTime, 9); eq('invulnerableTime after hit', o.melee[i1].invulnerableTime, 19);
    eq('window ends 20 ticks after the hit', o.melee.findIndex((x, i) => i > i1 && x.invulnerableTime === 0) - i1, 19);
    const i3 = m.findIndex((x, i) => i > i1 && x < m[i1]); eq('melee hit3 (bigger, in window) dealt the difference', i3 < 0 ? NaN : m[i1] - m[i3], A3 - A1);
    eq('hit2 (not bigger, in window) swallowed: health flat until hit3', m.slice(i1, i3).every((x) => x === m[i1]) && i3 - i1 >= 4 ? 1 : 0, 1);
    const i4 = m.findIndex((x, i) => i > i3 + 5 && x < m[i3]); eq('melee hit4 after the window dealt', i4 < 0 ? NaN : m[i3] - m[i4], A4);
  }
  // fire (bypasses armor): immune none, else 1.0 first within 2 ticks of the ignite, then every 20
  const fh = hp(o.fire), drops = []; let prev = fh[0]; fh.forEach((x, i) => { if (x < prev) drops.push([i, prev - x]); prev = Math.min(prev, x); });
  if (facts.fireImmune) { eq('fire (immune) damage', fh[0] - Math.min(...fh), 0); eq('fire (immune) fireTicks cleared', o.fire.every((x, i) => i < 5 || !(x.fireTicks > 0)) ? 1 : 0, 1); }
  else { eq('fire first hit ~ignite tick', drops.length && drops[0][0] <= 4 ? 1 : 0, 1); eq('fire dmg 1.0 each', drops.every((d) => d[1] === 1 || fh[drops[drops.length - 1][0]] <= 0) ? 1 : 0, 1); eq('fire interval 20', drops.slice(1).every((d, i) => d[0] - drops[i][0] === 20) ? 1 : 0, 1); }
  // lava: immune none; else 4.0 (+burn) within 4 ticks
  const lh = hp(o.lava), ld = h0 - Math.min(...lh);
  if (facts.fireImmune) eq('lava (immune) damage', ld, 0); else { eq('lava damage within 5 ticks', h0 - Math.min(...lh.slice(0, 5)), Math.min(4, h0)); }
  // drowning
  if (SKIP_DROWN[mob]) checked.push('drowning skipped: ' + SKIP_DROWN[mob]);
  else { const dh = hp(o.drown), d0 = dh[0], fd = first(o.drown, d0);
    if (facts.breathes) eq('drowning immune (canBreatheInWater)', fd, -1); else { eq('first drown tick', fd, 45); if (fd > 0 && dh[fd] > 0) eq('drown dmg 2.0', d0 - dh[fd], Math.min(2, d0)); if (dh[fd] > 2) eq('second drown at +20', dh[fd + 20] < dh[fd] ? 1 : 0, 1); } }
  // void: every living mob, 4.0, armor/invulnerability ignored
  eq('void damage 4.0', h0 - Math.min(...hp(o.void)), Math.min(4, h0));
  eq('magic damage (bypass armor) 2.0', h0 - Math.min(...hp(o.magic)), Math.min(2, h0));
  // effects: only undead/wither group refuses wither/poison; none of this slice is
  eq('can have wither effect', o.eff && o.eff.wither ? 1 : 0, 1); eq('can have poison effect', o.eff && o.eff.poison ? 1 : 0, 1);
  // fall: decomp chain tsv
  for (const d of Object.keys(o.fallv)) { const want = facts.fall(+d); if (want !== null) eq(`fall ${d}`, o.fallv[d], want); }
  return { pass: failed.length === 0, checked, notCovered: ['freeze/powder snow tick (no freeze-immune mob in the slice)', 'arrow/explosion/wither-effect tick per mob = their own lockstep lanes (lockstep-arrowdamage/-explosiondamage/-effectdamage)', 'knockback vector (unobservable on a NoAI server victim)'], failed };
}
export function factsFor(mob0, ctx) {
  const mob = ALIAS[mob0] || mob0, a = ctx.attrs.get(mob), t = ctx.types.get(mob), fr = ctx.falls[mob], d = fr ? decompFacts(fr.cls) : { armor: false, breathes: false };
  return { maxHealth: a ? +a[2] : null, kbRes: a ? (+a[6] || 0) : null, fireImmune: !!t && t[3] === '1', breathes: d.breathes === true, armorDecomp: d.armor, fall: (x) => (fr ? expectFall(fr, x) : null) };
}
export function loadCtx() {
  return { attrs: new Map(rows('entity-attributes-1.18.2.tsv').filter((r) => r[0] !== 'type').map((r) => [r[0], r])), types: new Map(rows('entity-types-1.18.2.tsv').map((r) => [r[0], r])), falls: fallRows(readFileSync(join(T, 'golden', 'fall-entities-1.18.2.tsv'), 'utf8')) };
}
export const roster = () => Object.keys(JSON.parse(readFileSync(join(T, 'mobl3-mobs.json'), 'utf8')).mobs);
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { execFileSync } = await import('node:child_process');
  try { console.log(execFileSync(process.execPath, [join(T, 'mobproofdamageslicecheck.mjs')], { encoding: 'utf8' }).trim().split('\n').pop()); } catch (e) { console.log('damage-slice: break check FAILED\n' + (e.stdout || '')); process.exit(1); }
  const [a, b] = (process.env.MOBPROOF_SLICE || '1-23').split('-').map(Number), ctx = loadCtx(), out = {}; let bad = 0;
  for (const m of roster().slice(a - 1, b)) {
    const t = ALIAS[m] || m;
    if (NONLIVING[m]) out[m] = judgeNonLiving(m, await measureNonLiving(m));
    else out[m] = judge(m, factsFor(m, ctx), await measure(m));
    if (!out[m].pass) { bad++; console.log('FAIL ' + m + ': ' + out[m].failed.join('; ')); }
  }
  const dir = process.argv[2] || join(HERE, 'out'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `damage-slice-${a}-${b}.json`), JSON.stringify(out, null, 1));
  console.log(`damage-slice ${a}-${b}: ${Object.keys(out).length} mobs, ${bad} with mismatches`);
  process.exit(bad ? 1 : 0);
}
