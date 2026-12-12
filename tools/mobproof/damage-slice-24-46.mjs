// #13405 (part of #9188): mobproof DAMAGE-TAKEN producer for roster mobs 24-46 of 91 (matrix order).
//   node tools/mobproof/damage-slice-24-46.mjs [outdir]  -> <outdir>/damage-slice-24-46.json  { mob: {pass, checked, notCovered, failed} }
// Measured through the real path (Combat.hurt / Physics.landed / Combat.knockback / EntityList.spawn), expected values from
// .decomp (DamageSource.java flags, LivingEntity timeUntilRegen, ZombieEntity attributes via DefaultAttributeRegistry) and the jar
// tables (entity-types fireImmune, entity-attributes knockbackResistance, fall-entities). Not wired into the shared matrix driver (#9189).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), TOOLS = join(HERE, '..'), ROOT = join(TOOLS, '..');
const F = Math.fround;
export const SLICE = [23, 46];   // 0-based [from, to) = mobs 24..46 of the roster
export const NOT_COVERED = ['real-server per-mob damage rows (referee armor/fall/drown/fire goldens cover skeleton/pig/cow only)'];
const ALIAS = { llama_decor: 'llama' };
const NOT_LIVING = new Set(['trident']);
const rd = (p) => readFileSync(p, 'utf8');
const tsv = (p) => rd(p).split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
/** DamageSource.java -> { name: {bypassesArmor, fire, outOfWorld} } keyed by the string name */
export function parseSources(java) {
  const t = {};
  for (const m of java.matchAll(/public static final DamageSource \w+ = new DamageSource\("(\w+)"\)([^;]*);/g)) t[m[1]] = { bypassArmor: /setBypassesArmor/.test(m[2]), fire: /setFire\(\)/.test(m[2]), outOfWorld: /setOutOfWorld/.test(m[2]) };
  return t;
}
/** CombatRules.getDamageAfterAbsorb */
export const absorb = (d, a, t) => { const f = 2 + t / 4, g = Math.min(Math.max(a - d / f, a * 0.2), 20); return F(d * (1 - g / 25)); };
/** names whose DefaultAttributeRegistry row is ZombieEntity.createZombieAttributes (base armor 2.0, ZombieEntity.java field_23724) */
export function zombieAttrMobs(registry, entityType) {
  const obf = {}; for (const m of entityType.matchAll(/EntityType<[^>]*> (field_\d+) = register\(\s*"(\w+)"/g)) obf[m[1]] = m[2];
  return new Set([...registry.matchAll(/\.put\(EntityType\.(field_\d+), ZombieEntity\.createZombieAttributes\(\)/g)].map((m) => obf[m[1]]));
}
const SRC = ['arrow', 'inFire', 'lava', 'onFire', 'drown', 'explosion', 'magic', 'wither', 'freeze', 'outOfWorld', 'cactus'];
const DS = { arrow: null, explosion: null };   // names that are built (not constants) in DamageSource.java
export function prove(M, roster, data, mutate) {
  const out = {}, Cb = M.Combat, Ph = M.Physics, Sv = M.Survival, W = M.World, CH = M.CH, STONE = M.States.stateOf('stone') | 0;
  const ds = data.sources, zom = data.zombieAttr;
  const fresh = () => { M.EntityList.clear(); W.init(1); for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); } for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) W.setBlock(x, 60, z, STONE); };
  // global rule checks (shared by every row)
  const g = []; let gChecked = 0; const gno = (c, t) => { gChecked++; if (!c) g.push(t); };
  for (const s of SRC) {
    const eng = Sv.DAMAGE[s], v = ds[s] || (s === 'arrow' || s === 'explosion' ? { bypassArmor: false, fire: false } : null);
    if (!gno(!!eng && !!v, `source ${s}: ${eng ? 'no DamageSource.java row' : 'no engine row'}`)) continue;
    gno(!!eng.bypassArmor === v.bypassArmor, `source ${s}: bypassArmor engine ${eng.bypassArmor} vs DamageSource.java ${v.bypassArmor}`);
    gno(!!eng.fire === v.fire, `source ${s}: fire engine ${eng.fire} vs DamageSource.java ${v.fire}`);
  }
  gno(Cb.INVULNERABLE_TICKS === data.regen20, `invulnerable ticks ${Cb.INVULNERABLE_TICKS} vs timeUntilRegen ${data.regen20}`);
  gno(Cb.HURT_DURATION === data.regenHalf, `hurt window ${Cb.HURT_DURATION} vs decomp ${data.regenHalf}`);
  if (mutate) mutate(M);
  for (const m of roster) {
    const name = ALIAS[m] || m, failed = g.slice(), nc = NOT_COVERED.slice(); let checked = gChecked;
    const no = (c, t) => { checked++; if (!c) failed.push(t); return !!c; };
    if (NOT_LIVING.has(name)) { nc.push('not a living entity: takes no LivingEntity damage'); out[m] = { pass: false, checked, notCovered: nc, failed }; out[m].pass = false; continue; }
    const spawn = () => { fresh(); const e = M.EntityList.spawn(name, 0.5, 61, 0.5); if (e) { e.maxHealth = e.health = 1000; e.invulnerableTime = 0; e.hurtTime = 0; e.lastHurt = 0; e.absorption = 0; } return e; };
    const e0 = spawn();
    if (!no(!!e0, 'spawn failed')) { out[m] = { pass: false, checked, notCovered: nc, failed }; continue; }
    const armor = zom.has(name) ? 2 : 0, fireImm = data.fireImmune[name] === 1;
    // attributes: knockback resistance + base armor
    no(Math.abs((e0.knockbackResistance || 0) - (data.kbRes[name] || 0)) <= 0.0501 && (name !== 'zombie' && name !== 'husk' && name !== 'zombie_villager' && name !== 'giant' ? (e0.knockbackResistance || 0) === (data.kbRes[name] || 0) : true), `knockbackResistance ${e0.knockbackResistance} vs jar ${data.kbRes[name]}`);
    // base armor is measured as the EFFECTIVE value through Combat.hurt below (the engine splits it between Ent.attrs and Equip.MOB_BASE_ARMOR)
    // melee
    let e = spawn(); Cb.hurt(e, 6, 0, true);
    no(Math.abs(1000 - e.health - absorb(6, armor, 0)) < 1e-3, `melee 6: took ${1000 - e.health} vs ${absorb(6, armor, 0)}`);
    // each source
    for (const s of SRC) {
      e = spawn(); const flags = Sv.DAMAGE[s] || {}, src = Object.assign({ source: s }, flags);
      Cb.hurt(e, 6, 0, false, src);
      const v = ds[s] || { bypassArmor: false, fire: false };
      let want = v.bypassArmor ? 6 : absorb(6, armor, 0);
      if (v.fire && fireImm) want = 0;
      no(Math.abs(1000 - e.health - want) < 1e-3, `${s} 6: took ${F(1000 - e.health)} vs ${want}`);
    }
    // invulnerability window: 6, then 6 again (nothing), then 8 (only the 2 extra, armoured)
    e = spawn(); Cb.hurt(e, 6, 0, true); no(e.invulnerableTime === data.regen20 && e.hurtTime === data.regenHalf, `window after hit: ${e.invulnerableTime}/${e.hurtTime}`);
    const h1 = e.health; Cb.hurt(e, 6, 0, true); no(e.health === h1, 'second equal hit inside the window was not swallowed');
    Cb.hurt(e, 8, 0, true); no(Math.abs(h1 - e.health - absorb(2, armor, 0)) < 1e-3, `bigger hit in window took ${h1 - e.health} vs ${absorb(2, armor, 0)}`);
    // knockback
    e = spawn(); e.vx = 0; e.vz = 0; Cb.knockback(e, 0.4, 1, 0);
    const kb = data.kbRes[name] || 0, k0 = e0.knockbackResistance || 0;
    no(Math.abs(-e.vx - 0.4 * (1 - k0)) < 1e-9, `knockback 0.4 gave ${-e.vx} vs ${0.4 * (1 - k0)}`);
    // fall 20 blocks onto stone
    e = spawn(); Ph.landed(e, 20, -1);
    const row = data.fall[name];
    let wf = null;
    if (row) wf = row.handle === 'false' ? 0 : row.compute === 'living' || row.compute === 'LivingEntity' ? 17 : row.computeOwner === 'HorseBaseEntity' ? 7 : row.computeOwner === 'GoatEntity' ? 7 : row.computeOwner === 'FoxEntity' ? 12 : null;
    if (no(wf !== null, 'no fall row')) no((e.pendingFallDamage | 0) === wf, `fall 20 blocks: ${e.pendingFallDamage} vs ${wf}`);
    out[m] = { pass: failed.length === 0 && nc.length === 0, checked, notCovered: nc, failed };
  }
  return out;
}
export async function load() {
  const { loadEngine } = await import('../loadsrc.mjs');
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07_world.js', '07h_entities.js', '09b_sky.js', '14b_physics.js', '07y_equip.js', '07i_entitylist.js', '07l_spawn.js', '14i_hand.js', '14j_combat.js', '14d_survival.js', '07zj_goat.js', '07zj_fox.js'] });
  M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(rd(join(ROOT, 'assets', 'entities.json'))) });
  const meta = JSON.parse(rd(join(ROOT, 'assets', 'items.meta.json'))); M.Items.init({ items: readFileSync(join(ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
  M.Entities.init(); M.EntityList.init(); M.Equip.init(); M.Hand.init(); M.Combat.init();
  return M;
}
export function loadData() {
  const D = join(ROOT, '.decomp', 'net', 'minecraft', 'entity'), live = rd(join(D, 'LivingEntity.java'));
  const fireImmune = {}, kbRes = {}, fall = {};
  for (const c of tsv(join(TOOLS, 'golden', 'entity-types-1.18.2.tsv'))) fireImmune[c[0]] = +c[3];
  for (const c of tsv(join(TOOLS, 'golden', 'entity-attributes-1.18.2.tsv'))) if (c[0] !== 'type') kbRes[c[0]] = +c[6] || 0;
  for (const c of tsv(join(TOOLS, 'golden', 'fall-entities-1.18.2.tsv'))) fall[c[0]] = { handle: c[2], compute: c[4], computeOwner: c[5] };
  const win = live.match(/\(float\)this\.timeUntilRegen > (\d+)\.0F/), reg = live.match(/this\.timeUntilRegen = (\d+);/);
  return { sources: parseSources(rd(join(D, 'damage', 'DamageSource.java'))), fireImmune, kbRes, fall, regenHalf: +win[1], regen20: +reg[1],
    zombieAttr: zombieAttrMobs(rd(join(D, 'attribute', 'DefaultAttributeRegistry.java')), rd(join(D, 'EntityType.java'))) };
}
export const sliceRoster = () => Object.keys(JSON.parse(rd(join(TOOLS, 'mobl3-mobs.json'))).mobs).slice(SLICE[0], SLICE[1]);
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const M = await load(), roster = sliceRoster(), res = prove(M, roster, loadData());
  const dir = process.argv[2] || join(HERE, 'out'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'damage-slice-24-46.json'), JSON.stringify(res, null, 1));
  try { const t = (await import('node:child_process')).execFileSync(process.execPath, [join(TOOLS, 'mobproofdamage2check.mjs')], { encoding: 'utf8' }); console.log(`${t.trim().split('\n').pop()}`); } catch (x) { console.log('mobproofdamage2: break check FAILED'); process.exit(1); }
  let bad = 0; for (const m of roster) { const r = res[m]; if (r.failed.length) { bad++; console.log(`FAIL ${m}: ${r.failed.slice(0, 6).join(' | ')}`); } }
  console.log(`mobproof damage 24-46: ${roster.length} mobs, ${bad} with failures, ${roster.filter((m) => res[m].pass).length} pass`);
  process.exit(bad ? 1 : 0);
}
