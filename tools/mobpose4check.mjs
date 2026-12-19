#!/usr/bin/env node
// mobpose4check.mjs — #13229 batch 4: per-pose setAngles of Blaze, Ghast, Silverfish, Endermite, SnowGolem in 07j vs the Java body
// parsed out of .decomp and evaluated (never typed in). Rests are the golden tsv rows (tools/golden/models-1.18.2.tsv).
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const M = loadEngine({ extra: ['02g_items.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js'], dom: false });
initRegistry(M);
const ER = M.EntityRender;
const DIR = join(MCLITE_ROOT, '.decomp/net/minecraft/client/render/entity/model');
const wrapA = (d) => { while (d < -Math.PI) d += 2 * Math.PI; while (d >= Math.PI) d -= 2 * Math.PI; return d; };
const MH = { sin: Math.sin, cos: Math.cos, abs: Math.abs, lerp: (t, a, b) => a + t * (b - a) };
const MU = { interpolateAngle: (a, b, t) => a + wrapA(b - a) * t };
const part = (o = {}) => ({ pitch: 0, yaw: 0, roll: 0, pivotX: 0, pivotY: 0, pivotZ: 0, ...o });
function javaFn(cls, start) {
  const src = readFileSync(join(DIR, cls + '.java'), 'utf8');
  const i = src.indexOf(start);
  if (i < 0) throw new Error('no ' + start + ' in ' + cls);
  let b = src.slice(src.indexOf('{', i)); let d = 0, e = 0;
  for (; e < b.length; e++) { if (b[e] === '{') d++; else if (b[e] === '}' && --d === 0) break; }
  b = b.slice(1, e).replace(/super\.\w+\([^;]*\);/g, '')
    .replace(/MathHelper\./g, 'MH.').replace(/ModelUtil\./g, 'MU.').replace(/\(float\)\s*/g, '').replace(/\b(int|float|boolean)\s+(?=\$\$)/g, 'let ')
    .replace(/(\d)F\b/g, '$1').replace(/Arm\.field_6183/g, '0').replace(/\bVec3d\s+/g, 'let ').replace(/\$\$0 instanceof \w+ (\$\$\d+)/g, 'false && ($1 = null)');
  return new Function('MH', 'MU', '$$0', '$$1', '$$2', '$$3', '$$4', '$$5', b);
}
const near = (a, c) => Math.abs(a - c) < 2e-3;
const fails = []; const rec = (ok, m) => { if (!ok) fails.push(m); };
let asserts = 0;
const GRID = [[0, 0, 0, 0, 0], [0.7, 0.4, 13.3, 25, -17], [3.1, 1, 47.9, -60, 40], [1, 0.2, 200.5, 170, 80], [5.3, 0.05, 7.7, -10, 5], [2, 0.5, 1.5, 33, 12]];
// rest rows straight from the golden tsv
const TSV = readFileSync(join(MCLITE_ROOT, 'tools/golden/models-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
const rows = (layer) => TSV.filter((r) => r[0] === layer).map((r) => ({ name: r[1], tu: +r[2], px: +r[10], py: +r[11], pz: +r[12], rx: +r[13], ry: +r[14], rz: +r[15] }));
const mk = (r) => part({ pitch: r.rx, yaw: r.ry, roll: r.rz, pivotX: r.px, pivotY: r.py, pivotZ: r.pz });
const compare = (label, kind, rs, ls, la, age, hy, hp, ms) => {
  for (const r of rs) {
    const m = ms.get(r);
    const d = ER.setupAnimDelta(r.name, ls, la, hy, hp, false, kind, { ageInTicks: age, rest: r }) || {};
    const g = { pitch: r.rx + (d.rx || 0), yaw: r.ry + (d.ry || 0), roll: r.rz + (d.rz || 0), pivotX: r.px + (d.dpx || 0), pivotY: r.py + (d.dpy || 0), pivotZ: r.pz + (d.dpz || 0) };
    for (const k in g) { asserts++; rec(near(g[k], m[k]), `${label} ${r.name}(tu${r.tu}).${k}: engine ${g[k]} java ${m[k]}`); }
  }
};
const run = () => {
  fails.length = 0; asserts = 0;
  const J = { blaze: javaFn('BlazeEntityModel', 'setAngles('), ghast: javaFn('GhastEntityModel', 'setAngles('), sf: javaFn('SilverfishEntityModel', 'setAngles('), em: javaFn('EndermiteEntityModel', 'setAngles('), sg: javaFn('SnowGolemEntityModel', 'setAngles(') };
  for (const [ls, la, age, hy, hp] of GRID) {
    const tag = `[${ls},${la},${age},${hy},${hp}]`;
    let rs = rows('blaze'), ms = new Map(rs.map((r) => [r, mk(r)]));
    const by = (n, f) => rs.find((r) => r.name === n && (!f || f(r)));
    J.blaze.call({ rods: Array.from({ length: 12 }, (_, i) => ms.get(by('part' + i))), head: ms.get(by('head')) }, MH, MU, {}, ls, la, age, hy, hp);
    compare('blaze' + tag, 'blaze', rs, ls, la, age, hy, hp, ms);
    rs = rows('ghast'); ms = new Map(rs.map((r) => [r, mk(r)]));
    J.ghast.call({ tentacles: Array.from({ length: 9 }, (_, i) => ms.get(by('tentacle' + i))) }, MH, MU, {}, ls, la, age, hy, hp);
    compare('ghast' + tag, 'ghast', rs, ls, la, age, hy, hp, ms);
    rs = rows('silverfish'); ms = new Map(rs.map((r) => [r, mk(r)]));
    J.sf.call({ body: Array.from({ length: 7 }, (_, i) => ms.get(by('seg' + i, (r) => r.tu < 20))), scales: [0, 1, 2].map((i) => ms.get(by('seg' + i, (r) => r.tu >= 20))) }, MH, MU, {}, ls, la, age, hy, hp);
    compare('silverfish' + tag, 'silverfish', rs, ls, la, age, hy, hp, ms);
    rs = rows('endermite'); ms = new Map(rs.map((r) => [r, mk(r)]));
    J.em.call({ bodySegments: Array.from({ length: 4 }, (_, i) => ms.get(by('seg' + i))) }, MH, MU, {}, ls, la, age, hy, hp);
    compare('endermite' + tag, 'endermite', rs, ls, la, age, hy, hp, ms);
    rs = rows('snow_golem'); ms = new Map(rs.map((r) => [r, mk(r)]));
    J.sg.call({ head: ms.get(by('head')), upperBody: ms.get(by('upper_body')), leftArm: ms.get(by('left_arm')), rightArm: ms.get(by('right_arm')) }, MH, MU, {}, ls, la, age, hy, hp);
    compare('snow_golem' + tag, 'snow_golem', rs, ls, la, age, hy, hp, ms);
  }
  return asserts;
};
const n = run();
const base = fails.slice();
const o = ER.setupAnimDelta; let breaks = 0;
const test = (label, install, restore) => {
  install(); let bad; try { run(); bad = fails.length > 0; } catch (e) { bad = true; }
  restore(); run();
  if (bad) { breaks++; console.log('   ✓ break caught: ' + label); } else base.push('anti-vacuity: ' + label);
};
const wrapS = (label, kind, f) => test(label, () => { ER.setupAnimDelta = (...a) => { const r = o(...a); return a[6] === kind ? f(a[0], { rx: 0, ry: 0, rz: 0, dpx: 0, dpy: 0, dpz: 0, ...r }) : r; }; }, () => { ER.setupAnimDelta = o; });
wrapS('blaze ring-0 radius', 'blaze', (nm, r) => nm === 'part1' ? { ...r, dpx: r.dpx + 0.5 } : r);
wrapS('blaze ring-2 bob', 'blaze', (nm, r) => nm === 'part9' ? { ...r, dpy: r.dpy + 0.1 } : r);
wrapS('blaze head pitch', 'blaze', (nm, r) => nm === 'head' ? { ...r, rx: r.rx * 1.1 } : r);
wrapS('ghast tentacle phase', 'ghast', (nm, r) => nm === 'tentacle4' ? { ...r, rx: r.rx + 0.05 } : r);
wrapS('silverfish body yaw', 'silverfish', (nm, r) => nm === 'seg5' ? { ...r, ry: r.ry * 1.05 } : r);
wrapS('silverfish body pivotX', 'silverfish', (nm, r) => nm === 'seg6' ? { ...r, dpx: r.dpx + 0.1 } : r);
wrapS('endermite yaw', 'endermite', (nm, r) => nm === 'seg3' ? { ...r, ry: r.ry + 0.02 } : r);
wrapS('endermite pivotX', 'endermite', (nm, r) => nm === 'seg0' ? { ...r, dpx: r.dpx * 1.05 } : r);
wrapS('snow golem arm pivotZ', 'snow_golem', (nm, r) => nm === 'right_arm' ? { ...r, dpz: r.dpz + 0.2 } : r);
wrapS('snow golem body yaw quarter', 'snow_golem', (nm, r) => nm === 'upper_body' ? { ...r, ry: r.ry * 1.1 } : r);
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose4check ================');
console.log(` assertions passed .. ${n}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 10 ? 1 : 0);
