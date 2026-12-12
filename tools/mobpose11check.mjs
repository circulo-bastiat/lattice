#!/usr/bin/env node
// mobpose11check.mjs — #13229 batch 11: AxolotlEntityModel.method_33293 (five poses + angle cache) in 07j (ER.axolotlPose) vs the Java bodies
// parsed out of .decomp and evaluated (never typed in). Two frames per case so the cached-angle path (getModelAngles) is exercised.
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const M = loadEngine({ extra: ['02g_items.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07v_spell.js', '07zzl_shulkerdraw.js', '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js'], dom: false });
initRegistry(M);
const ER = M.EntityRender;
const DIR = join(MCLITE_ROOT, '.decomp/net/minecraft');
const src = readFileSync(join(DIR, 'client/render/entity/model/AxolotlEntityModel.java'), 'utf8');
const mhSrc = readFileSync(join(DIR, 'util/math/MathHelper.java'), 'utf8');
function body(s, start) {
  const i = s.indexOf(start);
  if (i < 0) throw new Error('no ' + start);
  let b = s.slice(s.indexOf('{', i)); let d = 0, e = 0;
  for (; e < b.length; e++) { if (b[e] === '{') d++; else if (b[e] === '}' && --d === 0) break; }
  return b.slice(1, e);
}
const clean = (b) => b.replace(/MathHelper\./g, 'MH.').replace(/\(float\)\s*/g, '').replace(/\b(int|float|boolean|Map<String, Vec3f>|Vec3f)\s+(?=\$\$)/g, 'let ').replace(/(\d)F\b/g, '$1');
const P6 = ['$$0', '$$1', '$$2', '$$3', '$$4', '$$5'];
const MH = { sin: Math.sin, cos: Math.cos };
MH.wrapDegrees = new Function('$$0', clean(body(mhSrc, 'public static float wrapDegrees(float $$0)')));
MH.subtractAngles = (a, b) => 0;
const lerpSrc = clean(body(mhSrc, 'public static float lerpAngleDegrees(float $$0, float $$1, float $$2)')).replace(/\bwrapDegrees/g, 'MH.wrapDegrees');
MH.lerpAngleDegrees = (a, b, c) => new Function('MH', '$$0', '$$1', '$$2', lerpSrc)(MH, a, b, c);
const fn = (sig) => new Function('MH', ...(sig.match(/\$\$\d/g) || []), clean(body(src, sig)));
const F = {};
for (const n of ['setStandingOnGroundAngles(float $$0, float $$1)', 'setMovingOnGroundAngles(float $$0, float $$1)', 'setStandingInWaterAngles(float $$0)', 'setMovingInWaterAngles(float $$0, float $$1)', 'setPlayingDeadAngles(float $$0)', 'copyLegAngles()', 'updateAnglesCache(T $$0)', 'resetAngles(T $$0, float $$1, float $$2)'])
  F[n.split('(')[0]] = fn('void ' + n);
const lerp2 = fn('private float lerpAngleDegrees(float $$0, float $$1) {'), lerp3 = fn('private float lerpAngleDegrees(float $$0, float $$1, float $$2) {');
const set4 = fn('private void setAngles(ModelPart $$0, float $$1, float $$2, float $$3)'), set2 = fn('private void setAngles(ModelPart $$0, Vec3f $$1)');
const PARTS = ['body', 'head', 'rightHindLeg', 'leftHindLeg', 'rightFrontLeg', 'leftFrontLeg', 'tail', 'topGills', 'leftGills', 'rightGills'];
const KEY = { body: 'body', head: 'head', rightHindLeg: 'right_hind_leg', leftHindLeg: 'left_hind_leg', rightFrontLeg: 'right_front_leg', leftFrontLeg: 'left_front_leg', tail: 'tail', topGills: 'top_gills', leftGills: 'left_gills', rightGills: 'right_gills' };
const mkPart = () => ({ pitch: 0, yaw: 0, roll: 0, pivotX: 0, pivotY: 0, pivotZ: 0, setAngles(x, y, z) { this.pitch = x; this.yaw = y; this.roll = z; } });
const near = (a, c) => Math.abs(a - c) < 2e-3;
const fails = []; let asserts = 0;
const GRID = [[0, 0, 0], [13.3, 25, -17], [47.9, -60, 40], [200.5, 170, 80], [7.7, -10, 5], [301.1, 179, -89]];
const STATES = [['dead', { dead: true }], ['waterMoving', { water: true, moving: true }], ['waterStill', { water: true }], ['groundMoving', { ground: true, moving: true }],
  ['groundStill', { ground: true }], ['air', {}]];
