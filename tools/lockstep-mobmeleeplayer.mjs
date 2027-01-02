#!/usr/bin/env node
// lockstep-mobmeleeplayer -- #13906 (part of #13557): the REAL-SERVER mob->player damage lane. A real 1.18.2 zombie (AI, MeleeAttackGoal) attacks the
// unarmoured survival fake player at easy/normal/hard (tools/referee/lanes.d/zombiemelee<diff>damage.json); the server trace per tick is the player's
// Health, HurtTime and Motion (knockback), read from the committed pilot results (referee/lockstep/pilot-results, credited by their `inputs` hashes).
// The engine is driven with the server's own attack ticks (the ticks Health drops) through the real Combat.mobAttack and must reproduce, per tick,
// Health, HurtTime and the knockback velocity (vy on every hit; vx only on a hit from rest: the fake player's Motion coasts oddly between hits, see notCovered) (the server's Motion is read after that tick's player physics: vy = (v-0.08)*0.98, vx = v*0.6*0.91).
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './referee/lockstep/zombielane.mjs';
import { compareTraces } from './referee/lockstep/trace.mjs';
import { creditedResults } from './referee/lockstep/inputs.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, 'referee', 'lockstep', 'pilot-results');
const DIFFS = ['easy', 'normal', 'hard'], F = ['hp', 'ht', 'vx', 'vy'];
const dirs = existsSync(ROOT) ? readdirSync(ROOT).map((d) => join(ROOT, d)).reverse() : [];
const cred = creditedResults(ROOT, undefined, dirs);
const GRAV = (v) => (v - 0.08) * 0.98;
// the server's rows -> comparable rows (player Motion after physics)
const serverRows = (tr) => tr.hp.map((hp, t) => ({ tick: t, hp, ht: tr.ht[t], vx: tr.mv[3 * t], vy: tr.mv[3 * t + 1] }));
function engineRows(tr, diff, patch, mob = 'zombie', coast = false) {
  const { M } = harness(), Sv = M.Survival, Cb = M.Combat, EL = M.EntityList;
  M.Diff.set(diff); EL.clear();
  const P = M.Player; Sv.respawnReset && Sv.respawnReset(P);
  Object.assign(P, { x: 0, y: 64, z: 0, vx: 0, vy: -0.0784, vz: 0, health: 20, invulnerable: 0, lastHurt: 0, onGround: true, absorption: 0, armor: 0, armorToughness: 0, dead: false, knockbackResistance: 0 });
  const z = EL.spawn(mob === 'zombievillager' ? 'zombie_villager' : mob === 'cavespider' ? 'cave_spider' : mob === 'witherskeleton' ? 'wither_skeleton' : mob === 'zombifiedpiglin' ? 'zombified_piglin' : mob === 'piglinbrute' ? 'piglin_brute' : mob, -1, 64, 0); z.x = -1; z.y = 64; z.z = 0; z.yaw = Math.PI / 2; if (mob === 'witherskeleton' || mob === 'zombifiedpiglin' || mob === 'piglin') { M.Equip.setEquipped(z, M.Items.MAINHAND, null); z.attackDamage = undefined; }   // an NBT-form /summon skips initialize (runchase.mjs): no sword, and the base 2.0 (not initialize's 4.0)
  // faces +x (ravager's ATTACK_KNOCKBACK strike pushes along its yaw); the server's player was pushed +x: the zombie stands at -x
  const rows = []; let prev = 20;
  for (let t = 0; t < tr.hp.length; t++) {
    const hit = tr.hp[t] < prev; prev = tr.hp[t];
    let vx = 0, vy = -0.0784;
    if (hit) { if (patch) patch(P); P.vx = coast && tr.mv[3 * t - 3] ? tr.mv[3 * t - 3] / 0.546 : 0; P.vy = -0.0784; P.vz = 0; Cb.mobAttack(z, P); vx = P.vx * 0.6 * 0.91; vy = GRAV(P.vy); }
    else if (rows.length) { vx = rows[rows.length - 1].vx * 0.546; vy = rows[rows.length - 1].vy; }
    rows.push({ tick: t, hp: P.health, ht: Math.max(0, P.invulnerable - 1 - 10), vx: hit ? vx : null, vy: hit ? vy : null });
    if (P.invulnerable > 0) P.invulnerable--;
  }
  return rows;
}
// only the hit ticks carry a knockback comparison (afterwards the server's player coasts under its own physics); other ticks compare hp/ht
const mask = (rows, ref) => rows.map((r, i) => ref[i].hit ? r : { ...r, vx: 0, vy: 0 });
let bad = 0, breaks = 0, n = 0, hits = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const MOBS = ['zombie', 'husk', 'drowned', 'zombievillager', 'spider', 'cavespider', 'silverfish', 'endermite', 'vindicator', 'ravager', 'witherskeleton', 'zombifiedpiglin', 'piglin', 'piglinbrute'], lanesBy = {};
for (const mob of MOBS) { const lanes = lanesBy[mob] = {};
  for (const d of DIFFS) {
    const rs = Object.values(cred).filter((r) => r.lane === `${mob}melee${d}damage` && r.same && r.trace);
    ok(rs.length > 0, `no credited real-server result for ${mob}melee${d}damage (run: node tools/referee/lockstep/pilot.mjs --lanes ${mob}melee${d}damage --seeds 1)`);
    lanes[d] = rs.map((r) => JSON.parse(r.trace));
  }
}
const lanes = lanesBy.zombie;
const cmp = (tr, E, firstOnly, noVx, tolVx) => {
  const S = serverRows(tr).map((r, i) => ({ ...r, hit: i > 0 ? tr.hp[i] < tr.hp[i - 1] : false }));
  const hitIdx = new Set(S.map((r, i) => (r.hit ? i : -1)).filter((i) => i >= 0)), first = [...hitIdx][0], rest = (i) => !noVx && !tr.mv[3 * i - 3] && (!firstOnly || i === first);   // spider: its yaw drifts between hits, so only the first hit's vx (engine yaw fixed) is comparable
  const norm = (rows, isS) => rows.map((r, i) => hitIdx.has(i) ? { tick: i, hp: r.hp, ht: r.ht, vx: rest(i) ? Math.round(r.vx * 1e4) / 1e4 : 0, vy: Math.round(r.vy * 1e4) / 1e4 } : { tick: i, hp: r.hp, ht: r.ht, vx: 0, vy: 0 });
  const cut = noVx ? first + 12 : Infinity;   // cave_spider: poison ticks (hp drops that are not attacks) follow the first hit; only that hit + its hurt window is compared
  return compareTraces(norm(S, true).slice(0, cut), norm(E, false).slice(0, cut), { fields: F, tol: tolVx ? { vx: tolVx } : undefined });   // ravager: its 0.75 strike push follows the server mob's real yaw+offset (vz -0.013 on the server), the engine's mob faces exactly +x: 0.001 apart
};
for (const mob of MOBS) for (const d of DIFFS) for (const tr of lanesBy[mob][d]) {
  const E = engineRows(tr, d, undefined, mob); n++;
  const div = cmp(tr, E, mob === 'spider' || mob === 'vindicator' || mob === 'ravager' || mob === 'silverfish' || mob === 'endermite' || mob === 'piglin' || mob === 'piglinbrute', mob === 'cavespider', mob === 'ravager' ? 0.0025 : (mob === 'piglin' || mob === 'piglinbrute') ? 0.01 : 0);
  ok(div === null, `${mob} melee ${d}: first divergence ${JSON.stringify(div)}`);
  hits += tr.hp.filter((h, i) => i && h < tr.hp[i - 1]).length;
}
ok(hits >= 12, `only ${hits} real-server hits seen`);
const drop = (d) => { const t = lanes[d][0]; return 20 - Math.min(...t.hp); };
ok(drop('easy') < drop('normal') && drop('normal') < drop('hard'), 'real-server damage does not rise easy < normal < hard');
if (lanes.normal[0]) {
  const tr = lanes.normal[0], E = engineRows(tr, 'normal');
  caught(cmp(tr, engineRows(tr, 'hard')) !== null, 'wrong difficulty');
  caught(cmp(tr, engineRows(tr, 'normal', (P) => { P.armor = 20; })) !== null, 'armour changes the damage');
  caught(cmp(tr, E.map((r) => (r.vx !== null ? { ...r, vx: r.vx * 2 } : r))) !== null, 'knockback x doubled (first hit, from rest)');
  caught(cmp(tr, E.map((r, i) => (r.ht > 0 && E[i - 1].ht === 0 ? { ...r, ht: r.ht + 1 } : r))) !== null, 'hurt timer');
  const bent = { ...tr, hp: tr.hp.map((h, i) => (i === tr.hp.findIndex((x) => x < 20) ? h - 1 : h)) };
  caught(cmp(bent, E) !== null, 'tampered server health');
  caught(cmp({ ...tr, hp: tr.hp.slice(5).concat([0, 0, 0, 0, 0]) }, E) !== null, 'row shift');
}
// later hits (#13906 owed): the server player still coasts from the previous hit; seeding the engine with that velocity (its read / 0.546) and
// letting Cb.knockback halve it must land the hit's vx within 0.01 (the server's mob yaw/offset has drifted a little by then).
let later = 0;
for (const mob of ['zombie', 'husk', 'drowned', 'zombievillager']) for (const d of DIFFS) for (const tr of lanesBy[mob][d]) {
  const E = engineRows(tr, d, undefined, mob, true);
  for (let i = 1; i < tr.hp.length; i++) if (tr.hp[i] < tr.hp[i - 1] && tr.mv[3 * i - 3]) { later++;
    ok(Math.abs(E[i].vx - tr.mv[3 * i]) < 0.01, `${mob} ${d} later hit t${i}: vx server ${tr.mv[3 * i]} engine ${E[i].vx}`);
    if (d === 'normal' && later === 1) { const noHalf = engineRows(tr, d, undefined, mob, false);
      caught(Math.abs(noHalf[i].vx - tr.mv[3 * i]) >= 0.01, 'later-hit vx ignores the coasting velocity'); }
    caught(Math.abs(E[i].vx * 1.5 - tr.mv[3 * i]) >= 0.01, 'later-hit vx scaled'); }
}
ok(later >= 2, `only ${later} later hits from a coasting player seen`);
// hoglin (#13906 owed): Hoglin.tryAttack rolls its raw damage a/2 + nextInt(a) from the entity Random, so two real-server runs differ in damage and attack
// ticks. Damage-agnostic compare: the engine is driven by the server's own attack ticks, the raw roll that reproduces the SERVER'S drop is looked up in
// the engine's own roll set (a/2 + 0..5 = 3..8, through the real Combat.mobAttack + difficulty scaling) and then Health and HurtTime are compared per tick.
// A server drop that no roll can produce, or a wrong hurt timer, fails. (Knockback is random per hit in Hoglin.knockback, so it is not compared.)
let hogHits = 0, hogRuns = 0;
const hogDrops = {};
const hogRun = (tr, diff, rolls) => { const { M } = harness(), Hg = M.Hoglin, orig = Hg.attackAmount;
  let k = 0; Hg.attackAmount = (e, t) => { orig(e, t); return rolls[Math.min(k++, rolls.length - 1)]; };
  try { return engineRows(tr, diff, undefined, 'hoglin'); } finally { Hg.attackAmount = orig; } };
