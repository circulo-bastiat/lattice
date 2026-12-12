#!/usr/bin/env node
// #13564: breaks-check for tools/mobproof/damage-contact.mjs (per-mob contact damage rows, 91 roster mobs x cactus/berry bush/powder snow/magma/in-wall/cramming).
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './referee/lockstep/zombielane.mjs';
import { prove, roster, expected, SOURCES } from './mobproof/damage-contact.mjs';
const H = harness(), { M } = H, list = roster();
const red = (res) => Object.keys(res).filter((m) => !res[m].pass);
let ok = true, caught = 0;
const base = prove(H, list);
if (list.length !== 91 || Object.keys(base).length !== 91 || red(base).length) { ok = false; console.log('FAIL clean run', red(base).map((m) => m + ': ' + base[m].failed[0])); }
for (const m of list) if (!base[m].checked.length && !base[m].notCovered.length) { ok = false; console.log('FAIL silent skip: ' + m); }
for (const [m, k] of [['zombie', 'cactus'], ['fox', 'sweet_berry_bush'], ['stray', 'powder_snow'], ['blaze', 'magma_block'], ['vex', 'in_wall'], ['zombie', 'cramming'], ['pig', 'in_wall']]) if (!base[m].checked.some((c) => c.startsWith(k + ':'))) { ok = false; console.log(`FAIL no checked row ${m} ${k}`); }
const T = join(dirname(fileURLToPath(import.meta.url)), 'mobproof', 'out'); mkdirSync(T, { recursive: true });
writeFileSync(join(T, 'damage-contact.json'), JSON.stringify(base));
const brk = (label, fn, who) => { let undo; try { undo = fn(); } catch (e) { ok = false; console.log('BREAK SETUP', label, e.message); return; }
  let res; try { res = prove(H, who); } finally { if (undo) undo(); }
  if (red(res).length) caught++; else { ok = false; console.log('NOT CAUGHT:', label); } };
const Cb = M.Combat, EL = M.EntityList;
brk('cramming no longer bypasses armor', () => { const o = Cb.hurt; Cb.hurt = function (e, a, b, c, s) { if (s && s.source === 'cramming') s = {}; return o.call(this, e, a, b, c, s); }; return () => { Cb.hurt = o; }; }, ['zombie']);
brk('vex takes cactus again', () => { const o = Cb.skipsBlockCollision; Cb.skipsBlockCollision = () => false; return () => { Cb.skipsBlockCollision = o; }; }, ['vex']);
brk('magma hurts fire-immune', () => { const o = Cb.fireImmuneOf; Cb.fireImmuneOf = () => false; return () => { Cb.fireImmuneOf = o; }; }, ['blaze']);
brk('canFreeze ignored', () => { const o = M.Ai.canFreeze; M.Ai.canFreeze = () => true; return () => { M.Ai.canFreeze = o; }; }, ['stray']);
brk('shulker never rolls cramming', () => { const o = EL.pushAround; EL.pushAround = function (e, c) { return c ? 0 : o.call(this, e, c); }; return () => { EL.pushAround = o; }; }, ['shulker']);
const hook = (label, who, f) => { const res = prove(H, who, { expected: f }); if (red(res).length) caught++; else { ok = false; console.log('NOT CAUGHT:', label); } };
hook('expect fox to take bush damage', ['fox'], (m, s, r) => (s === 'sweet_berry_bush' ? { series: r.trace.map(() => r.hp0 - 1), why: 'x' } : expected(m, s, r)));
hook('expect armor stand to take cactus', ['armor_stand'], (m, s, r) => (s === 'cactus' ? { series: r.trace.map(() => r.hp0 - 1), why: 'x' } : expected(m, s, r)));
hook('expect zombie cactus unarmored', ['zombie'], (m, s, r) => expected(m, s, { ...r, armor: 0 }));
hook('expect no regen for wither is fine but magma on blaze hurts', ['blaze'], (m, s, r) => (s === 'magma_block' ? { series: r.trace.map(() => r.hp0 - 1), why: 'x' } : expected(m, s, r)));
console.log(`${ok ? 'ok' : 'FAILED'}: ${caught} breaks caught (${list.length} mobs, ${red(base).length} red)`);
process.exit(ok && caught === 9 ? 0 : 1);
