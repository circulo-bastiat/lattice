// #13556 DMG-MELEE-TAKEN: PLAYER melee TAKEN per roster mob, through the real Combat.attack (the left-click join) in the lockstep NoAI scene.
//   node tools/mobproof/damage-melee-taken.mjs [outdir]  ->  <outdir>/damage-melee-taken.json  (does NOT touch the matrix driver, #9189 wires it in)
// Per living mob: fist / iron sword / iron axe at full cooldown, crit (x1.5), sweep neighbour (1.0 through armor), a second blow inside the
// hurt window, a 1-HP death; health lost, hurtTime, invulnerableTime, lastDamageTaken and the knockback vector judged against
// DamageUtil.getDamageLeft / LivingEntity.damage / takeKnockback (.decomp), armor from the decomp ctor chain, maxHealth / kbRes from the jar tsv.
// Non-living rows are ruled from .decomp (see SPECIAL), never skipped.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { MELEE_ALL as MELEE_MOBS } from '../referee/pmeleescen.mjs';
import { loadCtx, factsFor, roster, ALIAS, scenes } from './damage-slice.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), T = join(HERE, '..');
export const factsOf = (m, ctx) => { const f = factsFor(m, ctx); return { ...f, armor: f.armorDecomp || 0 }; };
/** DamageUtil.getDamageLeft(damage, armor, toughness) */
export const damageLeft = (d, a, t = 0) => { const f = 2 + t / 4, g = Math.min(20, Math.max(a * 0.2, a - d / f)); return d * (1 - g / 25); };
const AMT = { hand: 1, sword: 6, axe: 9, crit: 9 };   // iron_sword 6, iron_axe 9 (item-attributes tsv); crit = sword x1.5
const ZOMBIE_KIN = new Set(['zombie', 'husk', 'drowned', 'zombie_villager', 'zombified_piglin', 'giant']);
export const MINECART = new Set(['minecart', 'chest_minecart', 'command_block_minecart', 'furnace_minecart', 'hopper_minecart', 'spawner_minecart', 'tnt_minecart']);
export const SPECIAL = {
  trident: 'ProjectileEntity: Entity.damage returns false, it survives', wither_skull: 'WitherSkullEntity.damage returns false', llama_spit: 'Entity.damage returns false', evoker_fangs: 'Entity.damage returns false',
  shulker_bullet: 'ShulkerBulletEntity.damage: remove + true', end_crystal: 'EndCrystalEntity.damage: any non-fire source removes it (explodes)', boat: 'BoatEntity.damage: wobble, breaks past 40', leash_knot: 'AbstractDecorationEntity.damage: kill() + true',
  armor_stand: 'ArmorStandEntity.damage: first blow wobbles (lastHitTime), a second within 5 ticks breaks it', ender_dragon: 'EnderDragonEntity.damage: the body returns false', shulker: 'ShulkerEntity.setVelocity is a no-op (no knockback)',
  player: 'one local player in the engine, no second victim (ruled)', player_slim: 'one local player in the engine, no second victim (ruled)' };
