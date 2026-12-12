#!/usr/bin/env node
// mobpose9check.mjs — #13229 batch 9: BipedEntityModel.setAngles (player model, empty arm poses) in 07j (ER.playerDelta) vs the Java body
// parsed out of .decomp and evaluated (never typed in): head/hat/body/arms/legs, sneaking, riding, fall flying, swimming/crawl lean.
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
const clean = (b) => b.replace(/MathHelper\./g, 'MH.').replace(/\(float\)\s*/g, '').replace(/\b(int|float|boolean|Arm)\s+(?=\$\$)/g, 'let ')
  .replace(/(\d)F\b/g, '$1').replace(/Arm\.field_6183/g, "'R'").replace(/Arm\.field_6182/g, "'L'").replace(/Hand\.field_5808/g, "'MAIN'")
  .replace(/BipedEntityModel\.ArmPose\.field_27434/g, "'SPYGLASS'");
const mk = (b, ...p) => new Function('MH', 'EMPTY', 'CP', ...p, clean(b));
const JA = mk(body(src, 'public void method_17087('), '$$0', '$$1', '$$2', '$$3', '$$4', '$$5');
const lerpAngle = mk(body(src, 'protected float lerpAngle('), '$$0', '$$1', '$$2');
const m2807 = mk(body(src, 'private float method_2807('), '$$0');
const swing = mk(body(swSrc, 'public static void swingArm('), '$$0', '$$1', '$$2');
const near = (a, c) => Math.abs(a - c) < 2e-3;
const fails = []; const rec = (ok, m) => { if (!ok) fails.push(m); };
const TSV = readFileSync(join(MCLITE_ROOT, 'tools/golden/models-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
const rest = TSV.filter((r) => r[0] === 'player').map((r) => ({ name: r[1], px: +r[10], py: +r[11], pz: +r[12], rx: +r[13], ry: +r[14], rz: +r[15] }));
const NAMES = ['head', 'hat', 'body', 'right_arm', 'left_arm', 'right_leg', 'left_leg'];
const part = (r) => ({ pitch: r.rx, yaw: r.ry, roll: r.rz, pivotX: r.px, pivotY: r.py, pivotZ: r.pz });
const EMPTY = { isTwoHanded: () => false };
const GRID = [[0, 0, 0, 0, 0], [0.7, 0.4, 13.3, 25, -17], [3.1, 1, 47.9, -60, 40], [12, 0.2, 200.5, 170, 80], [20.3, 0.5, 7.7, -10, 5], [25.5, 0.8, 1.5, 33, 12], [15, 0.6, 3, 0, 0], [23, 1, 9, 5, -30]];
let asserts = 0;
const run = () => {
  fails.length = 0; asserts = 0;
  for (const [ls, amt, age, hy, hp] of GRID) for (const sn of [false, true]) for (const riding of [false, true]) for (const lp of [0, 0.4, 1]) for (const fly of [false, true]) for (const swim of [false, true]) for (const use of [false, true]) {
    if (fly && (swim || lp)) continue;
    const v2 = fly ? 0.5 : 0.03;
    const P = {}; for (const n of NAMES) P[n] = part(rest.find((r) => r.name === n));
    const mdl = { head: P.head, body: P.body, rightArm: P.right_arm, leftArm: P.left_arm, rightLeg: P.right_leg, leftLeg: P.left_leg, riding, sneaking: sn, leaningPitch: lp, handSwingProgress: 0, rightArmPose: EMPTY, leftArmPose: EMPTY,
      positionRightArm() {}, positionLeftArm() {}, animateArms() {}, getPreferredArm: () => 'R',
      lerpAngle: (a, b, c) => lerpAngle.call(mdl, MH, EMPTY, null, a, b, c), method_2807: (x) => m2807.call(mdl, MH, EMPTY, null, x) };
    mdl.hat = P.hat = { ...P.hat, copyTransform(o) { Object.assign(this, { pitch: o.pitch, yaw: o.yaw, roll: o.roll, pivotX: o.pivotX, pivotY: o.pivotY, pivotZ: o.pivotZ }); } };
       // 07j ponytail: lerped-from pitch is the model default 0
    const ent = { getRoll: () => fly ? 5 : 0, isInSwimmingPose: () => swim, getVelocity: () => ({ lengthSquared: () => v2 }), getMainArm: () => 'R', isUsingItem: () => use, getActiveHand: () => 'MAIN', getPreferredArm: () => 'R' };
    const CP = { swingArm: (p, t, s) => swing.call(null, MH, EMPTY, CP, p, t, s) };
    // CrossbowPosing.swingArm is a static call inside the body: route to the evaluated Java
    const f = new Function('MH', 'EMPTY', 'CrossbowPosing', '$$0', '$$1', '$$2', '$$3', '$$4', '$$5', clean(body(src, 'public void method_17087(')));
    f.call(mdl, MH, EMPTY, CP, ent, ls, amt, age, hy, hp);
    for (const n of NAMES) {
      const r = rest.find((x) => x.name === n), m = P[n];
      const d = ER.playerDelta(n, ls, amt, hy, hp, riding, { lp, sneaking: sn, swimPose: swim, flying: fly, v2, usingItem: use, armPose: null }, r, age);
      for (const [k, v] of [['pitch', r.rx + d.rx], ['yaw', r.ry + d.ry], ['roll', r.rz + d.rz], ['pivotX', r.px + d.dpx], ['pivotY', r.py + d.dpy], ['pivotZ', r.pz + d.dpz]]) {
        asserts++; rec(near(v, m[k]), `[ls=${ls},amt=${amt},sn=${sn},ride=${riding},lp=${lp},fly=${fly},swim=${swim},use=${use}] ${n}.${k}: engine ${v} java ${m[k]}`);
      }
    }
  }
  return asserts;
};
void JA;
const n = run();
const base = fails.slice();
const o = ER.playerDelta; let breaks = 0;
const test = (label, f) => {
  ER.playerDelta = (...a) => { const r = o(...a); return r && f(a[0], { rx: 0, ry: 0, rz: 0, dpx: 0, dpy: 0, dpz: 0, ...r }); };
  let bad; try { run(); bad = fails.length > 0; } catch (e) { bad = true; }
  ER.playerDelta = o; run();
  if (bad) { breaks++; console.log('   ✓ break caught: ' + label); } else base.push('anti-vacuity: ' + label);
};
test('head yaw', (nm, r) => nm === 'head' ? { ...r, ry: r.ry * 1.1 + 0.01 } : r);
test('head pitch', (nm, r) => nm === 'head' ? { ...r, rx: r.rx + 0.03 } : r);
test('hat not copied', (nm, r) => nm === 'hat' ? { ...r, ry: r.ry + 0.05 } : r);
test('sneak body pitch', (nm, r) => nm === 'body' ? { ...r, rx: r.rx * 0.9 } : r);
test('sneak body pivot', (nm, r) => nm === 'body' ? { ...r, dpy: r.dpy + 0.3 } : r);
test('arm swing', (nm, r) => nm === 'right_arm' ? { ...r, rx: r.rx + 0.03 } : r);
test('left arm roll bob', (nm, r) => nm === 'left_arm' ? { ...r, rz: r.rz * 1.1 + 0.01 } : r);
test('arm pivot', (nm, r) => nm === 'left_arm' ? { ...r, dpy: r.dpy + 0.2 } : r);
test('arm yaw (crawl)', (nm, r) => nm === 'right_arm' ? { ...r, ry: r.ry * 0.9 + 0.01 } : r);
test('right leg swing', (nm, r) => nm === 'right_leg' ? { ...r, rx: r.rx * 1.05 } : r);
test('left leg swing', (nm, r) => nm === 'left_leg' ? { ...r, rx: r.rx + 0.03 } : r);
test('riding leg splay', (nm, r) => /leg/.test(nm) ? { ...r, ry: r.ry + 0.02 } : r);
test('leg pivot z', (nm, r) => nm === 'left_leg' ? { ...r, dpz: r.dpz + 0.2 } : r);
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose9check ================');
console.log(` assertions passed .. ${n}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 10 ? 1 : 0);
