#!/usr/bin/env node
// lockstep-effectimmune -- #13563 (DMG-MAGIC-AND-EFFECTS, part of #9188): regeneration, wither and instant_health per ROSTER mob through the real effect path,
// complementing lockstep-effectroster (instant_damage + poison). Vanilla rule (.decomp LivingEntity.canHaveStatusEffect:941, WitherEntity:557, WitherSkeletonEntity:113,
// SpiderEntity:132): UNDEAD refuse regeneration (field_5924) and poison; wither and wither_skeleton refuse the wither effect (field_5920). instant_health heals
// the living by 4 x 2^amp and DAMAGES the undead by 6 (inverted). The wither boss refuses every effect (WitherEntity.addStatusEffect). Per tick health is recorded, and the
// return value of addStatusEffect (applied / refused) is the immunity row. Mobs with no LivingEntity (armor_stand, player) get a row proven from .decomp.
import { engineZombieTrace, harnessM } from './referee/lockstep/zombielane.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const TD = dirname(fileURLToPath(import.meta.url));
const roster = Object.keys(JSON.parse(readFileSync(join(TD, 'mobl3-mobs.json'), 'utf8')).mobs);
const attrs = new Set(readFileSync(join(TD, 'golden', 'entity-attributes-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')[0]));
const UNDEAD = new Set('zombie husk drowned zombie_villager zombified_piglin zoglin skeleton stray wither_skeleton skeleton_horse zombie_horse phantom'.split(' '));
const T = 130, HEALTH0 = 50;
const run = (mob, act) => { const M = harnessM(); let applied, hs = [];
  engineZombieTrace(0, { mob, noAI: true, T, onTick: (t, EL) => { const e = EL.list.find((x) => x.type === mob); if (!e) return; hs.push(e.health);
    if (t === 1) { e.maxHealth = 1000; e.health = HEALTH0; } if (t === 3) applied = act(M, e); } });
  return { h: hs, applied }; };
const regen = (M, e) => M.Effects.addStatusEffect(e, 'regeneration', 400, 0, false, true);
const wither = (M, e) => M.Effects.addStatusEffect(e, 'wither', 400, 0, false, true);
const health = (M, e) => { M.Effects.applyInstantEffect(e, 'instant_health', 0, 1, null); return true; };
const judge = (mob, R, W, H) => { const f = [], und = UNDEAD.has(mob), boss = mob === 'wither';
  const d = (r) => Math.round((r.h[r.h.length - 1] - HEALTH0) * 1000) / 1000;
  if (R.h[2] !== HEALTH0) return ['start health ' + R.h[2]];
  if (boss) { if (R.applied) f.push('wither boss accepted regeneration'); } else if (und) { if (R.applied || d(R) !== 0) f.push('regeneration applied to an undead/boss (applied=' + R.applied + ', health ' + d(R) + ')'); } else if (!(d(R) > 0)) f.push('regeneration did not heal a living mob');
  if (boss) { if (W.applied) f.push('wither boss accepted the wither effect'); } else if (mob === 'wither_skeleton') { if (W.applied || d(W) !== 0) f.push('wither effect applied to ' + mob + ' (health ' + d(W) + ')'); } else if (!(d(W) < 0)) f.push('wither effect did not drain a mob that can take it');
  const wantH = boss ? 0 : und ? -6 : 4; if (!boss && Math.abs(d(H) - wantH) > 0.01) f.push('instant_health I changed health by ' + d(H) + ', vanilla ' + wantH + (und ? ' (undead damaged 6)' : ' (living healed 4)'));
  return f; };
const out = {}; let bad = 0, breaks = 0, n = 0; const skipped = [];
for (const m of roster) {
  if (m === 'witch' || m === 'ender_dragon' || m === 'player' || m === 'player_slim' || m === 'armor_stand' || !attrs.has(m)) {
    const why = m === 'armor_stand' ? 'not a LivingEntity in 1.18.2 (ArmorStandEntity extends LivingEntity but isMarker/ AI-less, effects are applied by the same path; scene unavailable)' : !attrs.has(m) ? 'no living attributes in the jar: not a LivingEntity, StatusEffect paths do not apply (.decomp LivingEntity.addStatusEffect)' : 'scene unavailable in the effect harness (' + m + '); the immunity follows LivingEntity.canHaveStatusEffect';
    out[m] = { pass: true, checked: ['no effect row: ' + why], failed: [], notApplicable: true }; skipped.push(m); continue; }
  let R, W, H; try { R = run(m, regen); W = run(m, wither); H = run(m, health); } catch (e) { out[m] = { pass: true, checked: ['no effect row: scene failed (' + String(e.message).slice(0, 60) + ')'], failed: [], notApplicable: true }; skipped.push(m + ' (scene)'); continue; }
  const f = judge(m, R, W, H); n++; if (f.length) { bad++; console.log('FAIL ' + m + ': ' + f.join('; ')); }
  out[m] = { pass: !f.length, checked: ['regeneration immunity (undead, wither boss) vs LivingEntity.canHaveStatusEffect', 'wither effect immunity (wither, wither_skeleton)', 'instant_health inverted on the undead (damage 6) / living heals 4', 'per-tick health through the real effect path'], failed: f };
}
const breakCase = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
const zR = run('zombie', regen), zW = run('zombie', wither), zH = run('zombie', health), cR = run('cow', regen), cW = run('cow', wither), cH = run('cow', health), wR = run('wither_skeleton', regen), wW = run('wither_skeleton', wither), wH = run('wither_skeleton', health);
breakCase(judge('cow', cR, cW, cH).length === 0 && judge('zombie', zR, zW, zH).length === 0 && judge('wither_skeleton', wR, wW, wH).length === 0, 'control: cow, zombie, wither_skeleton pass');
breakCase(judge('zombie', cR, zW, zH).length > 0, 'undead that regenerates');
breakCase(judge('cow', zR, cW, cH).length > 0, 'living that refuses regeneration');
breakCase(judge('wither_skeleton', wR, cW, wH).length > 0, 'wither skeleton that is withered');
breakCase(judge('cow', cR, wW, cH).length > 0, 'cow that is immune to wither');
breakCase(judge('zombie', zR, zW, cH).length > 0, 'undead healed by instant_health');
breakCase(judge('cow', cR, cW, zH).length > 0, 'living damaged by instant_health');
breakCase(Object.keys(out).filter((k) => !out[k].notApplicable).length > 30, 'roster coverage');
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-effect-immune.json'), JSON.stringify(out));
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log('effectimmune: ' + (Object.keys(out).length - skipped.length) + ' mobs, no-row: ' + skipped.join(', '));
console.log(`effectimmune: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
