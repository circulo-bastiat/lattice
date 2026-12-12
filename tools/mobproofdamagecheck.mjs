#!/usr/bin/env node
// #13562: breaks-check for tools/mobproofdamage.mjs (explosion damage rows): clean run has no failures, each broken engine/data input fails a row.
import { load, data, prove, roster } from './mobproofdamage.mjs';
const M = await load(), R = roster();
const fails = (res) => R.filter((m) => res[m].failed.length);
let ok = true;
const base = prove(M, R, data());
if (R.length !== 91 || fails(base).length) { ok = false; console.log('FAIL clean run', R.length, fails(base).map((m) => m + ': ' + base[m].failed[0])); }
if (R.some((m) => !base[m] || base[m].pass && base[m].notCovered.length)) { ok = false; console.log('FAIL a row is green while notCovered'); }
const breaks = [
  ['engine: explosion damage factor 6', (M) => { const o = M.Explosion.DAMAGE_FACTOR; M.Explosion.DAMAGE_FACTOR = 6; return () => { M.Explosion.DAMAGE_FACTOR = o; }; }],
  ['engine: hurt window 19', (M) => { const o = M.Combat.INVULNERABLE_TICKS; M.Combat.INVULNERABLE_TICKS = 19; return () => { M.Combat.INVULNERABLE_TICKS = o; }; }],
  ['engine: armor ignored (afterArmor identity)', (M) => { const o = M.Survival.afterArmor; M.Survival.afterArmor = (d) => d; return () => { M.Survival.afterArmor = o; }; }],
  ['engine: knockback scaled by kb resistance', (M) => { const o = M.Explosion.knockbackScale; M.Explosion.knockbackScale = (e, s) => s * 0.5; return () => { M.Explosion.knockbackScale = o; }; }],
  ['engine: explosion never damages', (M) => { const o = M.Explosion.damageEntities; M.Explosion.damageEntities = () => 0; return () => { M.Explosion.damageEntities = o; }; }],
  ['data: zombie armor 0', null, (d) => { d.zombieAttr.delete('zombie'); }],
  ['data: zombified_piglin no armor', null, (d) => { d.zombieAttr.delete('zombified_piglin'); }],
  ['data: wither armor 0', null, (d) => { d.armor.wither = 0; }],
];
let caught = 0;
for (const [label, engFn, dataFn] of breaks) {
  const d = data(); d.zombieAttr = new Set(d.zombieAttr); let undo = null;
  if (dataFn) dataFn(d); else undo = engFn(M);
  let res; try { res = prove(M, R, d); } finally { if (undo) undo(); }
  if (fails(res).length) caught++; else { ok = false; console.log('NOT CAUGHT:', label); }
}
console.log(`mobproofdamagecheck ${ok ? 'ok' : 'FAILED'}: ${caught} breaks caught (of ${breaks.length})`);
process.exit(ok ? 0 : 1);