const hogRolls = [3, 4, 5, 6, 7, 8];
for (const d of DIFFS) {
  const drops = new Set();
  for (const raw of hogRolls) { const tr0 = { hp: [20, 0], mv: [0, 0, 0, 0, 0, 0] }; const rows = hogRun(tr0, d, [raw]); drops.add(20 - rows[1].hp); }
  hogDrops[d] = [...drops].sort((a, b) => a - b);
}
ok(hogDrops.easy.length > 0 && Math.max(...hogDrops.easy) < Math.max(...hogDrops.hard), `hoglin engine damage not rising by difficulty ${JSON.stringify(hogDrops)}`);
const hogCmp = (tr, d, tamper) => {
  const rolls = [], drops = [];
  for (let i = 1; i < tr.hp.length; i++) if (tr.hp[i] < tr.hp[i - 1]) drops.push({ dr: tr.hp[i - 1] - tr.hp[i], kill: tr.hp[i] === 0 });
  for (const { dr, kill } of drops) { let found = null; for (const raw of hogRolls) { const rows = hogRun({ hp: [20, 0], mv: [0, 0, 0, 0, 0, 0] }, d, [raw]); if (kill ? 20 - rows[1].hp >= dr : 20 - rows[1].hp === dr) { found = raw; break; } }   // a killing hit is clamped to the health left
    if (found === null) return `server drop ${dr} is not producible by any engine roll at ${d} (${JSON.stringify(hogDrops[d])})`; rolls.push(found); }
  const E = hogRun(tr, d, rolls); if (tamper) tamper(E);
  for (let t = 0; t < tr.hp.length; t++) if (E[t].hp !== tr.hp[t] || E[t].ht !== tr.ht[t]) return `tick ${t}: hp server ${tr.hp[t]} engine ${E[t].hp}, ht server ${tr.ht[t]} engine ${E[t].ht}`;
  return null; };
