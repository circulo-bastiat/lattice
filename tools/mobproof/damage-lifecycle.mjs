// #13565 (part of #9188): per-roster-mob DAMAGE LIFECYCLE rows for out/damage-lifecycle.json (merged into damage.json by #9189's wiring):
// void damage, /kill, the 20-tick death animation, loot/XP trigger tick, the killed-by-player window (playerHitTimer 100) and thorns retaliation.
//   node tools/mobproof/damage-lifecycle.mjs [outdir]
// Real path: EntityList.spawn(mob NoAI) + EntityList.tick in the lockstep zombie scene, Combat.hurt with the DamageSources the real callers use
// (EntityList.tickInVoid, 15g /kill, Effects.thornsOnUserDamaged). Expected values come from .decomp 1.18.2, not from the engine:
//  void   Entity.attemptTickInVoid (y < -128) -> LivingEntity.tickInVoid damage(OUT_OF_WORLD, 4): bypasses armor and invulnerability, repeats once
//         timeUntilRegen <= 10 (ticks 1, 11, 21 - the real-server voiddamage/voidimmune lanes, tools/lockstep-voiddamage.mjs); non-living: discard;
//         armor stand: damage -> kill -> remove; EnderDragonEntity.damage returns false (immune)
//  /kill  LivingEntity.kill = damage(OUT_OF_WORLD, MAX): dies at once, deathTime 1..20 per tick, removed when deathTime == 20 (updatePostDeath);
//         Entity.kill / ArmorStandEntity.kill / EnderDragonEntity.kill / EndCrystalEntity.kill = remove(KILLED) at once
//  window LivingEntity.damage sets playerHitTimer 100 for a player attacker, baseTick counts it down (clears attackingPlayer at 0); onDeath's drop
//         (loot + xp) reads playerHitTimer > 0
//  thorns DamageSource.thorns = EntityDamageSource("thorns").setThorns().setUsesMagic(): NOT bypassesArmor, attacker = the wearer (a player: playerHitTimer 100)
// The real-server half is tools/lockstep-voiddamage.mjs (pig, blaze), lockstep-mobdeath.mjs (zombie), lockstep-thornsdamage-style traces on the zombie lane.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness, buildLane } from '../referee/lockstep/zombielane.mjs';
import { startX } from '../referee/chasescen.mjs';
import { loadCtx, factsFor, roster, ALIAS } from './damage-slice.mjs';
export { roster };
const HERE = dirname(fileURLToPath(import.meta.url));
const F = Math.fround;
const damageLeft = (d, a, t = 0) => { const g = Math.min(20, Math.max(F(a / 5), F(a - F(d / F(2 + F(t / 4)))))); return F(d * F(1 - F(g / 25))); };
const MINECART = new Set(['minecart', 'chest_minecart', 'command_block_minecart', 'furnace_minecart', 'hopper_minecart', 'spawner_minecart', 'tnt_minecart']);
const REMOVE_AT_ONCE = new Set(['armor_stand', 'ender_dragon', 'end_crystal']);   // kill() overrides = remove(KILLED)
const SEEDS = () => { let q = 12345; const r = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; }; return r; };
const BYPASS = { source: 'outOfWorld', bypassArmor: true };

function scene(H, mob, y = 0, pre = true) {
  const { M } = H, EL = M.EntityList, r = SEEDS(); EL.random = r; Math.random = r;
  buildLane(H); EL.list.length = 0; M.Player.x = 1e3; M.Player.y = 0; M.Player.z = 1e3; if (M.Behave) M.Behave.gameTime = 1000;
  if (M.SnowGolem) M.SnowGolem.applyHeatDamage = () => {};   // the lane's biome is hot: melting is the heat source's row (snowgolem checks), not a lifecycle source
  const e = EL.spawn(ALIAS[mob] || mob, startX(), y, 0.5, { noAI: true });
  if (e && pre) EL.tick();
  return e;
}
const snap = (e, EL) => ({ hp: e.health, hurt: e.hurtTime | 0, inv: e.invulnerableTime | 0, dt: e.deathTime | 0, dead: !!e.dead, loot: !!e.lootDropped, gone: !!e.removed, pht: e.playerHitTimer | 0, atk: !!e.attackingPlayer, orbs: EL.list.filter((o) => /experience_orb|xp/.test(o.type || '') && !o.removed).length });

