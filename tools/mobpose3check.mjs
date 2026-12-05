#!/usr/bin/env node
// mobpose3check.mjs — #13229 batch 3: per-pose setAngles of Vex, Chicken, Elytra in 07j vs the Java body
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
  const vexJ = javaFn('VexEntityModel', 'method_17127('), chJ = javaFn('ChickenEntityModel', 'setAngles('), elJ = javaFn('ElytraEntityModel', 'method_17079(');
  for (const [ls, la, age, hy, hp] of GRID) {
    const tag = `[${ls},${la},${age},${hy},${hp}]`;
    // Vex: biped super call is stripped, so Java runs on rest + zero biped delta
    const vr = { right_arm: R(0, 0, 0, -5, 2, 0), left_arm: R(0, 0, 0, 5, 2, 0), right_leg: R(0, 0, 0, -1.9, 12, 0), left_leg: R(0, 0, 0, 1.9, 12, 0), right_wing: R(), left_wing: R() };
    for (const charging of [false, true]) for (const mainEmpty of [false, true]) for (const lh of [false, true]) {
      const m = {}; for (const k in vr) m[k] = mk(vr[k]);
      vexJ.call({ rightArm: m.right_arm, leftArm: m.left_arm, rightLeg: m.right_leg, leftLeg: m.left_leg, rightWing: m.right_wing, leftWing: m.left_wing }, MH, MU,
        { isCharging: () => charging, getMainHandStack: () => ({ isEmpty: () => mainEmpty }), getMainArm: () => (lh ? 1 : 0) }, ls, la, age, hy, hp);
      // Java compares against Arm.field_6183 (right); the stub is made to match by identity
      for (const k in vr) {
        const d = ER.vexDelta(k, { rx: 0, ry: 0, rz: 0 }, { charging, mainEmpty, leftHanded: lh }, age, vr[k]);
        cmp(`vex ${k} ch=${charging} empty=${mainEmpty} lh=${lh}${tag}`, d, vr[k], m[k], /wing/.test(k) ? ['rx', 'ry', 'rz', 'py', 'pz'] : /arm/.test(k) ? ['rx'] : k === 'right_leg' ? ['rx'] : ['rx']);
      }
    }
    // Chicken: f is the wing roll curve ($$3)
    const cr = { head: R(0, 0, 0, 0, 15, -4), beak: R(0, 0, 0, 0, 15, -4), red_thing: R(0, 0, 0, 0, 15, -4), right_leg: R(0, 0, 0, -2, 19, 1), left_leg: R(0, 0, 0, 1, 19, 1), right_wing: R(0, 0, 0, -4, 13, 0), left_wing: R(0, 0, 0, 4, 13, 0) };
    for (const roll of [0, 0.5, 1.7]) {
      const m = {}; for (const k in cr) m[k] = mk(cr[k]);
      chJ.call({ head: m.head, beak: m.beak, wattle: m.red_thing, rightLeg: m.right_leg, leftLeg: m.left_leg, rightWing: m.right_wing, leftWing: m.left_wing }, MH, MU, {}, ls, la, roll, hy, hp);
      for (const k in cr) cmp(`chicken ${k} roll=${roll}${tag}`, call(k, 'chicken', ls, la, hy, hp, age, { chickenWingRoll: roll, rest: cr[k] }), cr[k], m[k],
        /wing/.test(k) ? ['rz'] : /leg/.test(k) ? ['rx'] : ['rx', 'ry']);
    }
    // Elytra (AbstractClientPlayerEntity branch is a different type; test the non-player path)
    const er = { left_wing: R(0.2617994, 0, -0.2617994, 5, 0, 0), right_wing: R(0.2617994, 0, 0.2617994, -5, 0, 0) };
    for (const [fall, vel, sneak] of [[false, [0, 0, 0], false], [false, [0, 0, 0], true], [true, [0.1, -0.5, 0.2], false], [true, [0.3, 0.4, 0.1], false], [true, [0, -1, 0], false]]) {
      const m = {}; for (const k in er) m[k] = mk(er[k]);
      const [vx, vy, vz] = vel, len = Math.hypot(vx, vy, vz) || 1;
      elJ.call({ leftWing: m.left_wing, rightWing: m.right_wing }, MH, MU, { isFallFlying: () => fall, getVelocity: () => ({ x: vx, y: vy, z: vz, normalize: () => ({ y: vy / len }) }), isInSneakingPose: () => sneak }, ls, la, age, hy, hp);
      const e = { type: 'zombie', fallFlying: fall, vx, vy, vz, sneaking: sneak };
      const an = ER.elytraAnim(e, 1);
      for (const k in er) cmp(`elytra ${k} fall=${fall} v=${vel} sneak=${sneak}${tag}`, an.deltaFor(k), er[k], m[k], ['rx', 'ry', 'rz', 'py']);
    }
  }
  return asserts;
};
const n = run();
const base = fails.slice();
const o = ER.setupAnimDelta, ov = ER.vexDelta, oe = ER.elytraTarget; let breaks = 0;
const test = (label, install, restore) => {
  install(); let bad; try { run(); bad = fails.length > 0; } catch (e) { bad = true; }
  restore(); run();
  if (bad) { breaks++; console.log('   ✓ break caught: ' + label); } else base.push('anti-vacuity: ' + label);
};
const wrapS = (label, kind, f) => test(label, () => { ER.setupAnimDelta = (...a) => { const r = o(...a); return a[6] === kind && r ? f(a[0], { ...r }) : r; }; }, () => { ER.setupAnimDelta = o; });
const wrapV = (label, f) => test(label, () => { ER.vexDelta = (nm, d, v, a, r) => f(nm, { ...ov(nm, d, v, a, r) }); }, () => { ER.vexDelta = ov; });
const wrapE = (label, f) => test(label, () => { ER.elytraTarget = (e) => f(oe(e)); }, () => { ER.elytraTarget = oe; });
wrapS('chicken wing roll sign', 'chicken', (nm, r) => nm === 'left_wing' ? { ...r, rz: -r.rz } : r);
wrapS('chicken beak yaw', 'chicken', (nm, r) => nm === 'beak' ? { ...r, ry: r.ry * 1.1 } : r);
wrapS('chicken leg swing', 'chicken', (nm, r) => nm === 'left_leg' ? { ...r, rx: r.rx * 1.05 } : r);
wrapV('vex wing yaw wobble', (nm, r) => /wing/.test(nm) ? { ...r, ry: r.ry + 0.02 } : r);
wrapV('vex wing pivotZ', (nm, r) => nm === 'left_wing' ? { ...r, dpz: r.dpz + 1 } : r);
wrapV('vex right leg pitch', (nm, r) => nm === 'right_leg' ? { ...r, rx: r.rx + 0.05 } : r);
wrapV('vex arm charge pitch', (nm, r) => nm === 'right_arm' ? { ...r, rx: r.rx + 0.05 } : r);
wrapE('elytra sneak pitch', (t) => ({ ...t, pitch: t.py ? t.pitch + 0.05 : t.pitch }));
wrapE('elytra fall roll', (t) => ({ ...t, roll: t.roll * 1.02 }));
wrapE('elytra sneak pivotY', (t) => ({ ...t, py: t.py ? 2 : 0 }));
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose3check ================');
console.log(` assertions passed .. ${n}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 10 ? 1 : 0);