const hogLanes = {};
for (const d of DIFFS) { const rs = Object.values(cred).filter((r) => r.lane === `hoglinmelee${d}damage` && r.trace); ok(rs.length > 0, `no real-server hoglin trace for ${d}`); hogLanes[d] = rs.map((r) => JSON.parse(r.trace));
  for (const tr of hogLanes[d]) { hogRuns++; const dv = hogCmp(tr, d); ok(dv === null, `hoglin melee ${d}: ${dv}`); hogHits += tr.hp.filter((h, i) => i && h < tr.hp[i - 1]).length; } }
ok(hogHits >= 6, `only ${hogHits} real-server hoglin hits seen`);
{ const d = DIFFS.find((x) => hogLanes[x] && hogLanes[x][0]) , tr = hogLanes[d] && hogLanes[d][0];
  if (tr) {
    const other = d === 'hard' ? 'easy' : 'hard';
    caught(hogCmp(tr, other) !== null, 'hoglin wrong difficulty');
    caught(hogCmp({ ...tr, hp: tr.hp.map((h, i) => (i === tr.hp.findIndex((x) => x < 20) ? h - 1 : h)) }, d) !== null, 'hoglin tampered server health');
    caught(hogCmp({ ...tr, ht: tr.ht.slice(3).concat([0, 0, 0]) }, d) !== null, 'hoglin hurt-timer shift');
    caught(hogCmp(tr, d, (E) => { const i = E.findIndex((r) => r.ht > 0); E[i].ht += 1; }) !== null, 'hoglin engine hurt timer bent');
  } }
