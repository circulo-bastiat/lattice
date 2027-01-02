#!/usr/bin/env node
// entityrender11599echeck.mjs — #11599 (AUDIT-MAP) part 5: ConduitBlockEntityRenderer parts + BeaconBlockEntityRenderer beam, 
// then re-run against source mutants:
// every cut must be noticed.
import { readFileSync } from 'node:fs';
import { loadEngine, initRegistry } from './loadsrc.mjs';
const A = new URL('../assets/', import.meta.url).pathname;

const near = (a, b) => Math.abs(a - b) < 1e-9;
let N = 0;
function run(patch) {
  const M = loadEngine({ extra: ['02g_items.js', '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '15h_bemodel.js', '07j_entityrender.js'], dom: false,
    ...(patch ? { patch: (f, t) => (f === '07j_entityrender.js' ? patch(t) : t) } : {}) });
  initRegistry(M);
  const ER = M.EntityRender, f = [];
  const ok = (c, m) => { N++; if (!c) f.push(m); };
  try {
    ER.init();
  M.Items.init({ items: readFileSync(A + 'items.bin').toString('base64'), itemsBytes: JSON.parse(readFileSync(A + 'items.meta.json', 'utf8')).rawBytes });
    M.BEModel.init({ models: readFileSync(A + 'models.bin').toString('base64'), modelsBytes: JSON.parse(readFileSync(A + 'models.meta.json', 'utf8')).rawBytes });
    const R = M.Reg, SR = M.States;
    const bd = (name, part, face) => { let st = SR.stateOf(name); st = SR.withProp(st, R.PROP.part, R.PVAL[part]); st = SR.withProp(st, R.PROP.facing, R.PVAL[face]); return ER.bedItem({ x: 4, y: 65, z: 8 }, st); };
    const H = bd('red_bed', 'head', 'north'), F = bd('red_bed', 'foot', 'north'), W = bd('white_bed', 'head', 'north');
    ok(H.layer === 'bed_head' && F.layer === 'bed_foot' && H.bedPart === 'head' && F.bedPart === 'foot', 'Bed layer by part');
    ok(W.texKey === null && H.texKey === 'bed_head#' + ER.SHULKER_DYES.indexOf('red') && F.texKey === 'bed_foot#' + ER.SHULKER_DYES.indexOf('red'), 'Bed dye sheet');
    ok(ER.bedItem({ x: 0, y: 0, z: 0 }, SR.stateOf('stone')) === null, 'Non-bed draws nothing');
    const p0 = ER.bedPose(0), p90 = ER.bedPose(90);
    // Rx(90) Rz(180): block-centre maps to itself, so the origin is T0 + (C - M C) rotated; check M C + o stays at C + (0,0.5625,0)
    const c = [0.5, 0.5, 0.5], mc = (p) => [0, 1, 2].map((i) => p.R[i * 3] * c[0] + p.R[i * 3 + 1] * c[1] + p.R[i * 3 + 2] * c[2] + p.o[i]);
    const q0 = mc(p0); for (const p of [p0, p90, ER.bedPose(180)]) { const q = mc(p); ok(near(q[0], q0[0]) && near(q[1], q0[1]) && near(q[2], q0[2]), "Bed pivot fixed"); } ok(near(q0[0], 0.5) && near(q0[1], 0.0625) && near(q0[2], 0.5), "Bed pivot lifted 0.5625");
    ok(near(p0.R[0], -1) && near(p0.R[5], -1) && near(p0.R[7], -1), 'Bed Rx90 Rz180 matrix');
    ok(JSON.stringify(H.bedRot) === JSON.stringify(ER.bedPose(180).R) && JSON.stringify(bd('red_bed', 'head', 'east').bedRot) === JSON.stringify(ER.bedPose(270).R) && JSON.stringify(H.bedRot) !== JSON.stringify(ER.bedPose(270).R) && near(H.raw[0], 4 + ER.bedPose(180).o[0]), 'Bed facing rotates');
    ok(near(ER.beLidAngle(0), 0) && near(ER.beLidAngle(1), -Math.PI / 2) && near(ER.beLidAngle(0.5), -(1 - 0.125) * Math.PI / 2) && near(ER.beLidAngle(0.25), -(1 - 0.421875) * Math.PI / 2), 'Chest lid cubic curve');
    const la = ER.beLidAnim(1);
    ok(near(la.deltaFor('lid').rx, -Math.PI / 2) && near(la.deltaFor('lock').rx, -Math.PI / 2) && la.deltaFor('bottom') === null, 'Chest lid anim parts');
    ok(ER.isChristmasDate(new Date(2026, 11, 24)) && ER.isChristmasDate(new Date(2026, 11, 26)) && !ER.isChristmasDate(new Date(2026, 11, 23)) && !ER.isChristmasDate(new Date(2026, 11, 27)) && !ER.isChristmasDate(new Date(2026, 10, 25)), 'Christmas date window');
    ER.christmasOverride = true; ok(ER.chestChristmas() === true, 'Christmas override'); ER.christmasOverride = false; ok(ER.chestChristmas() === false, 'Christmas override off'); ER.christmasOverride = null;
  } catch (e) { f.push('threw: ' + e.message); }
  return f;
}
const base = run(null);
if (base.length) { console.log('FAIL baseline: ' + base.join('; ')); process.exit(1); }
const muts = [
  ['bed y lift', (t) => t.replace('0.5625 + X[3] * d[0]', '0.5 + X[3] * d[0]')],
  ['bed rz180', (t) => t.replace('var Rz = rotZ(180 + rotDeg), X = rotX(90)', 'var Rz = rotZ(rotDeg), X = rotX(90)')],
  ['bed rx90', (t) => t.replace('var Rz = rotZ(180 + rotDeg), X = rotX(90)', 'var Rz = rotZ(180 + rotDeg), X = rotX(0)')],
  ['bed head/foot', (t) => t.replace("layer: head ? 'bed_head' : 'bed_foot'", "layer: head ? 'bed_foot' : 'bed_head'")],
  ['bed sheet', (t) => t.replace("texKey: dye ? (head ? 'bed_head#' : 'bed_foot#') + dye : null", "texKey: null")],
  ['bed non-bed', (t) => t.replace('if (!m) return null;\n    var dye = ER.SHULKER', 'var dye = ER.SHULKER')],
  ['lid cube', (t) => t.replace('o = 1 - o * o * o;', 'o = 1 - o * o;')],
  ['lid half', (t) => t.replace('return -(o * Math.PI * 0.5);', 'return -(o * Math.PI * 0.4);')],
  ['lid lock', (t) => t.replace("(name === 'lid' || name === 'lock')", "(name === 'lid')")],
  ['xmas start', (t) => t.replace('d.getDate() >= 24', 'd.getDate() >= 25')],
  ['xmas end', (t) => t.replace('d.getDate() <= 26', 'd.getDate() <= 25')],
  ['xmas month', (t) => t.replace('d.getMonth() + 1 === 12', 'd.getMonth() + 1 === 11')],
  ['xmas override', (t) => t.replace('if (ER.christmasOverride !== null) return ER.christmasOverride;', '')]
];
let caught = 0; const missed = [];
for (const [name, fn] of muts) {
  const probe = (t) => { const o = fn(t); if (o === t) throw new Error('mutant did not change source: ' + name); return o; };
  let f; try { f = run(probe); } catch (e) { if (/did not change/.test(e.message)) { console.log('FAIL ' + e.message); process.exit(1); } f = ['threw']; }
  if (f.length) { caught++; console.log('   ✓ cutting ' + name + ' fails: ' + f[0].slice(0, 70)); } else { missed.push(name); console.log('  FAIL cutting ' + name + ' went unnoticed'); }
}
console.log(` assertions passed .. ${N / (muts.length + 1) | 0}`);
console.log(` failures ........... ${missed.length}`);
console.log(` breaks caught ...... ${caught}`);
process.exit(missed.length ? 1 : 0);
