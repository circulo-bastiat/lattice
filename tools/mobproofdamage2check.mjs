#!/usr/bin/env node
// #13405: breaks-check for tools/mobproof/damage-slice-24-46.mjs: the clean run has no failures, and each broken engine/data input is caught.
import { load, loadData, prove, sliceRoster } from './mobproof/damage-slice-24-46.mjs';
const M = await load(), roster = sliceRoster(), clone = (d) => ({ ...d, sources: { ...d.sources }, fireImmune: { ...d.fireImmune }, kbRes: { ...d.kbRes }, fall: { ...d.fall }, zombieAttr: new Set(d.zombieAttr) });
const fails = (res) => roster.filter((m) => res[m].failed.length);
let ok = true;
const base = prove(M, roster, loadData());
if (roster.length !== 23 || fails(base).length) { ok = false; console.log('FAIL clean run', roster.length, fails(base).map((m) => m + ': ' + base[m].failed[0])); }
const eng = (fn) => (d) => { const undo = fn(M); return { d, undo }; };
const breaks = [
  ['lava bypasses armor in the engine table', (M) => { const o = M.Survival.DAMAGE.lava.bypassArmor; M.Survival.DAMAGE.lava.bypassArmor = true; return () => { M.Survival.DAMAGE.lava.bypassArmor = o; }; }],
  ['hurt window 19 ticks', (M) => { const o = M.Combat.INVULNERABLE_TICKS; M.Combat.INVULNERABLE_TICKS = 19; return () => { M.Combat.INVULNERABLE_TICKS = o; }; }],
  ['magic no longer bypasses armor', (M) => { const o = M.Survival.DAMAGE.magic.bypassArmor; M.Survival.DAMAGE.magic.bypassArmor = false; return () => { M.Survival.DAMAGE.magic.bypassArmor = o; }; }],
  ['fall damage table emptied', (M) => { const o = M.DATA.entities.fallNone; M.DATA.entities.fallNone = {}; return () => { M.DATA.entities.fallNone = o; }; }],
  ['engine attrs: turtle kbRes 0.5', (M) => { const a = M.Entities.attrs.turtle, o = a.kbRes; a.kbRes = 0.5; return () => { a.kbRes = o; }; }],
  ['data: zombie loses base armor 2', null, (d) => d.zombieAttr.delete('zombie')],
  ['data: horse fall = living formula', null, (d) => { d.fall.horse = { handle: 'living', compute: 'living', computeOwner: 'LivingEntity' }; }],
  ['data: creeper fire immune', null, (d) => { d.fireImmune.creeper = 1; }],
  ['data: arrow flagged bypass', null, (d) => { d.sources.arrow = { bypassArmor: true, fire: false }; }],
  ['data: polar_bear kb resistance 0.5', null, (d) => { d.kbRes.polar_bear = 0.5; }],
];
let caught = 0;
for (const [label, engFn, dataFn] of breaks) {
  const d = clone(loadData()); let undo = null;
  if (dataFn) dataFn(d); else undo = engFn(M);
  let res; try { res = prove(M, roster, d); } finally { if (undo) undo(); }
  if (fails(res).length) caught++; else { ok = false; console.log('NOT CAUGHT:', label); }
}
console.log(`mobproofdamage2check ok: ${caught} breaks caught (of ${breaks.length})`);
process.exit(ok && caught === breaks.length ? 0 : 1);
