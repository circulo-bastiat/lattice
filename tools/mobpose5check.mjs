#!/usr/bin/env node
// mobpose5check.mjs — #13229 batch 5: per-pose setAngles of Dolphin, EvokerFangs, Villager/WanderingTrader (head roll, legs x0.5) in 07j vs the Java body
// parsed out of .decomp and evaluated (never typed in). Rests are the golden tsv rows (tools/golden/models-1.18.2.tsv).
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const M = loadEngine({ extra: ['02g_items.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07v_spell.js', '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js'], dom: false });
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
    .replace(/(\d)F\b/g, '$1').replace(/Arm\.field_6183/g, '0').replace(/\bVec3d\s+/g, 'let ').replace(/\$\$0 instanceof MerchantEntity/g, 'true').replace(/\(\(MerchantEntity\)\$\$0\)/g, '$$$$0');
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
  const J = { dol: javaFn('DolphinEntityModel', 'setAngles('), fang: javaFn('EvokerFangsEntityModel', 'setAngles('), vil: javaFn('VillagerResemblingModel', 'setAngles(') };
  for (const [ls, la, age, hy, hp] of GRID) {
    for (const moving of [false, true]) {
      const tag = `[${ls},${la},${age},${hy},${hp},mv=${moving}]`;
      const rs = rows('dolphin'), ms = new Map(rs.map((r) => [r, mk(r)])); const by = (n) => rs.find((r) => r.name === n);
      const ent = { getVelocity: () => ({ horizontalLengthSquared: () => moving ? 1 : 0 }) };
      J.dol.call({ body: ms.get(by('body')), tail: ms.get(by('tail')), tailFin: ms.get(by('tail_fin')) }, MH, MU, ent, ls, la, age, hy, hp);
      for (const r of rs) {
        const d = ER.setupAnimDelta(r.name, ls, la, hy, hp, false, 'dolphin', { ageInTicks: age, rest: r, dolphin: { moving } }) || {};
        const m = ms.get(r);
        for (const [k, v] of [['pitch', r.rx + (d.rx || 0)], ['yaw', r.ry + (d.ry || 0)], ['roll', r.rz + (d.rz || 0)]]) { asserts++; rec(near(v, m[k]), `dolphin${tag} ${r.name}.${k}: engine ${v} java ${m[k]}`); }
      }
      for (const shake of [false, true]) {
        const vr = rows('villager'); const seen = new Set(); const rs2 = vr.filter((r) => !seen.has(r.name) && seen.add(r.name));
        const ms2 = new Map(rs2.map((r) => [r, mk(r)])); const b2 = (n) => rs2.find((r) => r.name === n);
        J.vil.call({ head: ms2.get(b2('head')), rightLeg: ms2.get(b2('right_leg')), leftLeg: ms2.get(b2('left_leg')) }, MH, MU, { getHeadRollingTimeLeft: () => shake ? 5 : 0 }, ls, la, age, hy, hp);
        for (const r of rs2) {
          if (!['head', 'left_leg', 'right_leg'].includes(r.name)) continue;
          const d = ER.setupAnimDelta(r.name, ls, la, hy, hp, false, 'villager', { ageInTicks: age, rest: r, vleg: true, headShake: shake }) || {};
          const m = ms2.get(r);
          for (const [k, v] of [['pitch', r.rx + (d.rx || 0)], ['yaw', r.ry + (d.ry || 0)], ['roll', r.rz + (d.rz || 0)]]) { asserts++; rec(near(v, m[k]), `villager[${ls},${la},${age},${hy},${hp},shake=${shake}] ${r.name}.${k}: engine ${v} java ${m[k]}`); }
        }
      }
    }
    // evoker fangs: Java's limbAngle is the bite progress (0..1+)
    for (const p of [0, 0.1, 0.25, 0.4, 0.5, 0.75, 0.9, 1]) {
      const rs = rows('evoker_fangs'), ms = new Map(rs.map((r) => [r, mk(r)])); const by = (n) => rs.find((r) => r.name === n);
      J.fang.call({ upperJaw: ms.get(by('upper_jaw')), lowerJaw: ms.get(by('lower_jaw')), base: ms.get(by('base')) }, MH, MU, {}, p, 0, 0, 0, 0);
      const A = ER.fangsAnim(p);
      for (const r of rs) {
        const d = A.deltaFor(r.name) || {}; const m = ms.get(r);
        for (const [k, v] of [['roll', r.rz + (d.rz || 0)], ['pivotY', r.py + (d.dpy || 0)]]) { asserts++; rec(near(v, m[k]), `fangs[p=${p}] ${r.name}.${k}: engine ${v} java ${m[k]}`); }
      }
    }
  }
  return asserts;
};
const n = run();
const base = fails.slice();
const o = ER.setupAnimDelta, oF = ER.fangsAnim; let breaks = 0;
const test = (label, install, restore) => {
  install(); let bad; try { run(); bad = fails.length > 0; } catch (e) { bad = true; }
  restore(); run();
  if (bad) { breaks++; console.log('   ✓ break caught: ' + label); } else base.push('anti-vacuity: ' + label);
};
const wrapS = (label, f) => test(label, () => { ER.setupAnimDelta = (...a) => { const r = o(...a); return f(a[0], a[6], { rx: 0, ry: 0, rz: 0, dpx: 0, dpy: 0, dpz: 0, ...r }); }; }, () => { ER.setupAnimDelta = o; });
wrapS('dolphin body bob', (nm, k, r) => k === 'dolphin' && nm === 'body' ? { ...r, rx: r.rx - 0.01 } : r);
wrapS('dolphin tail swing', (nm, k, r) => k === 'dolphin' && nm === 'tail' ? { ...r, rx: r.rx * 1.1 } : r);
wrapS('dolphin tail fin swing', (nm, k, r) => k === 'dolphin' && nm === 'tail_fin' ? { ...r, rx: r.rx * 1.1 } : r);
wrapS('dolphin body yaw', (nm, k, r) => k === 'dolphin' && nm === 'body' ? { ...r, ry: r.ry + 0.02 } : r);
wrapS('villager head roll amplitude', (nm, k, r) => k === 'villager' && nm === 'head' ? { ...r, rz: r.rz * 1.1 } : r);
wrapS('villager head nod pitch', (nm, k, r) => k === 'villager' && nm === 'head' ? { ...r, rx: r.rx + (r.rx === 0.4 ? 0.05 : 0) } : r);
wrapS('villager leg factor', (nm, k, r) => k === 'villager' && nm === 'left_leg' ? { ...r, rx: r.rx * 1.1 } : r);
wrapS('villager right leg yaw', (nm, k, r) => k === 'villager' && nm === 'right_leg' ? { ...r, ry: 0.05 } : r);
const mkF = (f) => () => { ER.fangsAnim = (p) => { const A = oF(p); return { deltaFor: (n) => f(n, { rx: 0, ry: 0, rz: 0, dpy: 0, ...A.deltaFor(n) }) }; }; };
test('fangs upper jaw roll', mkF((n, r) => n === 'upper_jaw' ? { ...r, rz: r.rz * 1.05 } : r), () => { ER.fangsAnim = oF; });
test('fangs lift', mkF((n, r) => n === 'base' ? { ...r, dpy: r.dpy * 1.05 } : r), () => { ER.fangsAnim = oF; });
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose5check ================');
console.log(` assertions passed .. ${n}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 10 ? 1 : 0);