const HORSEY = new Set(['horse', 'donkey', 'mule', 'llama', 'trader_llama', 'llama_decor']);   // HorseEntity/AbstractDonkeyEntity ctor: base maxHealth = getChildHealthBonus() = 15 + nextInt(8) + nextInt(9) (jar tsv has the 53 default)
const Z = await scenes();
{ const table = {}; for (const line of readFileSync(join(T, 'golden', 'item-attributes-1.18.2.tsv'), 'utf8').split(/\r?\n/)) { if (!line || line[0] === '#') continue; const c = line.split('\t'); if (c[0] === 'item' || c.length < 9) continue; const r = (v) => Math.round(parseFloat(v) * 10000) / 10000; table[c[0]] = [r(c[6]), r(c[7]), +c[8]]; } Z.harnessM().Hand.bindAttrs(table); }
function swing(mob0, kind, o = {}) {
  const mob = ALIAS[mob0] || mob0, M = Z.harnessM(), r = {};
  const item = o.item || (kind === 'hand' ? null : kind === 'axe' ? 'iron_axe' : 'iron_sword');
  Z.engineZombieTrace(0, { mob, noAI: true, T: 8, extra: (EL, e, t) => {
    const P = M.Player;
    if (t === 0) { if (o.diff) M.Diff.set(o.diff); P.inventory = M.Inventory.create(); if (item) M.Inventory.setItem(P.inventory, P.slot, M.Inventory.stack(item, 1, 0, o.ench ? { Enchantments: o.ench.map(([id, l]) => ({ id: 'minecraft:' + id, lvl: l })) } : null)); if (o.effect) M.Effects.addStatusEffect(P, o.effect[0], 100000, o.effect[1], false, false); }
    const shot = (x) => ({ health: x.health, hurtTime: x.hurtTime, inv: x.invulnerableTime, last: x.lastHurt, removed: !!x.removed || !!x.dead, vel: [x.vx, x.vy, x.vz] });
    const hit = () => { P.sprinting = false; if (o.crit) { P.fallDistance = 1; P.onGround = false; } else { P.fallDistance = 0; P.onGround = true; } P.onClimbable = false; P.inWater = false; P.walkDist = P.walkDistO = 0; P.speed = 0.1; P.yaw = 0; P.x = e.x - 1.5; P.y = e.y; P.z = e.z; M.Hand.reset(); for (let i = 0; i < 40; i++) M.Hand.tickAttackStrength(); return M.Combat.attack(P, e); };
    if (t === 1) {
      if (M.Behave) M.Behave.gameTime = 1000;
      if ((mob === 'magma_cube' || mob === 'slime') && M.Slime && M.Slime.setSize) M.Slime.setSize(e, 1, false);   // a /summon without NBT is Size 0 -> size 1 (the real server's scene), not a random roll
      r.maxHealth = e.maxHealth; r.onGround = !!e.onGround; e.vx = e.vy = e.vz = 0;
      if (o.hp) e.health = o.hp; else if (e.maxHealth > 0) e.health = e.maxHealth = 1000;
      if (o.armor) { const IT = M.Items; ['boots', 'leggings', 'chestplate', 'helmet'].forEach((p, i) => M.Equip.setEquipped(e, [IT.FEET, IT.LEGS, IT.CHEST, IT.HEAD][i], { i: IT.of(o.armor + '_' + p), n: 1 })); }
      let nb = null; if (o.sweep) { nb = M.EntityList.spawn(mob, e.x + 0.5, e.y, e.z); nb.aiDisabled = true; if ((mob === 'magma_cube' || mob === 'slime') && M.Slime && M.Slime.setSize) M.Slime.setSize(nb, 1, false); nb.vx = nb.vy = nb.vz = 0; if (nb.maxHealth > 0) nb.health = nb.maxHealth = 1000; r.nbH = nb.health; }
      const h0 = e.health; r.res = hit(); const s = shot(e); Object.assign(r, s); r.lost = h0 - e.health; r.dead = !!e.dead;
      if (nb) { r.nbLost = r.nbH - nb.health; r.nbVel = [nb.vx, nb.vy, nb.vz]; r.swept = r.res && r.res.swept ? r.res.swept.length : 0; }
    }
    if (t === 3 && !o.hp) {
      if (M.Behave) M.Behave.gameTime = 1002; const h1 = e.health; const was = !!e.removed; hit(); r.lost2 = h1 - e.health; r.removed2 = !!e.removed && !was || (!!e.removed && was); r.inv2 = e.invulnerableTime; }
    if (e && t >= 1) (r.trace || (r.trace = [])).push({ t, ...shot(e), dead: !!e.dead });   // #13556: tick-by-tick record (health, hurtTime, invulnerableTime, knockback vector, death)
    return null; } });
  return r;
}
function knot() { const M = Z.harnessM(), k = M.Tame.getOrCreateKnot(5, 3, 5), ret = M.Tame.damageKnot(k); return { removed: !!k.removed, ret }; }
export function measure(mob) {
  const S = { };
  if (mob === 'leash_knot') { for (const k of ['hand', 'sword', 'axe']) S[k] = knot(); return S; }
  for (const k of ['hand', 'sword', 'axe']) { const r = swing(mob, k); S[k] = { lost: r.lost, lost2: r.lost2, hurtTime: r.hurtTime, inv: r.inv, last: r.last, vel: r.vel, removed: r.removed, removed2: r.removed2, onGround: r.onGround, maxHealth: r.maxHealth }; }
  { const tr = swing(mob, 'sword').trace; if (tr) S.trace = tr; }
  S.crit = { lost: swing(mob, 'sword', { crit: true }).lost };
  const sw = swing(mob, 'sword', { sweep: true }); S.sweep = { nbLost: sw.nbLost, lost: sw.lost, swept: sw.swept };
  S.death = { dead: swing(mob, 'sword', { hp: 1 }).dead };
  if (mob === 'zombie') { S.weapons = {}; for (const w of WEAPONS) S.weapons[w] = swing(mob, 'sword', { item: w }).lost; }   // #13556: the other weapons of the real-server golden
  S.srv = {}; for (const [m, id, o, key] of ENCH_CASES) if (m === mob) { const r = swing(mob, 'sword', o); S.srv[id] = key === 'lost2' ? r.nbLost : r.lost; }   // #13556: the enchant / effect / armour / sweep cases of the real-server golden
  if (mob === 'zombie') { S.diffs = {}; for (const d of DIFFS) { const f = (kind, o) => { const r = swing(mob, kind, { ...o, diff: d }); return { lost: r.lost, lost2: r.lost2, hurtTime: r.hurtTime }; }; S.diffs[d] = { hand: f('hand', {}), iron: f('sword', {}), crit_iron: f('sword', { crit: true }) }; } Z.harnessM().Diff.set('normal'); }
  const M = Z.harnessM(); S.attrs = M.Entities.attrsOf(ALIAS[mob] || mob) || null;
  return S;
}
export const DIFFS = ['easy', 'normal', 'hard'];
const near = (a, b) => Math.abs(a - b) < 1e-4;
/** Real 1.18.2 server evidence (golden player-melee.json, tools/referee/runpmelee.mjs: a growbot's own Attack packet on a NoAI mob): [mob, golden case, engine reading, what]. */
export const WEAPONS = ['wooden_sword', 'diamond_sword', 'netherite_sword', 'diamond_axe', 'trident', 'iron_pickaxe'];
const E = (item, ench) => ({ item, ench });
export const ENCH_CASES = [['zombie', 'zombie_sharp5', E('diamond_sword', [['sharpness', 5]])], ['zombie', 'zombie_smite5', E('diamond_sword', [['smite', 5]])], ['pig', 'pig_smite5', E('diamond_sword', [['smite', 5]])],
  ['spider', 'spider_bane5', E('iron_sword', [['bane_of_arthropods', 5]])], ['zombie', 'zombie_bane5', E('iron_sword', [['bane_of_arthropods', 5]])], ['zombie', 'zombie_iron_armored', { item: 'diamond_sword', armor: 'iron' }],
  ['zombie', 'zombie_strength2', { item: 'iron_sword', effect: ['strength', 1] }], ['zombie', 'zombie_weakness1', { item: 'iron_sword', effect: ['weakness', 0] }],
  ['zombie', 'zombie_crit_sharp5', { ...E('diamond_sword', [['sharpness', 5]]), crit: true }],
  ['pig', 'pig_sweep_edge3', { ...E('diamond_sword', [['sweeping', 3]]), sweep: true }, 'lost2'], ['pig', 'pig_sweep_axe', { item: 'diamond_axe', sweep: true }, 'lost2']];