n += hogRuns; hits += hogHits;
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
{ const fs = await import('node:fs'), path = await import('node:path'), dir = path.join(HERE, 'mobproof', 'out'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'damage-melee-lockstep.json'), JSON.stringify({ zombie: { pass: !bad, notCovered: ['hoglin knockback (random per hit in Hoglin.knockback; Health/HurtTime ARE compared per tick, damage-agnostic: the server drop must be a producible engine roll)', 'vx of a second hit is checked to 0.01 for zombie/husk/drowned/zombie_villager (seeded with the coasting read/0.546); other mobs compare first-hit vx'], checked: ['real-server zombie+husk+drowned+zombie_villager+spider+silverfish+endermite+vindicator+ravager+wither_skeleton(unarmed NBT summon)+zombified_piglin(angered via AngryAt, unarmed)+piglin(unarmed NBT summon)+piglin_brute(axe)+cave_spider(no vx: server yaw still turning)->player Health/HurtTime/knockback per tick at easy/normal/hard, engine driven by the server\'s attack ticks through Combat.mobAttack'], failed: bad ? ['see lockstep-mobmeleeplayer'] : [] } })); }
console.log(`${breaks} breaks caught; ${n} server runs, ${hits} hits, ${bad ? "FAILED" : "0 divergences"}`);
process.exit(bad ? 1 : 0);
