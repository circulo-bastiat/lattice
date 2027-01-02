// #13407 (part of #9188): mobproof DAMAGE-TAKEN producer for roster mobs 70-91 of 91 (matrix order).
//   node tools/mobproof/damage-slice-70-91.mjs [outdir]  -> <outdir>/damage-slice-70-91.json  { mob: {pass, checked, notCovered, failed} }
// Real path: Combat.hurt / Physics.landed / Combat.knockback / Combat.fireImmuneOf / EntityList.spawn. Expected values from .decomp
// (DamageSource.java flags, LivingEntity timeUntilRegen, createWitherAttributes armor 4, ShulkerEntity.setVelocity no-op, Entity.setOnFireFromLava
// gate = isFireImmune) and the jar tables (entity-types fireImmune, entity-attributes knockbackResistance, fall-entities).
// Vanilla has NO fire-immunity gate inside damage(): the callers gate (Entity.java:432/494), so a direct fire hit lands on every mob and
// the producer instead proves the gate input (Combat.fireImmuneOf) against the jar. Not wired into the shared matrix driver (#9189).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, loadData as loadBase, parseSources, absorb } from './damage-slice-24-46.mjs';
export { load, parseSources, absorb };
const HERE = dirname(fileURLToPath(import.meta.url)), TOOLS = join(HERE, '..'), ROOT = join(TOOLS, '..');
export const SLICE = [69, 91];   // 0-based [from, to) = mobs 70..91
const rd = (p) => readFileSync(p, 'utf8');
// why a roster entry has no LivingEntity.damage path to measure (each is a different engine path / not an entity of its own)
export const OWN_PATH = { armor_stand: 'ArmorStandEntity.damage own path (Cb.armorStandDamage, #4392), no LivingEntity armor absorb', player_slim: 'skin-model variant of player, not a separate EntityType', shulker_bullet: 'not a living entity (ShulkerBulletEntity.damage pops it)', wither_skull: 'not a living entity', minecart: 'vehicle, not a living entity', chest_minecart: 'vehicle', command_block_minecart: 'vehicle', furnace_minecart: 'vehicle', hopper_minecart: 'vehicle', spawner_minecart: 'vehicle', tnt_minecart: 'vehicle' };
const SRC = ['arrow', 'inFire', 'lava', 'onFire', 'drown', 'explosion', 'magic', 'wither', 'freeze', 'outOfWorld', 'cactus'];
export function prove(M, roster, data, mutate) {
  const out = {}, Cb = M.Combat, Ph = M.Physics, Sv = M.Survival, W = M.World, CH = M.CH, STONE = M.States.stateOf('stone') | 0;
  const ds = data.sources;
  const fresh = () => { M.EntityList.clear(); W.init(1); for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); } for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) W.setBlock(x, 60, z, STONE); };
  const g = []; let gChecked = 0; const gno = (c, t) => { gChecked++; if (!c) g.push(t); return !!c; };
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
    const failed = g.slice(), nc = []; let checked = gChecked;
    const no = (c, t) => { checked++; if (!c) failed.push(t); return !!c; };
    if (OWN_PATH[m]) { nc.push(OWN_PATH[m]); out[m] = { pass: false, checked, notCovered: nc, failed }; continue; }
    if (m === 'ender_dragon') nc.push('dragon part hit-testing / damagePart (#2708, #3823) is its own path; a bare dragon entity takes the generic LivingEntity rules');
    if (m === 'wither') nc.push('wither invulnerable-timer (220 ticks after spawn) not measured');
    nc.push('real-server per-mob damage rows (referee goldens cover skeleton/pig/cow only)');
    const spawn = () => { fresh(); const e = M.EntityList.spawn(m, 0.5, 61, 0.5); if (e) { e.maxHealth = e.health = 1000; e.invulnerableTime = 0; e.hurtTime = 0; e.lastHurt = 0; e.absorption = 0; } return e; };
    const e0 = spawn();
    if (!no(!!e0, 'spawn failed')) { out[m] = { pass: false, checked, notCovered: nc, failed }; continue; }
    const armor = data.armor[m] || 0, fireImm = data.fireImmune[m] === 1;
    // attributes
    no((e0.knockbackResistance || 0) === (data.kbRes[m] || 0), `knockbackResistance ${e0.knockbackResistance} vs jar ${data.kbRes[m]}`);
    no(Cb.fireImmuneOf(e0) === fireImm, `fire immunity gate (Combat.fireImmuneOf) ${Cb.fireImmuneOf(e0)} vs jar ${fireImm}`);
    // melee + each source (a direct hurt with a fire source lands even on a fire-immune mob: the callers gate, Entity.java:494)
    let e = spawn(); Cb.hurt(e, 6, 0, true);
    no(Math.abs(1000 - e.health - absorb(6, armor, 0)) < 1e-3, `melee 6: took ${1000 - e.health} vs ${absorb(6, armor, 0)} (armor ${armor})`);
    for (const s of SRC) {
      e = spawn(); Cb.hurt(e, 6, 0, false, Object.assign({ source: s }, Sv.DAMAGE[s] || {}));
      const v = ds[s] || { bypassArmor: false }, want = (data.immune[m] || []).includes(s) ? 0 : v.bypassArmor ? 6 : absorb(6, armor, 0);   // WitherEntity.damage: DROWN -> false
      no(Math.abs(1000 - e.health - want) < 1e-3, `${s} 6: took ${Math.fround(1000 - e.health)} vs ${want}`);
    }
    // invulnerability window
    e = spawn(); Cb.hurt(e, 6, 0, true); no(e.invulnerableTime === data.regen20 && e.hurtTime === data.regenHalf, `window after hit: ${e.invulnerableTime}/${e.hurtTime}`);
    const h1 = e.health; Cb.hurt(e, 6, 0, true); no(e.health === h1, 'second equal hit inside the window was not swallowed');
    Cb.hurt(e, 8, 0, true); no(Math.abs(h1 - e.health - absorb(2, armor, 0)) < 1e-3, `bigger hit in window took ${h1 - e.health} vs ${absorb(2, armor, 0)}`);
    // knockback (ShulkerEntity.setVelocity is a no-op: never moves)
    e = spawn(); e.vx = 0; e.vz = 0; Cb.knockback(e, 0.4, 1, 0);
    const wk = data.noVelocity.has(m) ? 0 : 0.4 * (1 - (data.kbRes[m] || 0));
    no(Math.abs(-e.vx - wk) < 1e-9, `knockback 0.4 gave ${-e.vx} vs ${wk}`);
    // fall 20 blocks
    e = spawn(); Ph.landed(e, 20, -1);
    const row = data.fall[m]; let wf = null;
    if (row) wf = row.handle === 'false' ? 0 : row.compute === 'living' || row.compute === 'LivingEntity' ? 17 : row.computeOwner === 'HorseBaseEntity' || row.computeOwner === 'GoatEntity' ? 7 : row.computeOwner === 'FoxEntity' ? 12 : null;
    if (no(wf !== null, 'no fall row')) no((e.pendingFallDamage | 0) === wf, `fall 20 blocks: ${e.pendingFallDamage} vs ${wf}`);
    out[m] = { pass: failed.length === 0, checked, notCovered: nc, failed };
  }
  return out;
}
export function loadData() {
  const d = loadBase(), E = join(ROOT, '.decomp', 'net', 'minecraft', 'entity');
  const wither = rd(join(E, 'boss', 'WitherEntity.java')), shulker = rd(join(E, 'mob', 'ShulkerEntity.java'));
  const wa = wither.match(/createWitherAttributes[\s\S]*?field_23724, ([\d.]+)\)/);
  d.armor = { wither: wa ? +wa[1] : 0 };
  d.immune = { wither: /\$\$0 == DamageSource\.DROWN \|\| \$\$0\.getAttacker\(\) instanceof WitherEntity/.test(wither) ? ['drown'] : [] };
  d.noVelocity = new Set(/public void setVelocity\(Vec3d \$\$0\) \{\s*\}/.test(shulker) ? ['shulker'] : []);
  return d;
}
export const sliceRoster = () => Object.keys(JSON.parse(rd(join(TOOLS, 'mobl3-mobs.json'))).mobs).slice(SLICE[0], SLICE[1]);
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const M = await load(), roster = sliceRoster(), res = prove(M, roster, loadData());
  const dir = process.argv[2] || join(HERE, 'out'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'damage-slice-70-91.json'), JSON.stringify(res, null, 1));
  try { const t = (await import('node:child_process')).execFileSync(process.execPath, [join(TOOLS, 'mobproofdamage4check.mjs')], { encoding: 'utf8' }); console.log(`${t.trim().split('\n').pop()}`); } catch (x) { console.log('mobproofdamage4: break check FAILED'); process.exit(1); }
  let bad = 0; for (const m of roster) { const r = res[m]; if (r.failed.length) { bad++; console.log(`FAIL ${m}: ${r.failed.slice(0, 6).join(' | ')}`); } }
  console.log(`mobproof damage 70-91: ${roster.length} mobs, ${bad} with failures, ${roster.filter((m) => res[m].pass).length} pass, ${roster.filter((m) => OWN_PATH[m]).length} not-covered (own path/non-living)`);
  process.exit(bad ? 1 : 0);
}