export const SERVER_PAIRS = [...ENCH_CASES.map(([m, id, , key]) => [m, id, (S) => S.srv && S.srv[id], id, key]),
  ...WEAPONS.map((w) => ['zombie', 'zombie_' + (w === 'wooden_sword' ? 'wood_sword' : w), (S) => S.weapons && S.weapons[w], w.replace('_', ' ')]),
  ['zombie', 'zombie_hand', (S) => S.hand.lost, 'fist'], ['zombie', 'zombie_iron_sword', (S) => S.sword.lost, 'iron sword'], ['zombie', 'zombie_iron_axe', (S) => S.axe.lost, 'iron axe'],
  ['zombie', 'zombie_crit_iron', (S) => S.crit.lost, 'iron sword critical'],
  ...MELEE_MOBS.flatMap((m) => [[m, m + '_hand', (S) => S.hand.lost, 'fist'], [m, m + '_iron_sword', (S) => S.sword.lost, 'iron sword'], [m, m + '_iron_axe', (S) => S.axe.lost, 'iron axe'], [m, m + '_crit_iron', (S) => S.crit.lost, 'iron sword critical']]),   // #13556: the per-mob rows of the same golden
  ...['zombie', ...MELEE_MOBS].filter((m) => m !== 'giant').flatMap((m) => [[m, m + '_sweep_iron', (S) => S.sweep.lost, 'iron sword sweep primary'], [m, m + '_sweep_iron', (S) => S.sweep.nbLost, 'iron sword sweep neighbour', 'lost2']]),   // #13556: per-mob sweep on the real server
  ['pig', 'pig_sweep_plain', (S) => S.sweep.nbLost, 'sweep neighbour', 'lost2']];
