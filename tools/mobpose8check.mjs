#!/usr/bin/env node
// mobpose8check.mjs — #13229 batch 8: per-pose code of BoatEntityModel (paddle angles + BoatEntity.interpolatePaddlePhase) and
// ArmorStandArmorEntityModel/ArmorStandEntityModel (pose triples, sticks, base plate) in 07j vs the Java bodies parsed out of
// .decomp and evaluated (never typed in).
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const M = loadEngine({ extra: ['02g_items.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07v_spell.js', '07zzl_shulkerdraw.js', '07zzt_armorstand.js', '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js'], dom: false });
initRegistry(M);
const ER = M.EntityRender;
const DEC = join(MCLITE_ROOT, '.decomp/net/minecraft');
const MH = { sin: Math.sin, cos: Math.cos, abs: Math.abs, clampedLerp: (a, b, t) => t < 0 ? a : t > 1 ? b : a + (b - a) * t,
  lerpAngleDegrees: (t, a, b) => { let d = (b - a) % 360; if (d >= 180) d -= 360; if (d < -180) d += 360; return a + t * d; } };
function body(file, start) {
  const src = readFileSync(join(DEC, file), 'utf8');
  const i = src.indexOf(start);
  if (i < 0) throw new Error('no ' + start + ' in ' + file);
  const b = src.slice(src.indexOf('{', i)); let d = 0, e = 0;
  for (; e < b.length; e++) { if (b[e] === '{') d++; else if (b[e] === '}' && --d === 0) break; }
  return b.slice(1, e);
}
const clean = (b) => b.replace(/MathHelper\./g, 'MH.').replace(/\(float\)\s*/g, '').replace(/\b(int|float|boolean)\s+(?=\$\$)/g, 'let ')
  .replace(/(\d)F\b/g, '$1').replace(/\bMath\.PI\b/g, 'Math.PI').replace(/super\.\w+\([^;]*\);/g, '');
const near = (a, c) => Math.abs(a - c) < 2e-3;
const fails = []; const rec = (ok, m) => { if (!ok) fails.push(m); };
let asserts = 0;
const P = (o = {}) => ({ pitch: 0, yaw: 0, roll: 0, ...o });

