#!/usr/bin/env node
// #13407: breaks-check for tools/mobproof/damage-slice-70-91.mjs: the clean run has no failures, and each broken engine/data input is caught.
import { load, loadData, prove, sliceRoster } from './mobproof/damage-slice-70-91.mjs';
const M = await load(), roster = sliceRoster(), clone = (d) => ({ ...d, sources: { ...d.sources }, fireImmune: { ...d.fireImmune }, kbRes: { ...d.kbRes }, fall: { ...d.fall }, armor: { ...d.armor }, immune: { ...d.immune }, noVelocity: new Set(d.noVelocity) });
const fails = (res) => roster.filter((m) => res[m].failed.length);
let ok = true;
const base = prove(M, roster, loadData());
if (roster.length !== 22 || fails(base).length) { ok = false; console.log('FAIL clean run', roster.length, fails(base).map((m) => m + ': ' + base[m].failed[0])); }
const breaks = [
  ['lava bypasses armor in the engine table', (M) => { const o = M.Survival.DAMAGE.lava.bypassArmor; M.Survival.DAMAGE.lava.bypassArmor = true; return () => { M.Survival.DAMAGE.lava.bypassArmor = o; }; }],
  ['hurt window 19 ticks', (M) => { const o = M.Combat.INVULNERABLE_TICKS; M.Combat.INVULNERABLE_TICKS = 19; return () => { M.Combat.INVULNERABLE_TICKS = o; }; }],
  ['wither armor 0 in engine', (M) => { const a = M.Entities.attrs.wither, o = a.armor; a.armor = 0; return () => { a.armor = o; }; }],
  ['engine: ravager kbRes 0', (M) => { const a = M.Entities.attrs.ravager, o = a.kbRes; a.kbRes = 0; return () => { a.kbRes = o; }; }],
  ['engine: wither not fire immune', (M) => { const r = M.Entities.types.wither, o = r[2]; r[2] = 0; return () => { r[2] = o; }; }],
  ['data: wither armor 0', null, (d) => { d.armor.wither = 0; }],
  ['data: wither no longer drown-immune', null, (d) => { d.immune.wither = []; }],
  ['data: vex not fire immune', null, (d) => { d.fireImmune.vex = 0; }],
  ['data: shulker takes knockback', null, (d) => { d.noVelocity.delete('shulker'); }],
  ['data: iron_golem kb resistance 0', null, (d) => { d.kbRes.iron_golem = 0; }],
  ['data: witch fall = no fall damage', null, (d) => { d.fall.witch = { handle: 'false', compute: 'living', computeOwner: 'LivingEntity' }; }],
  ['data: arrow flagged bypass', null, (d) => { d.sources.arrow = { bypassArmor: true, fire: false }; }],
];
let caught = 0;
for (const [label, engFn, dataFn] of breaks) {
  const d = clone(loadData()); let undo = null;
  if (dataFn) dataFn(d); else undo = engFn(M);
  let res; try { res = prove(M, roster, d); } finally { if (undo) undo(); }
  if (fails(res).length) caught++; else { ok = false; console.log('NOT CAUGHT:', label); }
}
console.log(`mobproofdamage4check ok: ${caught} breaks caught (of ${breaks.length})`);
process.exit(ok && caught === breaks.length ? 0 : 1);