export function loadServerGolden() { for (const f of [join(T, 'referee', 'lockstep', 'golden', 'player-melee.json'), process.env.MCLITE_REFEREE_DIR && join(process.env.MCLITE_REFEREE_DIR, 'golden', 'player-melee.json'), join(homedir(), '.mclite-referee', '1.18.2', 'golden', 'player-melee.json'), join(T, '..', '..', 'mclite-store', 'golden', 'player-melee.json'), join(T, 'referee', 'lockstep', 'golden', 'player-melee.json')]) if (f && existsSync(f)) return JSON.parse(readFileSync(f, 'utf8')); return null; }
/** the engine's reading vs the real server's, per pair that names this mob; returns { checked, failed } (empty when no golden is on this machine) */
export function serverJudge(mob, S, gold) {
  const checked = [], failed = []; if (!gold || !S || !S.sword) return { checked, failed };
  for (const [m, id, read, what, key] of SERVER_PAIRS) { if (m !== mob) continue; const c = gold.cases[id], want = c && c[key || 'lost'] && c[key || 'lost'][0], got = read(S); checked.push(`real server: ${mob} ${what} health lost ${want}`); if (typeof want !== 'number' || typeof got !== 'number' || !(Math.abs(got - want) <= 0.001)) failed.push(`real server ${mob} ${what}: engine ${got}, server ${want}`); }
  return { checked, failed };
}
/** golden player-melee-diff.json: the same blow on the real server at easy/normal/hard (health lost, HurtTime 20 ms after, the second blow at once). The player's damage to a mob does not scale with difficulty; hurtTime is 10 (read 9..10 after 20 ms); the second blow is swallowed. */
export function loadDiffGolden() { for (const f of [process.env.MCLITE_REFEREE_DIR && join(process.env.MCLITE_REFEREE_DIR, 'golden', 'player-melee-diff.json'), join(homedir(), '.mclite-referee', '1.18.2', 'golden', 'player-melee-diff.json'), join(T, '..', '..', 'mclite-store', 'golden', 'player-melee-diff.json')]) if (f && existsSync(f)) return JSON.parse(readFileSync(f, 'utf8')); return null; }
export function diffJudge(mob, S, gd) {
  const checked = [], failed = []; if (!gd || !S || !S.diffs || mob !== 'zombie') return { checked, failed };
  for (const d of DIFFS) for (const k of ['hand', 'iron', 'crit_iron']) {
    const c = gd.cases[`zombie_${k}_${d}`], e = S.diffs[d] && S.diffs[d][k]; if (!c || !e) { failed.push(`real server: no case zombie_${k}_${d}`); continue; }
    checked.push(`real server ${d}: zombie ${k} lost / hurtTime / second blow`);
    if (!near(e.lost, c.lost[0])) failed.push(`${d} ${k} lost: engine ${e.lost}, server ${c.lost[0]}`);
    const top = Math.max(...c.ht); if (!(e.hurtTime <= top && e.hurtTime >= top - 1)) failed.push(`${d} ${k} hurtTime: engine ${e.hurtTime}, server ${c.ht}`);
    if (!near(e.lost2, c.lost2[0])) failed.push(`${d} ${k} second blow: engine ${e.lost2}, server ${c.lost2[0]}`);
  }
  return { checked, failed };
}
export function judge(mob, facts, S, gold, gd) {
  const failed = [], checked = [], eq = (what, got, want) => { checked.push(what); if (!(typeof got === 'number' && typeof want === 'number' ? near(got, want) : got === want)) failed.push(`${what}: engine ${got}, vanilla ${want}`); };
  if (mob === 'player' || mob === 'player_slim') return { pass: true, checked: ['ruled: ' + SPECIAL[mob]], notCovered: [], failed };
  const W = ['hand', 'sword', 'axe'];
  if (MINECART.has(mob)) {   // AbstractMinecartEntity.damage: wobble += amount * 10, breaks when > 40 (fist 10 survives, sword 60 / axe 90 break)
    eq('fist does not break the cart', S.hand.removed, false); eq('sword breaks the cart (wobble 60 > 40)', S.sword.removed, true); eq('axe breaks the cart', S.axe.removed, true);
    return { pass: !failed.length, checked, notCovered: ['hurtTime (no LivingEntity)'], failed };
  }
  if (mob === 'armor_stand') { eq('first blow does not break', S.hand.removed, false); eq('second blow within 5 ticks breaks', S.hand.removed2, true); return { pass: !failed.length, checked: checked.concat('ruled: ' + SPECIAL[mob]), notCovered: [], failed }; }
  if (mob === 'end_crystal') { for (const w of W) eq(`${w} removes the crystal`, S[w].removed, true); return { pass: !failed.length, checked, notCovered: [], failed }; }
  if (mob === 'ender_dragon') { for (const w of W) eq(`${w} on the body takes nothing`, S[w].lost, 0); return { pass: !failed.length, checked: checked.concat('ruled: ' + SPECIAL[mob]), notCovered: ['head hits (damagePart)'], failed }; }
  if (SPECIAL[mob] && !facts) {   // projectiles / fangs / spit / bullets / boat / knot
    const dies = mob === 'shulker_bullet' || mob === 'leash_knot';
    for (const w of W) { if (mob === 'boat') continue; eq(`${w}: removed`, S[w].removed, dies); }
    if (mob === 'boat') { eq('fist does not break the boat', S.hand.removed, false); eq('sword breaks the boat', S.sword.removed, true); }
    return { pass: !failed.length, checked: checked.concat('ruled: ' + SPECIAL[mob]), notCovered: [], failed };
  }
  if (mob === 'slime' || mob === 'magma_cube') facts = { ...facts, maxHealth: 1, armor: mob === 'magma_cube' ? 3 : 0 };   // the scene is Size 1 (/summon without NBT): SlimeEntity.setSize maxHealth = size*size, MagmaCubeEntity.getArmor = size*3
  if (HORSEY.has(mob)) { checked.push('maxHealth in 15..30 (15 + nextInt(8) + nextInt(9))'); if (!(S.sword.maxHealth >= 15 && S.sword.maxHealth <= 30)) failed.push(`maxHealth ${S.sword.maxHealth} outside 15..30`); } else eq('maxHealth', S.sword.maxHealth, facts.maxHealth); eq('knockbackResistance', S.attrs ? S.attrs.kbRes : null, facts.kbRes); 
  const A = facts.armor || 0;
  for (const w of W) {
    eq(`${w} health lost`, S[w].lost, damageLeft(AMT[w], A)); eq(`${w} hurtTime`, S[w].hurtTime, 10); eq(`${w} invulnerableTime`, S[w].inv, 20); eq(`${w} lastDamageTaken`, S[w].last, AMT[w]);
  }
  eq('second blow in the window is swallowed', S.sword.lost2, 0);
  eq('crit health lost (x1.5)', S.crit.lost, damageLeft(AMT.crit, A));
  eq('sweep neighbour lost (1.0 through armor)', S.sweep.nbLost, damageLeft(1, A));
  eq('1-HP mob dies to a sword', S.death.dead, true);
  // knockback: takeKnockback(0.4 * (1 - resistance)): horizontal s, vertical min(0.4, s) when grounded
  const v = S.sword.vel, h = Math.hypot(v[0], v[2]), res = facts.kbRes || 0, bonus = ZOMBIE_KIN.has(mob) ? 0.05 : 0;
  const lo = 0.4 * (1 - res - bonus), hi = 0.4 * (1 - res), noKb = mob === 'shulker' || res >= 1;
  checked.push('knockback vector');
  if (noKb) { if (h !== 0 || v[1] !== 0) failed.push(`knockback: engine [${v}], vanilla none`); }
  else { if (h < lo - 1e-4 || h > hi + 1e-4) failed.push(`knockback horizontal ${h}, vanilla ${lo}..${hi}`); if (S.sword.onGround && (v[1] < lo - 1e-4 || v[1] > hi + 1e-4)) failed.push(`knockback vertical ${v[1]}, vanilla ${lo}..${hi}`); }
  const sv = serverJudge(mob, S, gold), dv = diffJudge(mob, S, gd === undefined ? loadDiffGolden() : gd); failed.push(...sv.failed, ...dv.failed);
  return { pass: !failed.length, checked: checked.concat(sv.checked, dv.checked), notCovered: ['real-server tick trace per mob' + (sv.checked.length ? ' (single blows judged against the real server for this mob)' : ' (no server golden for this mob)')].concat(mob === 'giant' ? ['sweep neighbour on the real server (overlapping NoAI giants push apart out of the 3-block range)'] : []), failed };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { execFileSync } = await import('node:child_process');
  try { console.log(execFileSync(process.execPath, [join(T, 'mobproofmeleetakencheck.mjs')], { encoding: 'utf8' }).trim().split('\n').pop()); } catch (e) { console.log('damage-melee-taken: break check FAILED\n' + (e.stdout || '')); process.exit(1); }
  const ctx = loadCtx(), out = {}, gold = loadServerGolden(); let bad = 0;
  for (const m of roster()) {
    const living = !!ctx.attrs.get(ALIAS[m] || m), f = living ? factsOf(m, ctx) : null;
    out[m] = (m === 'player' || m === 'player_slim') ? judge(m, null, null) : judge(m, f, measure(m), gold);
    if (!out[m].pass) { bad++; console.log('FAIL ' + m + ': ' + out[m].failed.join('; ')); }
  }
  const dir = process.argv[2] || join(HERE, 'out'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'damage-melee-taken.json'), JSON.stringify(out, null, 1));
  console.log(`damage-melee-taken: ${Object.keys(out).length} mobs, ${bad} with mismatches`);
  process.exit(bad ? 1 : 0);
}
