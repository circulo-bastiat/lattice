#!/usr/bin/env node
// mobpose10check.mjs — #13229 batch 10: SkeletonEntityModel melee arms (ER.skeletonMeleeArmDelta, incl. BipedEntityModel.animateArms pivots) and
// DrownedEntityModel leaning block (ER.drownedLeanDelta) in 07j vs the Java bodies parsed out of .decomp and evaluated (never typed in).
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const M = loadEngine({ extra: ['02g_items.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07v_spell.js', '07zzl_shulkerdraw.js', '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js'], dom: false });
initRegistry(M);
const ER = M.EntityRender;
const DIR = join(MCLITE_ROOT, '.decomp/net/minecraft/client/render/entity/model');
const MH = { sin: Math.sin, cos: Math.cos, abs: Math.abs, lerp: (t, a, b) => a + t * (b - a) };
const src = readFileSync(join(DIR, 'BipedEntityModel.java'), 'utf8');
const swSrc = readFileSync(join(DIR, 'CrossbowPosing.java'), 'utf8');
function body(s, start) {
  const i = s.indexOf(start);
  if (i < 0) throw new Error('no ' + start);
  let b = s.slice(s.indexOf('{', i)); let d = 0, e = 0;
  for (; e < b.length; e++) { if (b[e] === '{') d++; else if (b[e] === '}' && --d === 0) break; }
  return b.slice(1, e);
}
const clean = (b) => b.replace(/MathHelper\./g, 'MH.').replace(/\(float\)\s*/g, '').replace(/\b(int|float|boolean|Arm|ModelPart|ItemStack)\s+(?=\$\$)/g, 'let ')
  .replace(/(\d)F\b/g, '$1').replace(/Arm\.field_6183/g, "'R'").replace(/Arm\.field_6182/g, "'L'").replace(/Hand\.field_5808/g, "'MAIN'")
  .replace(/BipedEntityModel\.ArmPose\.field_27434/g, "'SPYGLASS'");
