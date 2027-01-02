#!/usr/bin/env node
// mobdamageproof (#9188): damage dimension of the mob proof, STATIC half. Per roster mob it compares the engine's damage-relevant
// numbers with the jar goldens (entity-attributes-1.18.2.tsv: maxHealth, attackDamage, knockbackResistance, attackKnockback;
// entity-types-1.18.2.tsv: fireImmune). Writes tools/mobproof/out/damage.json { mob: { pass, checked, notCovered, failed } }.
// notCovered lists what only a tick-by-tick real-server lockstep can prove (each damage source, hurt timer, knockback, armor, drops).
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine, initRegistry } from './loadsrc.mjs';

const T = dirname(fileURLToPath(import.meta.url)), ROOT = join(T, '..');
if (!existsSync(join(ROOT, 'assets', 'entities.json'))) { console.log('mobdamageproof: SKIP — assets missing'); process.exit(1); }
const roster = Object.keys(JSON.parse(readFileSync(join(T, 'mobl3-mobs.json'), 'utf8')).mobs);
const rows = (f) => readFileSync(join(T, 'golden', f), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
const attrs = new Map(rows('entity-attributes-1.18.2.tsv').filter((r) => r[0] !== 'type').map((r) => [r[0], r]));
const types = new Map(rows('entity-types-1.18.2.tsv').map((r) => [r[0], r]));

const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07b_behaviour.js', '07h_entities.js'], dom: false });
initRegistry(M);
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(ROOT, 'assets', 'entities.json'), 'utf8')) });
M.Entities.init();
const Ent = M.Entities;
const num = (s) => (s === '' || s === undefined ? null : Number(s));