const makeModel = (mapRef) => {
  const m = {}; for (const p of PARTS) m[p] = mkPart();
  const entity = { isPlayingDead: () => false, getModelAngles: () => mapRef };
  const bind = (f) => (...a) => f.call(m, MH, ...a);
  m.lerpAngleDegrees = (...a) => (a.length === 2 ? lerp2 : lerp3).call(m, MH, ...a);
  m.setAngles = (p, ...a) => { if (a.length === 3) set4.call(m, MH, p, ...a); else set2.call(m, MH, p, a[0]); };
  for (const k of ['setStandingOnGroundAngles', 'setMovingOnGroundAngles', 'setStandingInWaterAngles', 'setMovingInWaterAngles', 'setPlayingDeadAngles', 'copyLegAngles', 'updateAnglesCache', 'resetAngles']) m[k] = bind(F[k]);
  m.getAngles = (p) => ({ x: p.pitch, y: p.yaw, z: p.roll, getX() { return this.x; }, getY() { return this.y; }, getZ() { return this.z; } });
  return { m, entity };
};
// Java method_33293 with the entity-side branch tests replaced by the state flags (the 07j wrapper owns those: moving/ground/water)
const javaFrame = (mapRef, st, age, yaw, pitch) => {
  const { m, entity } = makeModel(mapRef);
  const map = { isEmpty: () => Object.keys(mapRef).length === 0, get: (k) => mapRef[k], put: (k, v) => { mapRef[k] = v; } };
  entity.getModelAngles = () => map;
  m.resetAngles(entity, yaw, pitch);
  if (st.dead) { m.setPlayingDeadAngles(yaw); m.updateAnglesCache(entity); }
  else if (st.water) { if (st.moving) m.setMovingInWaterAngles(age, pitch); else m.setStandingInWaterAngles(age); m.updateAnglesCache(entity); }
  else { if (st.ground) { if (st.moving) m.setMovingOnGroundAngles(age, yaw); else m.setStandingOnGroundAngles(age, yaw); } m.updateAnglesCache(entity); }
  return m;
};
const run = () => {
  for (const [sn, st] of STATES) for (const [sn2, st2] of STATES) for (const [age, yaw, pitch] of GRID) {
    // frame 1 in state `st` from an empty cache, frame 2 in state `st2` from the cache frame 1 left
    const jmap = {}; let prev = null; let tag = `${sn}>${sn2}[age=${age},yaw=${yaw},pitch=${pitch}]`;
    for (const [s, k] of [[st, 1], [st2, 2]]) {
      const jm = javaFrame(jmap, s, age + (k - 1) * 3.7, yaw, pitch);
      const r = ER.axolotlPose(prev, s, age + (k - 1) * 3.7, yaw, pitch);
      for (const p of PARTS) for (const [ax, jf] of [['rx', 'pitch'], ['ry', 'yaw'], ['rz', 'roll']]) {
        asserts++;
        if (!near(r.pose[KEY[p]][ax], jm[p][jf])) fails.push(`${tag} f${k} ${KEY[p]}.${ax}: 07j ${r.pose[KEY[p]][ax]} java ${jm[p][jf]}`);
      }
      asserts++; if (!near(r.bodyPivotY, jm.body.pivotY)) fails.push(`${tag} f${k} body.pivotY: 07j ${r.bodyPivotY} java ${jm.body.pivotY}`);
      asserts++;
      if (!r.cache) fails.push(`${tag} f${k}: 07j wrote no cache; java always does`);
      else { for (const p of PARTS) { const c = r.cache[KEY[p]], j = jmap[KEY[p]]; asserts++; if (!c || !near(c.rx, j.x) || !near(c.ry, j.y) || !near(c.rz, j.z)) fails.push(`${tag} f${k} cache ${KEY[p]}`); } }
      prev = r.cache || prev;
      if (!r.cache) break;
    }
  }
};
run();
const base = fails.slice(); const orig = ER.axolotlPose; let breaks = 0;
const test = (label, f) => {
  ER.axolotlPose = (...a) => { const r = orig(...a); f(r, a); return r; };
  fails.length = 0; run(); const bad = fails.length > 0;
  ER.axolotlPose = orig; if (bad) { breaks++; console.log('   ✓ break caught: ' + label); } else base.push('anti-vacuity: ' + label);
};
const hit = (r, k, ax, d) => { r.pose[k][ax] += d; };
test('body pitch', (r) => hit(r, 'body', 'rx', 0.03));
test('body pivotY', (r) => { r.bodyPivotY += 0.2; });
test('head roll', (r) => hit(r, 'head', 'rz', 0.03));
test('head yaw', (r) => hit(r, 'head', 'ry', 0.03));
test('tail yaw', (r) => hit(r, 'tail', 'ry', 0.03));
test('top gills pitch', (r) => hit(r, 'top_gills', 'rx', 0.03));
test('left gills yaw', (r) => hit(r, 'left_gills', 'ry', 0.03));
test('right gills yaw', (r) => hit(r, 'right_gills', 'ry', 0.03));
test('left hind leg roll', (r) => hit(r, 'left_hind_leg', 'rz', 0.03));
test('right front leg yaw', (r) => hit(r, 'right_front_leg', 'ry', 0.03));
test('cache dropped', (r) => { r.cache = null; });
test('cache body stale', (r) => { if (r.cache) r.cache.body.rx += 0.03; });
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose11check ================');
console.log(` assertions passed .. ${asserts}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 10 ? 1 : 0);