const mk = (b, ...p) => new Function('MH', 'EMPTY', 'CP', ...p, clean(b));
const DR = readFileSync(join(DIR, 'DrownedEntityModel.java'), 'utf8'), SK = readFileSync(join(DIR, 'SkeletonEntityModel.java'), 'utf8');
const stripSuper = (b) => b.replace(/super\.\w+\([^;]*\);/g, '').replace(/BipedEntityModel\.ArmPose\.field_3407/g, "'THROW'");
const sqrt = Math.sqrt;
const cleanM = (b) => clean(b).replace(/MathHelper\.sqrt|MH\.sqrt/g, 'Math.sqrt');
const mkM = (b, ...p) => new Function('MH', 'EMPTY', 'CrossbowPosing', ...p, cleanM(b));
const swingArms = body(swSrc, 'public static void swingArms(');
const swArmsF = new Function('MH', 'swingArm', '$$0', '$$1', '$$2', clean(swingArms));
const near = (a, c) => Math.abs(a - c) < 2e-3;
const fails = []; const rec = (ok, m) => { if (!ok) fails.push(m); };
const TSV = readFileSync(join(MCLITE_ROOT, 'tools/golden/models-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
const rowsOf = (layer) => TSV.filter((r) => r[0] === layer).map((r) => ({ name: r[1], px: +r[10], py: +r[11], pz: +r[12], rx: +r[13], ry: +r[14], rz: +r[15] }));
const NAMES = ['head', 'hat', 'body', 'right_arm', 'left_arm', 'right_leg', 'left_leg'];
const part = (r) => ({ pitch: r.rx, yaw: r.ry, roll: r.rz, pivotX: r.px, pivotY: r.py, pivotZ: r.pz });
const EMPTY = { isTwoHanded: () => false };
const GRID = [[0, 0, 0, 0, 0], [0.7, 0.4, 13.3, 25, -17], [3.1, 1, 47.9, -60, 40], [12, 0.2, 200.5, 170, 80], [20.3, 0.5, 7.7, -10, 5], [25.5, 0.8, 1.5, 33, 12]];
const bodyF = body(src, 'public void method_17087(');
const bipedF = new Function('MH', 'EMPTY', 'CrossbowPosing', '$$0', '$$1', '$$2', '$$3', '$$4', '$$5', cleanM(bodyF));
const skF = new Function('MH', 'EMPTY', 'CrossbowPosing', '$$0', '$$1', '$$2', '$$3', '$$4', '$$5', cleanM(stripSuper(body(SK, 'public void method_19690('))).replace('ItemStack $$6', 'let $$6').replace('$$0.getMainHandStack()', '{ isEmpty: () => true, isOf: () => false }').replace('Items.field_8102', 'null'));
const drF = new Function('MH', 'EMPTY', '$$0', '$$1', '$$2', '$$3', '$$4', '$$5', cleanM(stripSuper(body(DR, 'public void method_17134('))));
const lerpAngle = mkM(body(src, 'protected float lerpAngle('), '$$0', '$$1', '$$2');
const m2807 = mkM(body(src, 'private float method_2807('), '$$0');
const animArms = mkM(body(src, 'protected void animateArms('), '$$0', '$$1');
const swing = mkM(body(swSrc, 'public static void swingArm('), '$$0', '$$1', '$$2');
const buildModel = (layer, lp, hsp, riding, sn) => {
  const rest = rowsOf(layer); const P = {}; for (const n of NAMES) P[n] = part(rest.find((r) => r.name === n));
  const mdl = { head: P.head, body: P.body, hat: null, rightArm: P.right_arm, leftArm: P.left_arm, rightLeg: P.right_leg, leftLeg: P.left_leg, riding, sneaking: sn, leaningPitch: lp,
    handSwingProgress: hsp, rightArmPose: EMPTY, leftArmPose: EMPTY, positionRightArm() {}, positionLeftArm() {}, getPreferredArm: () => 'R', getArm: (a) => a === 'R' ? P.right_arm : P.left_arm,
    lerpAngle: (a, b, c) => lerpAngle.call(mdl, MH, EMPTY, null, a, b, c), method_2807: (x) => m2807.call(mdl, MH, EMPTY, null, x) };
  mdl.animateArms = (e, t) => animArms.call(mdl, MH, EMPTY, null, e, t);
  mdl.hat = P.hat = { ...P.hat, copyTransform(o) { Object.assign(this, { pitch: o.pitch, yaw: o.yaw, roll: o.roll, pivotX: o.pivotX, pivotY: o.pivotY, pivotZ: o.pivotZ }); } };
  return { mdl, P, rest };
};
const CP = { swingArm: (p, t, s) => swing.call(null, MH, EMPTY, CP, p, t, s), swingArms: (a, b, t) => { CP.swingArm(a, t, 1); CP.swingArm(b, t, -1); } };
let asserts = 0;
const cmp = (tag, n, r, m, d) => {
  for (const [k, v] of [['pitch', r.rx + d.rx], ['yaw', r.ry + d.ry], ['roll', r.rz + d.rz], ['pivotX', r.px + (d.dpx || 0)], ['pivotY', r.py + (d.dpy || 0)], ['pivotZ', r.pz + (d.dpz || 0)]]) {
    asserts++; rec(near(v, m[k]), `${tag} ${n}.${k}: engine ${v} java ${m[k]}`);
  }
};
const run = () => {
  fails.length = 0; asserts = 0;
  for (const [ls, amt, age, hy, hp] of GRID) {
    // Skeleton: standing, melee swing (isAttacking, no bow)
    for (const hsp of [0, 0.3, 0.75]) for (const sn of [false]) {
      const { mdl, P, rest } = buildModel('skeleton', 0, hsp, false, sn);
      const ent = { getRoll: () => 0, isInSwimmingPose: () => false, getVelocity: () => ({ lengthSquared: () => 0 }), getMainArm: () => 'R', isUsingItem: () => false, getActiveHand: () => 'MAIN', getPreferredArm: () => 'R', isAttacking: () => true };
      bipedF.call(mdl, MH, EMPTY, CP, ent, ls, amt, age, hy, hp);
      skF.call(mdl, MH, EMPTY, CP, ent, ls, amt, age, hy, hp);
      for (const n of ['right_arm', 'left_arm']) {
        const r = rest.find((x) => x.name === n);
        const base = ER.setupAnimDeltaCore(n, ls, amt, hy, hp, false, 'skeleton', { rest: r, ageInTicks: age, attackTime: hsp });
        const d = ER.skeletonMeleeArmDelta(n, { attackTime: hsp, ageInTicks: age, rest: r }, base || { dpy: sn ? 3.2 : 0 });
        cmp(`skeleton[ls=${ls},hsp=${hsp},sn=${sn}]`, n, r, P[n], sn ? { ...d, dpy: 0 } : d);
        void d;
      }
    }
    // Drowned: Biped.setAngles with leaningPitch, then the drowned lean block
    for (const lp of [0.25, 0.6, 1]) for (const swim of [false, true]) {
      const { mdl, P, rest } = buildModel('drowned', lp, 0, false, false);
      const ent = { getRoll: () => 0, isInSwimmingPose: () => swim, getVelocity: () => ({ lengthSquared: () => 0 }), getMainArm: () => 'R', isUsingItem: () => false, getActiveHand: () => 'MAIN', getPreferredArm: () => 'R' };
      bipedF.call(mdl, MH, EMPTY, CP, ent, ls, amt, age, hy, hp);
      const ma = body(readFileSync(join(DIR, 'CrossbowPosing.java'), 'utf8'), 'public static void meleeAttack(');
      new Function('MH', 'swingArms', '$$0', '$$1', '$$2', '$$3', '$$4', cleanM(ma))(MH, CP.swingArms, mdl.leftArm, mdl.rightArm, false, 0, age);   // AbstractZombieModel: Java meleeAttack overwrites the arms
      const P2 = {}; for (const n of NAMES) P2[n] = { ...P[n] };
      drF.call(mdl, MH, EMPTY, ent, ls, amt, age, hy, hp);
      for (const n of NAMES) {
        const r = rest.find((x) => x.name === n);
        const base = /arm/.test(n) ? { rx: P2[n].pitch - r.rx, ry: P2[n].yaw - r.ry, rz: P2[n].roll - r.rz, dpx: P2[n].pivotX - r.px, dpy: P2[n].pivotY - r.py, dpz: P2[n].pivotZ - r.pz }
          : ER.setupAnimDeltaCore(n, ls, amt, hy, hp, false, 'drowned', { rest: r, ageInTicks: age, biped: true });
        const d = ER.drownedLeanDelta(n, base, ls, hp, { drownedLp: lp, drownedSwim: swim, rest: r, ageInTicks: age });
        cmp(`drowned[ls=${ls},lp=${lp},swim=${swim}]`, n, r, P[n], d);
      }
    }
  }
  return asserts;
};
const n = run();
const base = fails.slice();
const o1 = ER.skeletonMeleeArmDelta, o2 = ER.drownedLeanDelta; let breaks = 0;
const test = (label, key, f) => {
  const o = key === 's' ? o1 : o2;
  const w = (...a) => { const r = o(...a); return r && f(a[0], { rx: 0, ry: 0, rz: 0, dpx: 0, dpy: 0, dpz: 0, ...r }); };
  if (key === 's') ER.skeletonMeleeArmDelta = w; else ER.drownedLeanDelta = w;
  let bad; try { run(); bad = fails.length > 0; } catch (e) { bad = true; }
  ER.skeletonMeleeArmDelta = o1; ER.drownedLeanDelta = o2; run();
  if (bad) { breaks++; console.log('   ✓ break caught: ' + label); } else base.push('anti-vacuity: ' + label);
};
test('skel arm pitch', 's', (nm, r) => ({ ...r, rx: r.rx + 0.03 }));
test('skel right yaw', 's', (nm, r) => nm === 'right_arm' ? { ...r, ry: r.ry * 1.1 + 0.01 } : r);
test('skel left yaw', 's', (nm, r) => nm === 'left_arm' ? { ...r, ry: r.ry * 0.9 - 0.01 } : r);
test('skel roll bob', 's', (nm, r) => ({ ...r, rz: r.rz * 1.1 + 0.01 }));
test('skel swing pivot x', 's', (nm, r) => ({ ...r, dpx: r.dpx + 0.2 }));
test('skel swing pivot z', 's', (nm, r) => ({ ...r, dpz: r.dpz + 0.2 }));
test('drowned arm pitch', 'd', (nm, r) => /arm/.test(nm) ? { ...r, rx: r.rx + 0.03 } : r);
test('drowned arm roll', 'd', (nm, r) => /arm/.test(nm) ? { ...r, rz: r.rz + 0.02 } : r);
test('drowned right leg bob', 'd', (nm, r) => nm === 'right_leg' ? { ...r, rx: r.rx * 1.05 + 0.01 } : r);
test('drowned left leg bob', 'd', (nm, r) => nm === 'left_leg' ? { ...r, rx: r.rx + 0.03 } : r);
test('drowned head pitch zero', 'd', (nm, r) => nm === 'head' ? { ...r, rx: r.rx + 0.05 } : r);
test('drowned hat lerp', 'd', (nm, r) => nm === 'hat' ? { ...r, rx: r.rx + 0.05 } : r);
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose10check ================');
console.log(` assertions passed .. ${n}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 10 ? 1 : 0);