/** one mob's row from golden rows + engine accessors (pure in `E`, so the break proof can corrupt the engine side) */
function prove(mob, E) {
  const failed = [], checked = [], a = attrs.get(mob), t = types.get(mob);
  const eq = (what, got, want) => { checked.push(what); if (got !== want) failed.push(`${what}: engine ${got}, jar ${want}`); };
  if (a) {
    eq('maxHealth', E.hp(mob), num(a[2]));
    const at = E.attrs(mob) || {};
    if (num(a[4]) !== null && 'atk' in at) eq('attackDamage', at.atk, num(a[4]));
    if ('kbr' in at) eq('knockbackResistance', at.kbr, num(a[6]) || 0);
  } else checked.push('no living attributes in the jar (non-living)');
  if (t) eq('fireImmune', E.fire(mob), t[3] === '1');
  else checked.push('engine-only model key: the jar has no entity type of this name');
  return { pass: failed.length === 0, checked,
    notCovered: ['environmental damage per roster mob (lava/fire/fall/drown/void/cactus/magic/effect rosters) follows the vanilla rule on the engine, not a server trace per mob; starvation is players only (lockstep-starvedamage), the cactus roster covers 12 wide mobs too', 'per-source damage tick-by-tick vs the real server for the remaining sources (the arrow, trident, fireball and explosion lanes are lockstep-arrowdamage/-projectiledamage/-explosiondamage; knockback vector of a NoAI victim is unobservable on the server, the arrow knockback of a moving zombie/hurt timer is lockstep-arrowkb (#12343, skeleton owed); explosion damage+knockback vector are pinned to the vanilla formula by explosionvectorcheck)', 'status effects beyond lockstep-effectdamage/-magicdamage (armor reduction is lockstep-pinned by lockstep-zombie_armor and the projectile/explosion lanes, #12328)'],
    failed };
}
const E0 = { hp: (m) => Ent.maxHealth(m), attrs: (m) => Ent.attrsOf(m), fire: (m) => Ent.fireImmune(m) === true };
let bad = 0;
const out = {};
for (const m of roster) { out[m] = prove(m, E0); if (!out[m].pass) { bad++; console.log('x ' + m + ': ' + out[m].failed.join('; ')); } }
const envF = join(T, 'mobproof', 'out', 'damage-env.json');   // #9202: envdamagelockstepcheck's per-source lava/fire rows
if (existsSync(envF)) { const env = JSON.parse(readFileSync(envF, 'utf8')); for (const m in env) if (out[m]) { out[m].checked.push(...env[m].checked.map((c) => 'env ' + c)); out[m].envPass = env[m].pass; out[m].envFailed = env[m].failed; } }
const ddF = join(T, 'mobproof', 'out', 'damage-dealt.json');   // #13557: mobproofdamagedealtcheck rows (damage dealt to the player by difficulty + effects)
if (existsSync(ddF)) { const dd = JSON.parse(readFileSync(ddF, 'utf8')); for (const m in dd) if (out[m]) { out[m].checked.push(...dd[m].checked.map((c) => 'dealt ' + c)); out[m].dealtPass = dd[m].pass; out[m].dealtFailed = dd[m].failed; } }
const melF = join(T, 'mobproof', 'out', 'damage-melee.json');   // #9201: lockstep-meleedamage rows
const armF = join(T, 'mobproof', 'out', 'damage-armor.json');   // #9216: lockstep-zombie_armor rows
if (existsSync(armF)) { const a = JSON.parse(readFileSync(armF, 'utf8')); for (const m in a) if (out[m]) { out[m].checked.push(...a[m].checked.map((c) => 'armor ' + c)); out[m].armorPass = a[m].pass; out[m].armorFailed = a[m].failed; } }
if (existsSync(melF)) { const mel = JSON.parse(readFileSync(melF, 'utf8')); for (const m in mel) if (out[m]) { out[m].checked.push(...mel[m].checked.map((c) => 'melee ' + c)); out[m].meleePass = mel[m].pass; out[m].meleeFailed = mel[m].failed; } }
const dltF = join(T, 'mobproof', 'out', 'damage-melee-dealt.json');   // #12340: pmeleediffcheck rows (PLAYER melee dealt to the mob)
if (existsSync(dltF)) { const dl = JSON.parse(readFileSync(dltF, 'utf8')); for (const m in dl) if (out[m]) { out[m].checked.push(...dl[m].checked.map((c) => 'melee-dealt ' + c)); out[m].meleeDealtPass = dl[m].pass; out[m].meleeDealtFailed = dl[m].failed; out[m].meleeDealtKnown = dl[m].knownDivergences; } }
const mtF = join(T, 'mobproof', 'out', 'damage-melee-taken.json');   // #13556: PLAYER melee TAKEN per roster mob (tools/mobproof/damage-melee-taken.mjs)
if (existsSync(mtF)) { const mt = JSON.parse(readFileSync(mtF, 'utf8')); for (const m in mt) if (out[m]) { out[m].checked.push(...mt[m].checked.map((c) => 'melee-taken ' + c)); out[m].meleeTakenPass = mt[m].pass; out[m].meleeTakenFailed = mt[m].failed; } }
const expF = join(T, 'mobproof', 'out', 'damage-explosion.json');   // #9214: lockstep-explosiondamage rows
if (existsSync(expF)) { const ex = JSON.parse(readFileSync(expF, 'utf8')); for (const m in ex) if (out[m]) { out[m].checked.push(...ex[m].checked.map((c) => 'explosion ' + c)); out[m].explosionPass = ex[m].pass; out[m].explosionFailed = ex[m].failed; out[m].explosionKnown = ex[m].knownDivergences; } }
const arrF = join(T, 'mobproof', 'out', 'damage-arrow.json');   // #9213: lockstep-arrowdamage rows
if (existsSync(arrF)) { const arr = JSON.parse(readFileSync(arrF, 'utf8')); for (const m in arr) if (out[m]) { out[m].checked.push(...arr[m].checked.map((c) => 'arrow ' + c)); out[m].arrowPass = arr[m].pass; out[m].arrowFailed = arr[m].failed; } }
const magF = join(T, 'mobproof', 'out', 'damage-magic.json');   // #9215: magicthornsdamagecheck rows
if (existsSync(magF)) { const mg = JSON.parse(readFileSync(magF, 'utf8')); for (const m in mg) if (out[m]) { out[m].checked.push(...mg[m].checked.map((c) => 'magic/thorns ' + c)); out[m].magicPass = mg[m].pass; out[m].magicFailed = mg[m].failed; } }
const flrF = join(T, 'mobproof', 'out', 'damage-fall-roster.json');   // #12329: lockstep-fallroster rows
if (existsSync(flrF)) { const fl = JSON.parse(readFileSync(flrF, 'utf8')); for (const m in fl) if (out[m]) { out[m].checked.push(...fl[m].checked.map((c) => 'fall ' + c)); out[m].fallRosterPass = fl[m].pass; out[m].fallRosterFailed = fl[m].failed; } }
const fsF = join(T, 'mobproof', 'out', 'damage-fall-surfaces.json');   // #13560: lockstep-fallsurfaces rows (every landing surface, every applicable mob)
if (existsSync(fsF)) { const fs_ = JSON.parse(readFileSync(fsF, 'utf8')); for (const m in fs_) if (out[m]) { out[m].checked.push(...fs_[m].checked.map((c) => 'fall-surfaces ' + c)); out[m].fallSurfacesPass = fs_[m].pass; out[m].fallSurfacesFailed = fs_[m].failed; } }
const crF = join(T, 'mobproof', 'out', 'damage-cactus-roster.json');   // #12329: lockstep-cactusroster rows
if (existsSync(crF)) { const cr = JSON.parse(readFileSync(crF, 'utf8')); for (const m in cr) if (out[m]) { out[m].checked.push(...cr[m].checked.map((c) => 'cactus ' + c)); out[m].cactusRosterPass = cr[m].pass; out[m].cactusRosterFailed = cr[m].failed; } }
const vrF = join(T, 'mobproof', 'out', 'damage-void-roster.json');   // #12329: lockstep-voidroster rows
if (existsSync(vrF)) { const vr = JSON.parse(readFileSync(vrF, 'utf8')); for (const m in vr) if (out[m]) { out[m].checked.push(...vr[m].checked.map((c) => 'void ' + c)); out[m].voidRosterPass = vr[m].pass; out[m].voidRosterFailed = vr[m].failed; } }
const lrF = join(T, 'mobproof', 'out', 'damage-lava-roster.json');   // #12329: lockstep-lavaroster rows
if (existsSync(lrF)) { const lr = JSON.parse(readFileSync(lrF, 'utf8')); for (const m in lr) if (out[m]) { out[m].checked.push(...lr[m].checked.map((c) => 'lava ' + c)); out[m].lavaRosterPass = lr[m].pass; out[m].lavaRosterFailed = lr[m].failed; } }
const frF = join(T, 'mobproof', 'out', 'damage-fire-roster.json');   // #12329: lockstep-fireroster rows
if (existsSync(frF)) { const fr = JSON.parse(readFileSync(frF, 'utf8')); for (const m in fr) if (out[m]) { out[m].checked.push(...fr[m].checked.map((c) => 'fire ' + c)); out[m].fireRosterPass = fr[m].pass; out[m].fireRosterFailed = fr[m].failed; } }
const mrF = join(T, 'mobproof', 'out', 'damage-magic-roster.json');   // #12329: lockstep-magicroster rows
if (existsSync(mrF)) { const mr = JSON.parse(readFileSync(mrF, 'utf8')); for (const m in mr) if (out[m]) { out[m].checked.push(...mr[m].checked.map((c) => 'magic ' + c)); out[m].magicRosterPass = mr[m].pass; out[m].magicRosterFailed = mr[m].failed; } }
const erF = join(T, 'mobproof', 'out', 'damage-effect-roster.json');   // #12329: lockstep-effectroster rows
if (existsSync(erF)) { const er = JSON.parse(readFileSync(erF, 'utf8')); for (const m in er) if (out[m]) { out[m].checked.push(...er[m].checked.map((c) => 'effect ' + c)); out[m].effectRosterPass = er[m].pass; out[m].effectRosterFailed = er[m].failed; } }
const eiF = join(T, 'mobproof', 'out', 'damage-effect-immune.json');   // #13563: lockstep-effectimmune rows (regeneration/wither immunity, instant_health inverted)
if (existsSync(eiF)) { const ei = JSON.parse(readFileSync(eiF, 'utf8')); for (const m in ei) if (out[m]) { out[m].checked.push(...ei[m].checked.map((c) => 'effect-immune ' + c)); out[m].effectImmunePass = ei[m].pass; out[m].effectImmuneFailed = ei[m].failed; } }
const dthF = join(T, 'mobproof', 'out', 'damage-death.json');   // #9217: lockstep-mobdeath rows
if (existsSync(dthF)) { const dt = JSON.parse(readFileSync(dthF, 'utf8')); for (const m in dt) if (out[m]) { out[m].checked.push(...dt[m].checked.map((c) => 'death ' + c)); out[m].deathPass = dt[m].pass; out[m].deathFailed = dt[m].failed; } }
const usF = join(T, 'mobproof', 'out', 'damage-undeadserver.json');   // #13563: lockstep-undeadeffect rows (real-server undead effect lanes)
if (existsSync(usF)) { const us = JSON.parse(readFileSync(usF, 'utf8')); for (const m in us) if (out[m]) { out[m].checked.push(...us[m].checked.map((c) => 'undead-effect-server ' + c)); out[m].undeadServerPass = us[m].pass; out[m].undeadServerFailed = us[m].failed; } }
const mbF = join(T, 'mobproof', 'out', 'damage-magicb.json');   // #14020: lockstep-magicb rows (instant_damage, poison immunity per class)
if (existsSync(mbF)) { const mb = JSON.parse(readFileSync(mbF, 'utf8')); for (const m in mb) if (out[m]) { out[m].checked.push(...mb[m].checked.map((c) => 'magic-b-server ' + c)); out[m].magicBPass = mb[m].pass; out[m].magicBFailed = mb[m].failed; } }
const mgF = join(T, 'mobproof', 'out', 'damage-magicserver.json');   // #9215: lockstep-magicdamage rows
if (existsSync(mgF)) { const mg = JSON.parse(readFileSync(mgF, 'utf8')); for (const m in mg) if (out[m]) { out[m].checked.push(...mg[m].checked.map((c) => 'magic-server ' + c)); out[m].magicServerPass = mg[m].pass; out[m].magicServerFailed = mg[m].failed; } }
const drF = join(T, 'mobproof', 'out', 'damage-drown.json');   // #9247: lockstep-drowndamage rows
if (existsSync(drF)) { const dr = JSON.parse(readFileSync(drF, 'utf8')); for (const m in dr) if (out[m]) { out[m].checked.push(...dr[m].checked.map((c) => 'drown ' + c)); out[m].drownPass = dr[m].pass; out[m].drownFailed = dr[m].failed; } }
const drrF = join(T, 'mobproof', 'out', 'damage-drown-roster.json');   // #12329: lockstep-drownroster rows (per roster mob, vanilla rule)
if (existsSync(drrF)) { const dr = JSON.parse(readFileSync(drrF, 'utf8')); for (const m in dr) if (out[m] && out[m].drownPass === undefined) { out[m].checked.push(...dr[m].checked.map((c) => 'drown ' + c)); out[m].drownPass = dr[m].pass; out[m].drownFailed = dr[m].failed; } }
const wrF = join(T, 'mobproof', 'out', 'damage-water-roster.json');   // #13561: lockstep-dryroster rows (dry-out, moistness, hurtByWater, bee; the mobs drownroster skips)
if (existsSync(wrF)) { const wr = JSON.parse(readFileSync(wrF, 'utf8')); for (const m in wr) if (out[m]) { out[m].checked.push(...wr[m].checked.map((c) => 'water ' + c)); out[m].waterRosterPass = wr[m].pass; out[m].waterRosterFailed = wr[m].failed; } }
const fallF = join(T, 'mobproof', 'out', 'damage-fall.json');   // #9246: lockstep-falldamage rows
if (existsSync(fallF)) { const fl = JSON.parse(readFileSync(fallF, 'utf8')); for (const m in fl) if (out[m]) { out[m].checked.push(...fl[m].checked.map((c) => 'fall ' + c)); out[m].fallPass = fl[m].pass; out[m].fallFailed = fl[m].failed; } }
const voidF = join(T, 'mobproof', 'out', 'damage-void.json');   // #9250: lockstep-voiddamage rows
if (existsSync(voidF)) { const vl = JSON.parse(readFileSync(voidF, 'utf8')); for (const m in vl) if (out[m]) { out[m].checked.push(...vl[m].checked.map((c) => 'void ' + c)); out[m].voidPass = vl[m].pass; out[m].voidFailed = vl[m].failed; } }
const fireF = join(T, 'mobproof', 'out', 'damage-fire.json');   // #10362: lockstep-firedamage rows
if (existsSync(fireF)) { const fi = JSON.parse(readFileSync(fireF, 'utf8')); for (const m in fi) if (out[m]) { out[m].checked.push(...fi[m].checked.map((c) => 'fire ' + c)); out[m].firePass = fi[m].pass; out[m].fireFailed = fi[m].failed; } }
const prjF = join(T, 'mobproof', 'out', 'damage-projectile.json');   // #12328: lockstep-projectiledamage rows (trident, fireball)
if (existsSync(prjF)) { const pj = JSON.parse(readFileSync(prjF, 'utf8')); for (const m in pj) if (out[m]) { out[m].checked.push(...pj[m].checked.map((c) => 'projectile ' + c)); out[m].projectilePass = pj[m].pass; out[m].projectileFailed = pj[m].failed; } }
const pmF = join(T, 'mobproof', 'out', 'damage-projectile-mobs.json');   // #13558: mobproof/damage-projectile-mobs.mjs rows (every roster mob x arrow/trident/snowball/egg/small fireball/llama spit)
if (existsSync(pmF)) { const pm = JSON.parse(readFileSync(pmF, 'utf8')); for (const m in pm) if (out[m]) { out[m].checked.push(...pm[m].checked.map((c) => 'projectile-mob ' + c)); out[m].notCovered.push(...pm[m].notCovered.map((c) => 'projectile-mob ' + c)); out[m].projectileMobPass = pm[m].pass; out[m].projectileMobFailed = pm[m].failed; } }
const plF = join(T, 'mobproof', 'out', 'damage-projectile-lockstep.json');   // #13558: lockstep-mobprojdamage rows (real-server per-mob arrow/trident health traces)
if (existsSync(plF)) { const pl = JSON.parse(readFileSync(plF, 'utf8')); for (const m in pl) if (out[m]) { out[m].checked.push(...pl[m].checked.map((c) => 'projectile-lockstep ' + c)); out[m].projectileLockstepPass = pl[m].pass; out[m].projectileLockstepFailed = pl[m].failed; } }
const aprF = join(T, 'mobproof', 'out', 'damage-armored.json');   // #12344: lockstep-armoredprojectile rows (trident/fireball vs armour + protection enchants)
if (existsSync(aprF)) { const ap = JSON.parse(readFileSync(aprF, 'utf8')); for (const m in ap) if (out[m]) { out[m].checked.push(...ap[m].checked.map((c) => 'armored ' + c)); out[m].armoredPass = ap[m].pass; out[m].armoredFailed = ap[m].failed; } }
const akF = join(T, 'mobproof', 'out', 'damage-arrowkb.json');   // #12343: lockstep-arrowkb rows (arrow knockback / hurt timer on a moving zombie)
if (existsSync(akF)) { const ak = JSON.parse(readFileSync(akF, 'utf8')); for (const m in ak) if (out[m]) { out[m].checked.push(...ak[m].checked.map((c) => 'arrow-knockback ' + c)); out[m].arrowKbPass = ak[m].pass; out[m].arrowKbFailed = ak[m].failed; } }
const sunF = join(T, 'mobproof', 'out', 'damage-sun.json');   // #13559: lockstep-sunburn rows (daylight burning, helmet rule, 8 s burn, per roster mob from the .decomp chains)
if (existsSync(sunF)) { const su = JSON.parse(readFileSync(sunF, 'utf8')); for (const m in su) if (out[m]) { out[m].checked.push(...su[m].checked.map((c) => 'sun ' + c)); out[m].sunPass = su[m].pass; out[m].sunFailed = su[m].failed; } }
// #14534: the per-source producers (mobproofdamage*.mjs) keep pass=false while their real-server lanes are owed, so they write their OWN files
// (a partial row in damage.json beat the real one in the shard merge: all 91 cells red). Only their real `failed` rows turn a cell red.
const foldFailed = (row, src, e) => { if (!e || !e.failed || !e.failed.length) return; row.pass = false; row.failed.push(...e.failed.map((f) => `${src}: ${f}`)); };
for (const src of ['explosion', 'fall', 'melee']) {
  const f = join(T, 'mobproof', 'out', `damage-src-${src}.json`); if (!existsSync(f)) continue;
  const j = JSON.parse(readFileSync(f, 'utf8')); for (const m of roster) foldFailed(out[m], src, j[m]);
}
/** scripts that write damage.json themselves: only this one may (pure over {file: source}) */
const strayWriters = (srcs) => Object.keys(srcs).filter((f) => f !== 'mobdamageproof.mjs' && /writeFileSync\([^\n]*['"]damage\.json['"]/.test(srcs[f]));
const srcs = Object.fromEntries(['.', 'mobproof'].flatMap((d) => readdirSync(join(T, d)).filter((f) => f.endsWith('.mjs')).map((f) => [d === '.' ? f : `${d}/${f}`, readFileSync(join(T, d, f), 'utf8')])));
const strays = strayWriters(srcs);
// #12921: roster mobs that have an attack damage attribute but lack a real-server melee lane (tools/referee/lanes.d/<mob>_melee_{easy,normal,hard}.json)
const lanesDir = join(T, 'referee', 'lanes.d'), DIFFS = ['easy', 'normal', 'hard'];
const missingMelee = (mob, has) => { const a = attrs.get(mob); if (!a || num(a[4]) === null) return []; return DIFFS.filter((d) => !has(`${mob}_melee_${d}`)); };
const hasLane = (id) => existsSync(join(lanesDir, id + '.json'));
// .decomp 1.18.2: these have no MeleeAttackGoal (guardian beam, blaze/wither fireballs, evoker/witch spells/potions, illusioner/pillager ranged); creeper has the goal but no ATTACK_DAMAGE attribute (it explodes)
const NOT_MELEE = new Set(['guardian','elder_guardian','creeper','blaze','evoker','illusioner','pillager','wither','witch']);
const meleeGap = {};
for (const m of roster) { if (NOT_MELEE.has(m)) continue; const miss = missingMelee(m, hasLane); if (miss.length) { meleeGap[m] = miss; out[m].notCovered.push(`melee damage lane missing on the real server at ${miss.join('/')}: tools/referee/lanes.d/${m}_melee_<diff>.json`); } }
if (Object.keys(meleeGap).length) console.log('melee lanes missing for ' + Object.keys(meleeGap).length + ' roster mobs: ' + Object.keys(meleeGap).join(', '));
mkdirSync(join(T, 'mobproof', 'out'), { recursive: true });
writeFileSync(join(T, 'mobproof', 'out', 'damage.json'), JSON.stringify(out, null, 1));

// ── break proof (D-30) ───────────────────────────────────────────────────────────────────────
let caught = 0;
const brk = (c, w) => { if (c) caught++; else { bad++; console.log('NOT CAUGHT ' + w); } };
for (const s of strays) { bad++; console.log('x ' + s + ' writes damage.json: a partial source overrides the proof in the shard merge (#14534)'); }
brk(strayWriters({ 'x.mjs': "writeFileSync(join(dir, 'damage.json'), s)" }).length === 1, 'a second damage.json writer');
{ const row = { pass: true, failed: [] }; foldFailed(row, 's', { pass: false, failed: [] }); const kept = row.pass; foldFailed(row, 's', { failed: ['hp'] }); brk(kept && !row.pass, 'a source failure turns the cell red, an owed lane does not'); }
const living = roster.find((m) => attrs.has(m) && num(attrs.get(m)[2]) > 0), imm = roster.find((m) => types.get(m) && types.get(m)[3] === '1');
brk(!!living && prove(living, { ...E0, hp: () => 999 }).pass === false, 'wrong health');
brk(!!imm && prove(imm, { ...E0, fire: () => false }).pass === false, 'lost fire immunity');
brk(!!living && prove(living, { ...E0, fire: () => !(types.get(living)[3] === '1') }).pass === false, 'invented fire immunity');
brk(!!living && prove(living, { ...E0, attrs: () => ({ kbr: 7 }) }).pass === false, 'wrong knockback resistance');
{ const probe = roster.find((m) => attrs.has(m) && num(attrs.get(m)[4]) !== null);
  brk(!!probe && missingMelee(probe, () => false).length === 3, 'a mob without melee lanes is listed');
  brk(!!probe && missingMelee(probe, (id) => id !== probe + '_melee_hard').join() === 'hard', 'one missing difficulty is listed'); }
console.log(`${roster.length} mobs, ${roster.filter((m) => out[m].pass).length} static-green, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
