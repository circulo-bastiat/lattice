#!/usr/bin/env node
// mobpose2check.mjs — #13229 batch 2: per-pose setAngles of Hoglin, Strider, Bee, PolarBear in 07j vs the Java body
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
    .replace(/(\d)F\b/g, '$1');
  return new Function('MH', 'MU', '$$0', '$$1', '$$2', '$$3', '$$4', '$$5', b);
}
const near = (a, c) => Math.abs(a - c) < 2e-3;
const fails = []; const rec = (ok, m) => { if (!ok) fails.push(m); };
let asserts = 0;
const GRID = [[0, 0, 0, 0, 0], [0.7, 0.4, 13.3, 25, -17], [3.1, 1, 47.9, -60, 40], [1, 0.2, 200.5, 170, 80], [5.3, 0.05, 7.7, -10, 5]];
const cmp = (label, d, rest, java, f) => {
  asserts++;
  if (!d) return rec(false, label + ': no delta');
  const g = { rx: rest.rx + (d.rx || 0), ry: rest.ry + (d.ry || 0), rz: rest.rz + (d.rz || 0), px: rest.px + (d.dpx || 0), py: rest.py + (d.dpy || 0), pz: rest.pz + (d.dpz || 0) };
  const want = { rx: java.pitch, ry: java.yaw, rz: java.roll, px: java.pivotX, py: java.pivotY, pz: java.pivotZ };
  for (const k of f) rec(near(g[k], want[k]), `${label}.${k}: engine ${g[k]} java ${want[k]}`);
};
const R = (rx = 0, ry = 0, rz = 0, px = 0, py = 0, pz = 0) => ({ rx, ry, rz, px, py, pz });
const mk = (r) => part({ pitch: r.rx, yaw: r.ry, roll: r.rz, pivotX: r.px, pivotY: r.py, pivotZ: r.pz });
const call = (n, kind, ls, la, hy, hp, age, ctx) => ER.setupAnimDelta(n, ls, la, hy, hp, false, kind, { ageInTicks: age, ...ctx });
const run = () => {
  fails.length = 0; asserts = 0;
  const hogJ = javaFn('HoglinEntityModel', 'method_24461('), strJ = javaFn('StriderEntityModel', 'method_26414('),
    beeJ = javaFn('BeeEntityModel', 'method_22112('), pbJ = javaFn('PolarBearEntityModel', 'method_17114(');
  for (const [ls, la, age, hy, hp] of GRID) {
    const tag = `[${ls},${la},${age},${hy},${hp}]`;
    // Hoglin (rests: golden tsv)
    const hr = { head: R(0.87266463, 0, 0, 0, 2, -12), right_ear: R(0, 0, -0.6981317, -6, -2, -3), left_ear: R(0, 0, 0.6981317, 6, -2, -3), mane: R(0, 0, 0, 0, -14, -5),
      right_front_leg: R(0, 0, 0, -4, 10, -8.5), left_front_leg: R(0, 0, 0, 4, 10, -8.5), right_hind_leg: R(0, 0, 0, -5, 13, 10), left_hind_leg: R(0, 0, 0, 5, 13, 10) };
    for (const baby of [false, true]) for (const cd of [0, 3, 5, 8, 10]) {
      const m = {}; for (const k in hr) m[k] = mk(hr[k]);
      hogJ.call({ rightEar: m.right_ear, leftEar: m.left_ear, head: m.head, mane: m.mane, rightFrontLeg: m.right_front_leg, leftFrontLeg: m.left_front_leg, rightHindLeg: m.right_hind_leg, leftHindLeg: m.left_hind_leg },
        MH, MU, { getMovementCooldownTicks: () => cd, isBaby: () => baby }, ls, la, age, hy, hp);
      const jf = { head: ['rx', 'ry', 'py'], right_ear: ['rz'], left_ear: ['rz'], mane: ['pz'], right_front_leg: ['rx'], left_front_leg: ['rx'], right_hind_leg: ['rx'], left_hind_leg: ['rx'] };
      for (const k in hr) cmp(`hoglin ${k} baby=${baby} cd=${cd}${tag}`, call(k, 'hoglin', ls, la, hy, hp, age, { hoglin: { cd }, baby }), hr[k], m[k], jf[k]);
    }
    // Strider
    const sr = { body: R(0, 0, 0, 0, 1, 0), left_leg: R(0, 0, 0, 4, 8, 0), right_leg: R(0, 0, 0, -4, 8, 0),
      right_bottom_bristle: R(0, 0, -1.2217305, -8, 4, -8), right_middle_bristle: R(0, 0, -1.134464, -8, -1, -8), right_top_bristle: R(0, 0, -0.87266463, -8, -5, -8),
      left_top_bristle: R(0, 0, 0.87266463, 8, -6, -8), left_middle_bristle: R(0, 0, 1.134464, 8, -2, -8), left_bottom_bristle: R(0, 0, 1.2217305, 8, 3, -8) };
    for (const ridden of [false, true]) {
      const m = {}; for (const k in sr) m[k] = mk(sr[k]);
      strJ.call({ body: m.body, leftLeg: m.left_leg, rightLeg: m.right_leg, rightBottomBristle: m.right_bottom_bristle, rightMiddleBristle: m.right_middle_bristle, rightTopBristle: m.right_top_bristle,
        leftTopBristle: m.left_top_bristle, leftMiddleBristle: m.left_middle_bristle, leftBottomBristle: m.left_bottom_bristle }, MH, MU, { hasPassengers: () => ridden }, ls, la, age, hy, hp);
      for (const k in sr) cmp(`strider ${k} ridden=${ridden}${tag}`, call(k, 'strider', ls, la, hy, hp, age, { strider: { ridden } }), sr[k], m[k],
        k === 'body' ? ['rx', 'ry', 'rz', 'py'] : /_leg$/.test(k) ? ['rx', 'rz', 'py'] : ['rz']);
    }
    // Bee
    const br = { right_wing: R(0, -0.2618, 0, -1.5, 4, -3), left_wing: R(0, 0.2618, 0, 1.5, 4, -3), front_legs: R(), middle_legs: R(), back_legs: R(),
      left_antenna: R(), right_antenna: R(), bone: R(0, 0, 0, 0, 19, 0) };
    for (const still of [false, true]) for (const angry of [false, true]) for (const bp of [0, 0.4, 1]) {
      const m = {}; for (const k in br) m[k] = mk(br[k]);
      const mod = { rightWing: m.right_wing, leftWing: m.left_wing, frontLegs: m.front_legs, middleLegs: m.middle_legs, backLegs: m.back_legs, leftAntenna: m.left_antenna, rightAntenna: m.right_antenna, bone: m.bone, bodyPitch: bp };
      beeJ.call(mod, MH, MU, { isOnGround: () => still, getVelocity: () => ({ lengthSquared: () => 0 }), hasAngerTime: () => angry }, ls, la, age, hy, hp);
      const bf = { right_wing: ['ry', 'rz'], left_wing: ['ry', 'rz'], front_legs: ['rx'], middle_legs: ['rx'], back_legs: ['rx'], left_antenna: ['rx'], right_antenna: ['rx'], bone: still || angry ? ['rx'] : ['rx', 'py'] };
      for (const k in br) cmp(`bee ${k} still=${still} angry=${angry} bp=${bp}${tag}`, call(k, 'bee', ls, la, hy, hp, age, { rest: br[k], bee: { still, angry, bodyPitch: bp } }), br[k], m[k], bf[k]);
    }
    // Polar bear: super.setAngles (quadruped) is the base delta; head pitch assigned, front legs swing
    const pr = { body: R(1.5707964, 0, 0, -2, 9, 12), head: R(0, 0, 0, 0, 10, -16), left_front_leg: R(0, 0, 0, 3.5, 14, -8), right_front_leg: R(0, 0, 0, -3.5, 14, -8) };
    for (const baby of [false, true]) for (const w of [0, 0.3, 0.8, 1]) {
      const p = w * w, m = {}; for (const k in pr) m[k] = mk(pr[k]);
      const lfs = Math.cos(ls * 0.6662) * 1.4 * la, rfs = Math.cos(ls * 0.6662 + Math.PI) * 1.4 * la;
      const hp0 = hp * Math.PI / 180;
      m.head.pitch = hp0; m.right_front_leg.pitch = lfs; m.left_front_leg.pitch = rfs;
      pbJ.call({ body: m.body, head: m.head, rightFrontLeg: m.right_front_leg, leftFrontLeg: m.left_front_leg, child: baby }, MH, MU, { age: 0, getWarningAnimationProgress: () => w }, ls, la, 0, hy, hp);
      const base = { head: { rx: hp0 }, right_front_leg: { rx: lfs }, left_front_leg: { rx: rfs }, body: { rx: 0 } };
      const pf = { body: ['rx', 'py'], head: ['rx', 'py', 'pz'], left_front_leg: ['rx', 'py', 'pz'], right_front_leg: ['rx', 'py', 'pz'] };
      for (const k in pr) {
        const d = ER.polarBearDelta(k, { rx: 0, ry: 0, rz: 0, ...base[k] }, p, baby, { rx: pr[k].rx, py: pr[k].py, pz: pr[k].pz });
        // engine deltas are relative to the rest; the base rx above is the absolute quadruped angle (rest rx is 0 for these)
        cmp(`polar_bear ${k} baby=${baby} w=${w}${tag}`, d, pr[k], m[k], pf[k]);
      }
    }
  }
  return asserts;
};
const n = run();
const base = fails.slice();
const o = ER.setupAnimDelta, oh = ER.hoglinDelta, op = ER.polarBearDelta; let breaks = 0;
const wrap = (label, kind, f) => {
  ER.setupAnimDelta = (...a) => { const r = o(...a); return a[6] === kind && r ? f(a[0], { ...r }) : r; };
  let bad; try { run(); bad = fails.length > 0; } catch (e) { bad = true; }
  ER.setupAnimDelta = o; run();
  if (bad) { breaks++; console.log('   ✓ break caught: ' + label); } else base.push('anti-vacuity: ' + label);
};
wrap('hoglin leg amplitude', 'hoglin', (nm, r) => nm === 'right_front_leg' ? { ...r, rx: r.rx * 1.1 } : r);
wrap('hoglin head pitch end', 'hoglin', (nm, r) => nm === 'head' ? { ...r, rx: r.rx - 0.05 } : r);
wrap('hoglin baby mane', 'hoglin', (nm, r) => nm === 'mane' ? { ...r, dpz: r.dpz + 1 } : r);
wrap('strider body roll', 'strider', (nm, r) => nm === 'body' ? { ...r, rz: r.rz * 1.2 } : r);
wrap('strider leg pivot', 'strider', (nm, r) => nm === 'left_leg' ? { ...r, dpy: r.dpy + 0.2 } : r);
wrap('strider bristle wobble', 'strider', (nm, r) => nm === 'right_top_bristle' ? { ...r, rz: r.rz + 0.02 } : r);
wrap('bee wing flap', 'bee', (nm, r) => nm === 'left_wing' ? { ...r, rz: r.rz * 1.1 } : r);
wrap('bee bone bob', 'bee', (nm, r) => nm === 'bone' ? { ...r, dpy: r.dpy * 1.2 } : r);
wrap('bee front legs', 'bee', (nm, r) => nm === 'front_legs' ? { ...r, rx: r.rx + 0.05 } : r);
ER.polarBearDelta = (n2, b, p, ba, rest) => { const r = op(n2, b, p, ba, rest); if (n2 === 'head') r.dpz += 1; return r; };
{ let bad; try { run(); bad = fails.length > 0; } catch (e) { bad = true; } ER.polarBearDelta = op; run(); if (bad) { breaks++; console.log('   ✓ break caught: polar bear head pivotZ'); } else base.push('anti-vacuity: polar head'); }
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose2check ================');
console.log(` assertions passed .. ${n}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 10 ? 1 : 0);
