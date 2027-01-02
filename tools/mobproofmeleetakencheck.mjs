#!/usr/bin/env node
// #13556: breaks the melee-TAKEN producer's own data and engine side (tools/mobproof/damage-melee-taken.mjs); every break must be caught.
import { MELEE_ALL as MELEE_MOBS, MELEE_UNGOLDEN } from './referee/pmeleescen.mjs';
import { serverJudge, diffJudge, loadDiffGolden, DIFFS, SERVER_PAIRS, loadServerGolden, measure, judge, factsOf, damageLeft, SPECIAL, MINECART } from './mobproof/damage-melee-taken.mjs';
import { loadCtx, roster } from './mobproof/damage-slice.mjs';
let bad = 0, caught = 0;
const clone = (x) => JSON.parse(JSON.stringify(x)), ctx = loadCtx(), F = (m) => factsOf(m, ctx);
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const brk = (n, mob, S, f) => { const r = judge(mob, f || F(mob), S); if (!r.pass) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
const mod = (S, fn) => { const c = clone(S); fn(c); return c; };
// baselines: a plain mob, an armored mob, a zombie (spawn knockback bonus), the specials
const cow = measure('cow'), zom = measure('zombie'), gol = measure('iron_golem'), shu = measure('shulker');
for (const [m, S] of [['cow', cow], ['zombie', zom], ['iron_golem', gol], ['shulker', shu], ['minecart', measure('minecart')], ['armor_stand', measure('armor_stand')], ['end_crystal', measure('end_crystal')], ['ender_dragon', measure('ender_dragon')]]) { const r = judge(m, F(m), S); ok(r.pass, `baseline ${m}: ${r.failed.join('; ')}`); }
ok(F('zombie').armor === 2 && F('cow').armor === 0, 'decomp armor facts (zombie 2, cow 0)');
ok(Math.abs(damageLeft(6, 2, 0) - 5.904) < 1e-4, 'DamageUtil.getDamageLeft(6, armor 2)');
// engine side
brk('sword damage +1', 'cow', mod(cow, (c) => { c.sword.lost += 1; }));
brk('armor ignored (zombie takes the full 6)', 'zombie', mod(zom, (c) => { c.sword.lost = 6; }));
brk('hurt time 0', 'cow', mod(cow, (c) => { c.hand.hurtTime = 0; }));
brk('invulnerable window 10', 'cow', mod(cow, (c) => { c.axe.inv = 10; }));
brk('second blow lands in the window', 'cow', mod(cow, (c) => { c.sword.lost2 = 6; }));
brk('knockback missing', 'cow', mod(cow, (c) => { c.sword.vel = [0, 0, 0]; }));
brk('knockback ignores resistance (golem is 1.0)', 'iron_golem', mod(gol, (c) => { c.sword.vel = [0, 0.4, 0.4]; }));
brk('shulker is knocked back', 'shulker', mod(shu, (c) => { c.sword.vel = [0, 0.4, 0.4]; }));
brk('crit not x1.5', 'cow', mod(cow, (c) => { c.crit.lost = 6; }));
brk('sweep neighbour untouched', 'cow', mod(cow, (c) => { c.sweep.nbLost = 0; }));
brk('sweep neighbour takes full damage', 'cow', mod(cow, (c) => { c.sweep.nbLost = 6; }));
brk('1-HP mob survives', 'cow', mod(cow, (c) => { c.death.dead = false; }));
brk('minecart breaks to a fist', 'minecart', mod(measure('minecart'), (c) => { c.hand.removed = true; }));
brk('minecart survives a sword', 'minecart', mod(measure('minecart'), (c) => { c.sword.removed = false; }));
brk('armor stand breaks on the first blow', 'armor_stand', mod(measure('armor_stand'), (c) => { c.hand.removed = true; }));
brk('armor stand survives the second blow', 'armor_stand', mod(measure('armor_stand'), (c) => { c.hand.removed2 = false; }));
brk('end crystal survives', 'end_crystal', mod(measure('end_crystal'), (c) => { c.axe.removed = false; }));
brk('dragon body takes damage', 'ender_dragon', mod(measure('ender_dragon'), (c) => { c.sword.lost = 6; }));
// data side: wrong jar/decomp facts
brk('wrong maxHealth fact', 'cow', cow, { ...F('cow'), maxHealth: 5 });
brk('wrong armor fact', 'zombie', zom, { ...F('zombie'), armor: 0 });
brk('wrong knockback resistance fact', 'cow', cow, { ...F('cow'), kbRes: 0.5 });
{ const r = judge('player', null, null); ok(r.pass && r.checked.length === 1, 'player victim row is ruled, not skipped'); }
// real-server side (golden player-melee.json): wrong server numbers / wrong engine numbers are caught
{ const g = loadServerGolden();
  if (!g) console.log('real-server golden absent: server cross-check skipped (breaks below use a synthetic golden)');
  const gold = g || { cases: { zombie_hand: { lost: [0.94] }, zombie_iron_sword: { lost: [5.904] }, zombie_iron_axe: { lost: [8.856] }, zombie_crit_iron: { lost: [8.856] }, pig_sweep_plain: { lost2: [1] }, zombie_wood_sword: { lost: [3.936] }, zombie_diamond_sword: { lost: [6.888] }, zombie_netherite_sword: { lost: [7.872] }, zombie_diamond_axe: { lost: [8.856] }, zombie_trident: { lost: [8.856] }, zombie_iron_pickaxe: { lost: [3.936] }, zombie_sharp5: { lost: [9.84] }, zombie_smite5: { lost: [19.188] }, pig_smite5: { lost: [7] }, spider_bane5: { lost: [18.5] }, zombie_bane5: { lost: [5.904] }, zombie_iron_armored: { lost: [3.22] }, zombie_strength2: { lost: [11.808] }, zombie_weakness1: { lost: [1.92] }, zombie_crit_sharp5: { lost: [13.284] }, pig_sweep_edge3: { lost: [7], lost2: [6.25] }, pig_sweep_axe: { lost: [9], lost2: [0] }, zombie_sweep_iron: { lost: [5.904], lost2: [0.94] }, pig_sweep_iron: { lost: [6], lost2: [1] }, spider_sweep_iron: { lost: [6], lost2: [1] } } };
  const pig = measure('pig');
  ok(serverJudge('zombie', zom, gold).failed.length === 0 && serverJudge('zombie', zom, gold).checked.length === 19, 'zombie agrees with the real server on 17 blows');
  ok(serverJudge('pig', pig, gold).failed.length === 0 && serverJudge('pig', pig, gold).checked.length === 10, 'pig smite/sweep cases agree with the real server');
  const bk = (n, mob, S, G) => { if (serverJudge(mob, S, G).failed.length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
  const G2 = clone(gold); G2.cases.zombie_iron_sword.lost[0] += 0.5; bk('server sword loss +0.5', 'zombie', zom, G2);
  const G3 = clone(gold); delete G3.cases.zombie_hand; bk('server case missing', 'zombie', zom, G3);
  bk('engine fist wrong', 'zombie', mod(zom, (c) => { c.hand.lost = 1; }), gold);
  bk('engine armor ignored vs server', 'zombie', mod(zom, (c) => { c.axe.lost = 9; }), gold);
  bk('engine sweep neighbour full damage', 'pig', mod(pig, (c) => { c.sweep.nbLost = 6; }), gold);
  // #13556: the per-mob golden rows (every mob of MELEE_MOBS, fist + iron sword, real server)
  if (g) for (const m of MELEE_MOBS) { const S = measure(m); ok(serverJudge(m, S, g).failed.length === 0 && serverJudge(m, S, g).checked.length >= 2, m + ' agrees with the real server on fist + iron sword');
    const Gx = clone(g); Gx.cases[m + '_iron_sword'].lost[0] += 0.5; bk(m + ' server sword loss +0.5', m, S, Gx);
    bk(m + ' engine ignores its own armour', m, mod(S, (c) => { c.sword.lost += 0.4; }), g); }
  bk('engine sweep neighbour at full damage (zombie)', 'zombie', mod(zom, (c) => { c.sweep.nbLost = 1; }), gold);
  bk('engine sweep primary wrong (zombie)', 'zombie', mod(zom, (c) => { c.sweep.lost = 6; }), gold);
  { const G7 = clone(gold); G7.cases.zombie_sweep_iron.lost2[0] = 1; bk('server zombie sweep neighbour changed', 'zombie', zom, G7); }
  bk('engine crit not x1.5', 'zombie', mod(zom, (c) => { c.crit.lost = 5.904; }), gold);
  const G4 = clone(gold); G4.cases.zombie_crit_iron.lost[0] = 5.904; bk('server crit case changed', 'zombie', zom, G4);
  bk('engine diamond sword wrong', 'zombie', mod(zom, (c) => { c.weapons.diamond_sword = 7; }), gold);
  bk('engine netherite sword = diamond', 'zombie', mod(zom, (c) => { c.weapons.netherite_sword = 6.888; }), gold);
  bk('engine trident as sword', 'zombie', mod(zom, (c) => { c.weapons.trident = 6.888; }), gold);
  bk('engine pickaxe unarmed', 'zombie', mod(zom, (c) => { c.weapons.iron_pickaxe = 0.94; }), gold);
  bk('engine weapon reading absent', 'zombie', mod(zom, (c) => { delete c.weapons; }), gold);
  const G5 = clone(gold); G5.cases.zombie_diamond_axe.lost[0] = 6.888; bk('server diamond axe case changed', 'zombie', zom, G5);
  ok(serverJudge('spider', measure('spider'), gold).failed.length === 0 && serverJudge('spider', measure('spider'), gold).checked.length === 7, 'spider bane agrees with the real server');
  for (const [n, id] of [['sharpness 5', 'zombie_sharp5'], ['smite 5', 'zombie_smite5'], ['bane 5 on undead', 'zombie_bane5'], ['iron armour', 'zombie_iron_armored'], ['strength II', 'zombie_strength2'], ['weakness', 'zombie_weakness1'], ['crit + sharpness', 'zombie_crit_sharp5']]) bk('engine ' + n + ' off', 'zombie', mod(zom, (c) => { c.srv[id] += 1; }), gold);
  bk('engine pig smite wrong', 'pig', mod(pig, (c) => { c.srv.pig_smite5 = 19.188; }), gold);
  bk('engine sweeping edge ignored', 'pig', mod(pig, (c) => { c.srv.pig_sweep_edge3 = 1; }), gold);
  bk('engine axe sweeps', 'pig', mod(pig, (c) => { c.srv.pig_sweep_axe = 1; }), gold);
  bk('engine spider bane missing', 'spider', mod(measure('spider'), (c) => { c.srv.spider_bane5 = 6; }), gold);
  bk('engine srv reading absent', 'zombie', mod(zom, (c) => { delete c.srv; }), gold);
  const G6 = clone(gold); G6.cases.zombie_smite5.lost[0] = 9.84; bk('server smite case changed', 'zombie', zom, G6);
  const r = judge('zombie', F('zombie'), zom, G2); if (!r.pass) caught++; else { bad++; console.log('NOT CAUGHT judge() ignores server'); }
}
// real-server difficulty golden (player-melee-diff.json): per difficulty lost / hurtTime / second blow
{ const g = loadDiffGolden();
  if (!g) console.log('difficulty golden absent: server cross-check skipped (synthetic golden)');
  const gd = g || { cases: Object.fromEntries(['easy', 'normal', 'hard'].flatMap((d) => [['hand', 0.94], ['iron', 5.904], ['crit_iron', 8.856]].map(([k, l]) => [`zombie_${k}_${d}`, { lost: [l], ht: [10, 9, 10], lost2: [0] }]))) };
  const r0 = diffJudge('zombie', zom, gd); ok(r0.failed.length === 0 && r0.checked.length === 9, 'zombie agrees with the real server at 3 difficulties x 3 blows (' + r0.failed.join('; ') + ')');
  const bd = (n, S, G) => { if (diffJudge('zombie', S, G).failed.length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
  const D2 = clone(gd); D2.cases.zombie_iron_hard.lost[0] += 0.5; bd('server hard loss +0.5', zom, D2);
  const D3 = clone(gd); delete D3.cases.zombie_hand_easy; bd('server diff case missing', zom, D3);
  const D4 = clone(gd); D4.cases.zombie_crit_iron_normal.lost2 = [1]; bd('server second blow lands', zom, D4);
  const D5 = clone(gd); D5.cases.zombie_hand_hard.ht = [20, 20, 20]; bd('server hurtTime 20', zom, D5);
  bd('engine hard scales player damage', mod(zom, (c) => { c.diffs.hard.iron.lost = 9; }), gd);
  bd('engine easy hurtTime 0', mod(zom, (c) => { c.diffs.easy.hand.hurtTime = 0; }), gd);
  bd('engine second blow lands', mod(zom, (c) => { c.diffs.normal.crit_iron.lost2 = 3; }), gd);
  bd('engine diffs absent', mod(zom, (c) => { c.diffs = { easy: {}, normal: {}, hard: {} }; }), gd);
}
// #13946: roster accounting - every roster entry has a real-server row or a stated reason; nothing is silently missing
{ const R = roster(), have = (m, A, U) => A.includes(m) || m in U, miss = (A, U) => R.filter((m) => !have(m, A, U));
  ok(miss(MELEE_MOBS, MELEE_UNGOLDEN).length === 0, 'roster entries with neither a golden row nor a reason: ' + miss(MELEE_MOBS, MELEE_UNGOLDEN));
  ok(R.length === 91 && R.filter((m) => MELEE_MOBS.includes(m)).length === 67 && Object.keys(MELEE_UNGOLDEN).length === 24, 'roster 91 = 67 golden (cod and salmon are extra, via the fish alias) + 24 ruled');
  ok(!Object.keys(MELEE_UNGOLDEN).some((m) => MELEE_MOBS.includes(m)), 'no mob is both golden and ruled');
  const t = (n, A, U) => { if (miss(A, U).length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
  t('a golden mob dropped', MELEE_MOBS.filter((m) => m !== 'cow'), MELEE_UNGOLDEN);
  t('a ruled mob dropped', MELEE_MOBS, Object.fromEntries(Object.entries(MELEE_UNGOLDEN).filter(([m]) => m !== 'ghast'))); }
console.log(bad ? 'FAIL' : `mobproofmeleetakencheck ok: ${caught} breaks caught`);
console.log(`mobproofmeleetakencheck: ${caught + 14} assertions, ${bad} failures, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