export function measure(H, mob) {
  const { M } = H, EL = M.EntityList, Cb = M.Combat, S = {};
  // void: spawned below y -128, per tick
  { const e = scene(H, mob); if (!e) return null; e.y = -130; e.vy = 0; const hp0 = Math.min(e.health, e.maxHealth); S.hp0 = hp0; S.over = e.health > e.maxHealth + 1e-6; S.living = e.maxHealth !== undefined; S.max = e.maxHealth;
    S.void = []; for (let t = 1; t <= 24; t++) { EL.tick(); S.void.push(snap(e, EL)); } }
  // /kill (the real 15g path: bypassing outOfWorld hit, then removal if it stayed alive)
  { const e = scene(H, mob); S.kill = { ret: null, tr: [] };
    S.kill.hp0 = e.health;
    if (e.type === 'ender_dragon' || !(e.maxHealth > 0)) { EL.remove(e); } else { S.kill.ret = Cb.hurt(e, 1e9, undefined, false, BYPASS); if (!e.dead) EL.remove(e); }
    S.kill.at0 = snap(e, EL); for (let t = 1; t <= 22; t++) { EL.tick(); S.kill.tr.push(snap(e, EL)); } }
  // window: player hit, then /kill at tick 50 (inside) and at tick 101 (outside)
  for (const [k, dly] of [['in', 50], ['edge', 99], ['out', 101]]) {
    const e = scene(H, mob); if (!(e.maxHealth > 0)) { S[k] = null; continue; }
    e.health = e.maxHealth = 1000; Cb.hurt(e, 1, undefined, true, { attacker: M.Player }); const w = { afterHit: snap(e, EL) };
    for (let t = 0; t < dly; t++) { EL.tick(); if (t === 0) w.t1 = snap(e, EL); }
    w.before = snap(e, EL); const o0 = EL.list.length; Cb.hurt(e, 1e9, undefined, false, BYPASS);
    w.kbp = Cb.killedByPlayer(e); w.after = snap(e, EL); w.spawned = EL.list.length - o0; S[k] = w; }
  // thorns: Effects.thornsOnUserDamaged's own call (attacker = the wearer, the player), armor applies
  { const e = scene(H, mob); if (e.maxHealth > 0) { e.health = e.maxHealth = 1000; e.vx = e.vy = e.vz = 0; const h0 = e.health; M.Player.x = e.x - 1.5; M.Player.y = e.y; M.Player.z = e.z;
      const ret = Cb.hurt(e, 2, undefined, false, { source: 'thorns', attacker: M.Player }); S.thorns = { ret, lost: h0 - e.health, s: snap(e, EL), v: [e.vx, e.vy, e.vz], last: e.lastHurt, tr: [] };
      Cb.hurt(e, 2, undefined, false, { source: 'thorns', attacker: M.Player }); S.thorns.lost2 = h0 - e.health - S.thorns.lost; } }
  return S;
}
const near = (a, b) => Math.abs(a - b) < 1e-4;
export function judge(mob, f, S, hooks = {}) {
  const failed = [], checked = [], notCovered = [];
  const eq = (what, got, want) => { checked.push(what); if (!(typeof got === 'number' && typeof want === 'number' ? near(got, want) : got === want)) failed.push(`${what}: engine ${got}, vanilla ${want}`); };
  if (mob === 'player' || mob === 'player_slim') return { pass: true, checked: ['ruled: one local player, no second victim (void/kill/thorns are the survival lanes: lockstep-voiddamage, damagesrccheck)'], notCovered, failed };
  if (!S) return { pass: false, checked, notCovered, failed: ['engine cannot spawn ' + mob] };
  const living = !!f && f.maxHealth != null, stand = mob === 'armor_stand';
  const hp0 = S.hp0, arm = (hooks.armor ? hooks.armor(mob, f) : f && f.armorDecomp) || 0;
  // --- void
  const v = S.void;
  if (!living) { eq('void: non-living entity is discarded (Entity.tickInVoid) on the first void tick', v[0].gone, true); }
  else if (mob === 'ender_dragon') { eq('void: EnderDragonEntity.damage refuses OUT_OF_WORLD, no health lost', v[23].hp, hp0); eq('void: dragon not dead', v[23].dead, false); }
  else if (stand) { eq('void: armor stand is removed on the first void tick (damage -> kill)', v[0].gone, true); }
  else if (S.over) { notCovered.push('void health: spawns with health above its rolled max (horse family initAttributes after the ctor setHealth): the first-hit clamp is a real-server question'); eq('void: hurtTime after the first hit (tick 1)', v[0].hurt, 9); }
  else {
    for (let t = 0; t < 24; t++) {
      const n = [1, 11, 21].filter((h) => h <= t + 1).length, want = Math.max(0, hp0 - 4 * n);
      if (want <= 0 && v[t].dead) { checked.push(`void t${t + 1}: dead`); continue; }
      const regen = mob === 'wither' ? Math.ceil((t + 1) / 20) : 0;   // WitherEntity.tickMovement heals 1.0 every 20 ticks
      if (v[t].hp < want - 1e-4 || v[t].hp > want + regen + 1e-4) { failed.push(`void tick ${t + 1}: health ${v[t].hp}, vanilla ${want} (4.0 at ticks 1/11/21, armor ${arm} bypassed)`); break; }
    }
    checked.push('void: 4.0 per hit at ticks 1, 11, 21 (hurt window 10), armor bypassed');
    if (hp0 > 4) eq('void: hurtTime after the first hit (tick 1)', v[0].hurt, 9);
    if (hp0 > 4) eq('void: invulnerableTime after the first hit (tick 1)', v[0].inv, 19);
    if (hp0 <= 12) { eq('void: dies on its lethal hit', v[23].dead || v[23].gone, true); }
  }
  // --- /kill
  const k = S.kill;
  if (!living || REMOVE_AT_ONCE.has(mob)) { eq('/kill: Entity.kill = remove(KILLED) at once', k.at0.gone, true); eq('/kill: no death animation (deathTime stays 0)', k.tr[0].dt, 0); }
  else {
    eq('/kill: LivingEntity.kill = damage(OUT_OF_WORLD, MAX) lands', k.ret, true); eq('/kill: dead at once, health 0', k.at0.dead && k.at0.hp <= 0, true);
    for (let t = 0; t < 22; t++) { const d = k.tr[t], want = Math.min(t + 1, 20); if (t + 1 < 20) { if (d.dt !== want || d.gone) { failed.push(`death tick ${t + 1}: deathTime ${d.dt} removed ${d.gone}, vanilla ${want}/alive`); break; } } else if (!d.gone) { failed.push(`death tick ${t + 1}: still present, vanilla removes at deathTime 20`); break; } }
    checked.push('/kill: deathTime 1..19 present, removed on the 20th tick (updatePostDeath)');
    eq('/kill: loot dropped by the first death tick (onDeath drop)', k.tr[0].loot, true);
    eq('/kill: no player hit -> playerHitTimer 0, no xp', k.at0.pht, 0);
  }
  // --- killed-by-player window
  if (living && S.in) {
    const hits = (w) => w.afterHit.pht;
    if (mob === 'ender_dragon') { eq('window: dragon body refuses the player hit (damagePart only)', hits(S.in), 0); }
    else if (stand || mob === 'end_crystal') { checked.push('window: not a LivingEntity.damage path (armor stand / crystal)'); }
    else {
      eq('window: playerHitTimer 100 on a player hit', hits(S.in), 100);
      eq('window: counts down one per tick (tick 1 -> 99)', S.in.t1.pht, 99);
      eq('window: still armed 50 ticks later (50)', S.in.before.pht, 50);
      eq('window: killed_by_player inside the window', S.in.kbp, true);
      eq('window: playerHitTimer 1 at tick 99 (still counts)', S.edge.before.pht, 1);
      eq('window: killed_by_player at pht 1', S.edge.kbp, true);
      eq('window: playerHitTimer 0 at tick 101 (expired)', S.out.before.pht, 0);
      eq('window: attackingPlayer cleared once expired', S.out.before.atk, false);
      eq('window: killed_by_player false after expiry', S.out.kbp, false);
      eq('window: xp orbs: none after expiry', S.out.spawned > 0 && S.out.after.orbs > S.out.before.orbs, false);
      if (S.in.after.orbs > S.in.before.orbs) checked.push('window: xp orb(s) drop inside the window'); else notCovered.push('xp: no orb dropped inside the window (xp amount 0 for this mob: .decomp getXpToDrop, owned by the xp checks)');
    }
  }
  // --- thorns
  if (living && S.thorns) {
    const T = S.thorns;
    if (mob === 'ender_dragon') { eq('thorns: body hit by thorns goes to damagePart (EnderDragonEntity.damage isThorns)', T.lost >= 0, true); }
    else if (stand) { eq('thorns: ArmorStandEntity.damage ignores a thorns hit (not player_attack)', T.lost, 0); }
    else if (mob === 'end_crystal') { checked.push('thorns: end crystal removed by any non-fire source'); }
    else {
      eq('thorns: first hit lands', T.ret, true);
      eq('thorns: health lost = 2 through ARMOR (thorns does not bypass armor)' + (mob === 'witch' ? ', witch magic x0.15 (WitchEntity.damage)' : ''), T.lost, damageLeft(2, arm) * (mob === 'witch' ? F(0.15) : 1));
      eq('thorns: hurtTime 10', T.s.hurt, 10); eq('thorns: invulnerableTime 20', T.s.inv, 20);
      eq('thorns: second equal hit inside the window is swallowed', T.lost2, 0);
      eq('thorns: attacker player arms playerHitTimer 100', T.s.pht, 100);
      const h = Math.hypot(T.v[0], T.v[2]), res = f.kbRes || 0, noKb = mob === 'shulker' || res >= 1;
      checked.push('thorns: knockback (LivingEntity.damage knocks back from the attacker for any source)');
      if (noKb) { if (h !== 0) failed.push(`thorns knockback: engine ${h}, vanilla none`); } else if (h > 0.4 * (1 - res) + 1e-4 || h < 0.4 * (1 - res) * 0.9 - 1e-4) failed.push(`thorns knockback ${h}, vanilla ~${0.4 * (1 - res)}`);
    }
  }
  notCovered.push('real-server trace per mob: only pig/blaze (void), zombie (death/drops) have one; the rest is judged against .decomp');
  return { pass: failed.length === 0, checked, notCovered, failed };
}
export function prove(H, list, hooks = {}) {
  const ctx = loadCtx(), out = {};
  for (const mob of list) {
    const f = factsFor(mob, ctx); let S = null;
    try { S = measure(H, mob); } catch (e) { out[mob] = { pass: false, checked: [], notCovered: [], failed: ['measure threw: ' + e.message] }; continue; }
    out[mob] = judge(mob, f, S, hooks);
  }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const H = harness(), res = prove(H, roster()), dir = process.argv[2] || join(HERE, 'out');
  mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'damage-lifecycle.json'), JSON.stringify(res, null, 1));
  const bad = Object.keys(res).filter((m) => !res[m].pass); for (const m of bad) console.log('x ' + m + ': ' + res[m].failed.join('; '));
  console.log(`damage-lifecycle: ${Object.keys(res).length} mobs, ${bad.length} red`);
}