const run = () => {
  fails.length = 0; asserts = 0;
  // ---- Boat: setPaddleAngle(boat, i, part, phase-arg) + interpolatePaddlePhase
  const jPaddle = new Function('MH', '$$0', '$$1', '$$2', '$$3', clean(body('client/render/entity/model/BoatEntityModel.java', 'static void setPaddleAngle(')).replace(/\$\$0\.interpolatePaddlePhase\(/g, () => '$$0.ipp('));
  const jIpp = new Function('MH', '$$0', '$$1', clean(body('entity/vehicle/BoatEntity.java', 'float interpolatePaddlePhase(')).replace(/this\.isPaddleMoving\(\$\$0\)/g, () => 'this.moving[$$0]').replace(/this\.paddlePhases/g, 'this.ph'));
  for (const partial of [0, 0.3, 0.75, 1]) for (const ph of [[0, 0], [1.3, 2.9], [-4.4, 7.7], [20.5, 0.4]]) for (const mv of [[true, true], [true, false], [false, true], [false, false]]) {
    const boat = { paddlePhases: ph, paddleMoving: mv };
    const jb = { moving: mv, ph, ipp(i, p) { return jIpp.call(this, MH, i, p); } };
    const an = ER.boatAnimOf(boat, partial);
    for (const [i, name, rest] of [[0, 'left_paddle', 0], [1, 'right_paddle', Math.PI]]) {
      const part = P(); jPaddle.call(null, MH, jb, i, part, partial);
      const d = an.deltaFor(name);
      asserts += 2;
      rec(near(d.rx, part.pitch), `boat[${partial},${ph},${mv}] ${name}.pitch: engine ${d.rx} java ${part.pitch}`);
      rec(near(d.ry + rest, part.yaw), `boat[${partial},${ph},${mv}] ${name}.yaw: engine ${d.ry + rest} java ${part.yaw}`);
    }
  }
  // ---- Armor stand: pose triples -> radians; hat copies head; body sticks copy body; base plate yaw = -lerpAngleDegrees(prevYaw, yaw)
  const jArmor = new Function('MH', '$$0', '$$1', '$$2', '$$3', '$$4', '$$5', clean(body('client/render/entity/model/ArmorStandArmorEntityModel.java', 'method_17066(')).replace(/this\.hat\.copyTransform\(this\.head\);/, 'this.hat.pitch=this.head.pitch;this.hat.yaw=this.head.yaw;this.hat.roll=this.head.roll;'));
  const jStand = new Function('MH', '$$0', '$$1', '$$2', '$$3', '$$4', '$$5', clean(body('client/render/entity/model/ArmorStandEntityModel.java', 'method_17066(')));
  const jPlate = new Function('MH', '$$0', '$$1', '$$2', '$$3', clean(body('client/render/entity/model/ArmorStandEntityModel.java', 'method_24223(')));
  const poses = [{}, { Head: [10, 20, 30], Body: [-15, 45, 5], LeftArm: [-100, 7, -3], RightArm: [33, -80, 12], LeftLeg: [-1, -2, -3], RightLeg: [60, 61, 62] },
    { Head: [-90, 179, -20], Body: [0, -170, 90], LeftArm: [180, 0, 0], RightArm: [0, 0, 180], LeftLeg: [15, 0, 0], RightLeg: [-15, 0, 0] }];
  for (const asPose of poses) for (const [yo, y, partial] of [[0, 0, 0], [10, 50, 0.5], [170, -170, 0.25], [-30, 200, 1]]) {
    const e = { type: 'armor_stand', asPose, yaw: y * Math.PI / 180, yawO: yo * Math.PI / 180, maxHealth: 20 };
    const mk = () => Object.fromEntries(['head', 'hat', 'body', 'left_arm', 'right_arm', 'left_leg', 'right_leg', 'right_body_stick', 'left_body_stick', 'shoulder_stick', 'base_plate'].map((n) => [n, P()]));
    const m = mk();
    const A = (k) => ({ getPitch: () => (asPose[k] || ENG_DEF[k])[0], getYaw: () => (asPose[k] || ENG_DEF[k])[1], getRoll: () => (asPose[k] || ENG_DEF[k])[2] });
    const ent = { getHeadRotation: () => A('Head'), getBodyRotation: () => A('Body'), getLeftArmRotation: () => A('LeftArm'), getRightArmRotation: () => A('RightArm'),
      getLeftLegRotation: () => A('LeftLeg'), getRightLegRotation: () => A('RightLeg'), shouldShowArms: () => true, shouldHideBasePlate: () => false, prevYaw: yo, getYaw: () => y };
    const self = { head: m.head, hat: m.hat, body: m.body, leftArm: m.left_arm, rightArm: m.right_arm, leftLeg: m.left_leg, rightLeg: m.right_leg,
      rightBodyStick: m.right_body_stick, leftBodyStick: m.left_body_stick, shoulderStick: m.shoulder_stick, basePlate: m.base_plate };
    jArmor.call(self, MH, ent, 0, 0, 0, 0, 0); jStand.call(self, MH, ent, 0, 0, 0, 0, 0); jPlate.call(self, MH, ent, 0, 0, partial);
    const an = ER.animOf(e, partial);
    for (const n of Object.keys(m)) {
      const d = an.deltaFor(n); if (!d) { asserts++; rec(false, `armor_stand ${n}: no engine delta`); continue; }
      for (const [k, kk] of [['rx', 'pitch'], ['ry', 'yaw'], ['rz', 'roll']]) { asserts++; rec(near(d[k], m[n][kk]), `armor_stand[${JSON.stringify(asPose).slice(0, 30)},yaw ${yo}->${y},p=${partial}] ${n}.${kk}: engine ${d[k]} java ${m[n][kk]}`); }
    }
  }
  return asserts;
};
const ENG_DEF = M.ArmorStand.DEFAULT_POSE;
const n = run();
const base = fails.slice();
let breaks = 0;
const test = (label, install, restore) => {
  install(); let bad; try { run(); bad = fails.length > 0; } catch (e) { bad = true; }
  restore(); run();
  if (bad) { breaks++; console.log('   ✓ break caught: ' + label); } else base.push('anti-vacuity: ' + label);
};
const o = ER.boatPaddleAngles, oa = ER.animOf, ob = ER.boatPaddlePhase;
const wrapB = (label, f) => test(label, () => { ER.boatPaddleAngles = (p, i) => f(o(p, i), i); }, () => { ER.boatPaddleAngles = o; });
wrapB('paddle pitch', (r) => ({ ...r, pitch: r.pitch * 1.1 }));
wrapB('paddle yaw', (r) => ({ ...r, yaw: r.yaw + 0.03 }));
wrapB('right paddle mirror', (r, i) => i === 1 ? { ...r, yaw: -r.yaw } : r);
test('paddle phase offset', () => { ER.boatPaddlePhase = (e, i, p) => ob(e, i, p) + 0.05; }, () => { ER.boatPaddlePhase = ob; });
test('paddle not-moving phase', () => { ER.boatPaddlePhase = (e, i, p) => e.paddleMoving && e.paddleMoving[i] ? ob(e, i, p) : 0.3; }, () => { ER.boatPaddlePhase = ob; });
const wrapA = (label, f) => test(label, () => { ER.animOf = (e, p) => { const a = oa(e, p); if (!a || !a.deltaFor || e.type !== 'armor_stand') return a; const d = a.deltaFor; return { ...a, deltaFor: (n) => { const r = d(n); return r && f(n, r); } }; }; }, () => { ER.animOf = oa; });
wrapA('stand head pitch', (n, r) => n === 'head' ? { ...r, rx: r.rx * 1.1 } : r);
wrapA('stand hat not copying head', (n, r) => n === 'hat' ? { ...r, ry: 0 } : r);
wrapA('stand arm roll', (n, r) => n === 'left_arm' ? { ...r, rz: r.rz + 0.05 } : r);
wrapA('stand stick yaw', (n, r) => n === 'shoulder_stick' ? { ...r, ry: r.ry + 0.05 } : r);
wrapA('stand base plate sign', (n, r) => n === 'base_plate' ? { ...r, ry: -r.ry } : r);
wrapA('stand leg swap', (n, r) => n === 'right_leg' ? { ...r, rx: r.rx + 0.04 } : r);
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose8check ================');
console.log(` assertions passed .. ${n}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 10 ? 1 : 0);
