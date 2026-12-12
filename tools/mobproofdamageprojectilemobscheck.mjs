#!/usr/bin/env node
// #13558: breaks-check for tools/mobproof/damage-projectile-mobs.mjs (per-mob projectile damage rows, all 91 roster mobs).
// The clean run is green with no silent skips; each broken engine rule / vanilla expectation is caught; the regressions found by the producer
// (trident ignored the enderman dodge, the wither arrow-immunity, the armor-stand break and the closed-shulker gate) are pinned.
import { harness } from './referee/lockstep/zombielane.mjs';
import { prove, roster, expected } from './mobproof/damage-projectile-mobs.mjs';
const H = harness(), { M } = H, list = roster();
const red = (res) => Object.keys(res).filter((m) => !res[m].pass);
let ok = true, caught = 0;
const base = prove(H, list);
if (list.length !== 91 || Object.keys(base).length !== 91 || red(base).length) { ok = false; console.log('FAIL clean run', list.length, red(base).map((m) => m + ': ' + base[m].failed[0])); }
for (const m of list) if (!base[m].checked.length && !base[m].notCovered.length) { ok = false; console.log('FAIL silent skip: ' + m); }
const n = (m, k) => base[m].checked.filter((c) => c.startsWith(k + ':') || c.startsWith(k + ' ') || c.startsWith(k + '@')).length;
for (const [m, k] of [['enderman', 'trident'], ['wither', 'trident@half'], ['armor_stand', 'trident'], ['shulker', 'trident'], ['blaze', 'snowball'], ['zombie', 'arrow'], ['zombie', 'shulker_bullet'], ['wither', 'shulker_bullet@half']]) if (!base[m].checked.some((c) => c.startsWith(k + ':'))) { ok = false; console.log(`FAIL no checked row ${m} ${k}`); }
const brk = (label, fn, who) => { let undo; try { undo = fn(); } catch (e) { ok = false; console.log('BREAK SETUP', label, e.message); return; }
  let res; try { res = prove(H, who); } finally { if (undo) undo(); }
  if (red(res).length) caught++; else { ok = false; console.log('NOT CAUGHT:', label); } };
const Cb = M.Combat;
brk('enderman takes trident damage again', () => { const o = Cb.isProjectileSource; Cb.isProjectileSource = () => false; return () => { Cb.isProjectileSource = o; }; }, ['enderman']);
brk('trident base damage 9', () => { const o = Cb.TRIDENT_BASE_DAMAGE; Cb.TRIDENT_BASE_DAMAGE = 9; return () => { Cb.TRIDENT_BASE_DAMAGE = o; }; }, ['zombie', 'skeleton']);
brk('zombie armor lost in the engine', () => { const o = M.Equip.armorOf; M.Equip.armorOf = () => ({ protection: 0, armor: 0, toughness: 0 }); return () => { M.Equip.armorOf = o; }; }, ['zombie', 'wither']);
brk('wither armor 0', () => { const a = M.Entities.attrs.wither, o = a.armor; a.armor = 0; return () => { a.armor = o; }; }, ['wither']);
const hook = (label, who, f) => { let res = prove(H, who, { expected: f }); if (red(res).length) caught++; else { ok = false; console.log('NOT CAUGHT:', label); } };
hook('expect enderman to take 5 from an arrow', ['enderman'], (m, s, h, r) => (m === 'enderman' ? { dmg: 5, why: 'x' } : expected(m, s, h, r)));
hook('expect wither@half to take arrows', ['wither'], (m, s, h, r) => (h && s === 'arrow' ? { dmg: 5, why: 'x' } : expected(m, s, h, r)));
hook('expect snowball to hurt a zombie', ['zombie'], (m, s, h, r) => (s === 'snowball' ? { dmg: 3, why: 'x' } : expected(m, s, h, r)));
hook('expect snowball to spare the blaze', ['blaze'], (m, s, h, r) => (s === 'snowball' ? { dmg: 0, why: 'x' } : expected(m, s, h, r)));
hook('expect a zombie without armor', ['zombie'], (m, s, h, r) => expected(m, s, h, { ...r, armor: 0 }));
hook('expect small fireball to hurt a magma cube', ['magma_cube'], (m, s, h, r) => (s === 'small_fireball' ? { dmg: 5, why: 'x' } : expected(m, s, h, r)));
hook('expect the armor stand to survive the arrow', ['armor_stand'], (m, s, h, r) => (s === 'arrow' ? { dmg: 0, why: 'x' } : expected(m, s, h, r)));
hook('expect llama spit to deal 2', ['skeleton'], (m, s, h, r) => (s === 'llama_spit' ? { dmg: 2, why: 'x' } : expected(m, s, h, r)));
hook('expect shulker bullet to deal 5 to a zombie', ['zombie'], (m, s, h, r) => (s === 'shulker_bullet' ? { dmg: 5, why: 'x' } : expected(m, s, h, r)));
hook('expect an enderman to be hurt by a shulker bullet', ['enderman'], (m, s, h, r) => (s === 'shulker_bullet' ? { dmg: 4, why: 'x' } : expected(m, s, h, r)));
if (!list.every((m) => base[m].checked.concat(base[m].notCovered).some((c) => c.startsWith('fireball')))) { ok = false; console.log('FAIL fireball row missing'); }
const asserts = list.length * 2 + 8 + caught + 1;
console.log(`${ok ? "ok" : "FAILED"}: ${asserts} assertions, ${caught} breaks caught (${list.length} mobs, ${red(base).length} red)`);
process.exit(ok && caught === 14 ? 0 : 1);
