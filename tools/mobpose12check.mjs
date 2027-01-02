#!/usr/bin/env node
// mobpose12check.mjs — #13229 batch 12: PiglinEntityModel.setAngles activity block (ears, DANCING, ADMIRING_ITEM, CROSSBOW_HOLD/CHARGE,
// melee rotateMainArm; ER.piglinDelta/piglinDanceDelta/piglinPoseDelta) and GoatEntityModel head pitch / GoatEntity.tickMovement ram ticks
// (NS.Goat.tickRamHead) in 07j/07zj vs the Java bodies parsed out of .decomp and evaluated (never typed in).
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const M = loadEngine({ extra: ['02g_items.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07v_spell.js', '07zzl_shulkerdraw.js', '07y_equip.js', '07zzf_piglin.js', '07j_entityrender.js', '07zj_goat.js', '10_gfx.js', '15h_bemodel.js'], dom: false });
initRegistry(M);
const ER = M.EntityRender, Gt = M.Goat;
const DEC = join(MCLITE_ROOT, '.decomp/net/minecraft');
const rd = (p) => readFileSync(join(DEC, p), 'utf8');
function body(s, start) {
  const i = s.indexOf(start);
  if (i < 0) throw new Error('no ' + start);
  let b = s.slice(s.indexOf('{', i)); let d = 0, e = 0;
  for (; e < b.length; e++) { if (b[e] === '{') d++; else if (b[e] === '}' && --d === 0) break; }
  return b.slice(1, e);
}
const clean = (b) => b.replace(/MathHelper\./g, 'MH.').replace(/\(float\)\s*/g, '').replace(/\b(int|float|boolean|PiglinActivity|ModelPart)\s+(?=\$\$)/g, 'let ').replace(/(\d)F\b/g, '$1');
const MH = { sin: Math.sin, cos: Math.cos, clamp: (v, a, b) => Math.min(Math.max(v, a), b), lerp: (t, a, b) => a + t * (b - a) };
const near = (a, c) => Math.abs(a - c) < 2e-3;
const fails = []; let asserts = 0;
const PG = rd('client/render/entity/model/PiglinEntityModel.java'), CP = rd('client/render/entity/model/CrossbowPosing.java');
const ACT = { field_25165: 'MELEE', field_22383: 'HOLD', field_22384: 'CHARGE', field_22385: 'ADMIRE', field_25166: 'DANCE', field_22386: 'DEFAULT' };
let setSrc = clean(body(PG, 'public void method_24803(')).replace(/this\.\w+\.setTransform\([^;]*;/g, '').replace(/super\.\w+\([^;]*\);/, '').replace(/PiglinActivity\.(field_\d+)/g, (m, f) => `'${ACT[f]}'`)
  .replace('if ($$0 instanceof AbstractPiglinEntity $$9) {', () => 'if (true) { let $$9 = $$0;').replace(/\} else if \(\$\$0\.getType\(\) == EntityType\.field_6050\) \{[^}]*\}/, '}')
  .replace(/this\.\w+(Pants|Sleeve|jacket)\.copyTransform\([^;]*;|this\.jacket\.copyTransform\([^;]*;|this\.hat\.copyTransform\([^;]*;/g, '').replace(/\n\s*this\.(left|right)(Pants|Sleeve)[^\n]*/g, '');
const setF = new Function('MH', 'CrossbowPosing', '$$0', '$$1', '$$2', '$$3', '$$4', '$$5', setSrc);
const rotMain = body(PG, 'private void rotateMainArm(');
const holdF = new Function('$$0', '$$1', '$$2', '$$3', clean(body(CP, 'public static void hold(')));
const chargeF = new Function('MH', 'USE', '$$0', '$$1', '$$2', '$$3', clean(body(CP, 'public static void charge(')).replace('CrossbowItem.getPullTime($$2.getActiveItem())', '25').replace('$$2.getItemUseTime()', 'USE'));
const rows = readFileSync(join(MCLITE_ROOT, 'tools/golden/models-1.18.2.tsv'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')).filter((r) => r[0] === 'piglin')
  .map((r) => ({ name: r[1], px: +r[10], py: +r[11], pz: +r[12], rx: +r[13], ry: +r[14], rz: +r[15] }));
const REST = {}; for (const r of rows) if (!REST[r.name]) REST[r.name] = r;
const PN = { head: 'head', body: 'body', right_arm: 'rightArm', left_arm: 'leftArm', left_ear: 'leftEar', right_ear: 'rightEar' };
const GRID = [[0, 0, 0, 0, 0], [0.7, 0.4, 13.3, 25, -17], [3.1, 1, 47.9, -60, 40], [12, 0.2, 200.5, 170, 80], [20.3, 0.5, 7.7, -10, 5], [25.5, 0.8, 1.5, 33, 12]];
const D = Math.PI / 180;
const run = () => {
  fails.length = 0; asserts = 0;
  for (const act of ['DEFAULT', 'DANCE', 'ADMIRE', 'HOLD', 'CHARGE', 'MELEE']) for (const left of [false, true]) for (const use of [0, 9, 17, 40]) for (const swing of [0, 0.4]) for (const [ls, amt, age, hy, hp] of GRID) {
    if ((act !== 'CHARGE' && use) || (act !== 'MELEE' && swing) || (act === 'CHARGE' && swing)) continue;
    const P = {}; for (const k of Object.keys(PN)) { const r = REST[k]; P[PN[k]] = { pitch: r.rx, yaw: r.ry, roll: r.rz, pivotX: r.px, pivotY: r.py, pivotZ: r.pz }; }
    P.head.pitch = hp * D; P.head.yaw = hy * D;                        // BipedEntityModel.setAngles' head
    for (const a of [P.rightArm, P.leftArm]) { a.pitch = 0.3; a.yaw = 0.1; a.roll = 0.2; }   // whatever the biped swing left on the arms
    const init = JSON.parse(JSON.stringify(P));
    const ent = { getActivity: () => act, isLeftHanded: () => left, getType: () => null, isAttacking: () => false };
    const mdl = { ...P, handSwingProgress: swing, rotateMainArm: (e) => { if (e.isLeftHanded()) mdl.leftArm.pitch = -1.8; else mdl.rightArm.pitch = -1.8; } };
    const CPm = { hold: (a, b, h, c) => holdF(a, b, h, c), charge: (a, b, e, c) => chargeF.call(null, MH, use, a, b, e, c) };
    setF.call(mdl, MH, CPm, ent, ls, amt, age, hy, hp);
    const tag = `${act}[left=${left},use=${use},swing=${swing},ls=${ls},age=${age}]`;
    for (const k of Object.keys(PN)) {
      const r = REST[k], i = init[PN[k]], j = mdl[PN[k]];
      const base = { rx: i.pitch - r.rx, ry: i.yaw - r.ry, rz: i.roll - r.rz };
      const ctx = { rest: r, ageInTicks: age, leftHanded: left, charge: Math.max(0, Math.min(25, use)) / 25, attackTime: swing, piglin: true };
      let d = act === 'DANCE' ? ER.piglinDanceDelta(k, ctx, base) : null;
      if (!d) d = ER.piglinDelta(k, ls, amt, ctx);
      const pose = act === 'ADMIRE' ? 'admire' : act === 'HOLD' ? 'hold' : act === 'CHARGE' ? 'charge' : null;
      if (!d && pose) d = ER.piglinPoseDelta(k, pose, ctx, hy * D, hp * D, base);
      if (!d && act === 'MELEE' && !(swing > 0) && k === (left ? 'left_arm' : 'right_arm')) d = { rx: -1.8 - r.rx, ry: base.ry, rz: base.rz };
      d = { ...base, dpx: 0, dpy: 0, dpz: 0, ...(d || {}) };
      const got = { pitch: r.rx + d.rx, yaw: r.ry + d.ry, roll: r.rz + d.rz, pivotX: r.px + d.dpx, pivotY: r.py + d.dpy, pivotZ: r.pz + d.dpz };
      for (const f of ['pitch', 'yaw', 'roll', 'pivotX', 'pivotY', 'pivotZ']) { asserts++; if (!near(got[f], j[f])) fails.push(`piglin ${tag} ${k}.${f}: 07j ${got[f].toFixed(4)} java ${j[f].toFixed(4)}`); }
    }
  }
  // Goat: GoatEntity.tickMovement ram ticks + getHeadPitch -> head.pitch (GoatEntityModel.method_35741)
  const GE = rd('entity/passive/GoatEntity.java');
  const tickF = new Function('MH', clean(body(GE, 'public void tickMovement()')).replace(/super\.tickMovement\(\);/, '').replace(/this\.field_33488/g, 'S.t').replace(/this\.preparingRam/g, 'S.prep').replace(/^/, 'const S = this;'));
  const pitchF = new Function('return ' + clean(body(GE, 'public float getHeadPitch()')).replace(/return\s+/, '').trim().replace(/this\.field_33488/g, 'this.t'));
  const sched = [1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const e = { ramHeadTicks: 0, preparingRam: false, xHeadRot: 0 }; const J = { t: 0, prep: false };
  const mdlHead = { pitch: 0 }; void mdlHead;
  Gt.tickCooldowns = Gt.tickCooldowns || (() => {});
  let step = 0;
  for (const s of sched) {
    e.preparingRam = !!s; J.prep = !!s; e.xHeadRot = 0.123;
    tickF.call(J, MH); Gt.tickRamHead(e);
    const jp = J.t === 0 ? 0.123 : pitchF.call(J), tag = `goat step ${step++}`;
    asserts += 2;
    if (e.ramHeadTicks !== J.t) fails.push(`${tag}: ticks 07j ${e.ramHeadTicks} java ${J.t}`);
    if (!near(e.xHeadRot, jp)) fails.push(`${tag}: head pitch 07j ${e.xHeadRot} java ${jp}`);
  }
};
// #14647 -- from a real piglin ENTITY: ER.animOf -> ER.posedPart must reach the getActivity poses.
const Eq = M.Equip, IT = M.Items, AS = join(MCLITE_ROOT, 'assets');
IT.init({ items: readFileSync(join(AS, 'items.bin')).toString('base64'), itemsBytes: JSON.parse(readFileSync(join(AS, 'items.meta.json'), 'utf8')).rawBytes });
const entityRun = () => {
  const cases = [['charging crossbow', 'CHARGE', 'crossbow', { aggressive: true, crossbowCharging: true, crossbowCharge: 9 / 25 }, 9, 'piglin'],
    ['charged crossbow attacking', 'HOLD', 'crossbow', { aggressive: true }, 0, 'piglin'],
    ['golden_sword attacking', 'MELEE', 'golden_sword', { aggressive: true }, 0, 'piglin'],
    ['brute golden_axe attacking', 'MELEE', 'golden_axe', { aggressive: true }, 0, 'piglin_brute']];
  for (const [label, act, item, flags, use, type] of cases) {
    const e = { type, id: 7, maxHealth: 16, x: 0, y: 0, z: 0, yaw: 0, ...flags };
    Eq.setEquipped(e, IT.MAINHAND, { i: IT.of(item), n: 1 });
    const anim = ER.animOf(e, 1);
    const mdl = {}; for (const k of Object.keys(PN)) { const r = REST[k]; mdl[PN[k]] = { pitch: r.rx, yaw: r.ry, roll: r.rz, pivotX: r.px, pivotY: r.py, pivotZ: r.pz }; }
    mdl.handSwingProgress = 0; mdl.rotateMainArm = () => { mdl.rightArm.pitch = -1.8; };
    const ent = { getActivity: () => act, isLeftHanded: () => false, getType: () => null, isAttacking: () => true };
    setF.call(mdl, MH, { hold: (a, b, h, c) => holdF(a, b, h, c), charge: (a, b, en, c) => chargeF(MH, use, a, b, en, c) }, ent, 0, 0, anim.ageInTicks || 0, 0, 0);
    for (const k of ['right_arm', 'left_arm']) {
      // MELEE only assigns the main arm's pitch; the other axes are the biped swing's
      const fs = act !== 'MELEE' ? ['pitch', 'yaw'] : k === 'right_arm' ? ['pitch'] : [];
      const r = REST[k], p = ER.posedPart({ n: k, px: r.px, py: r.py, pz: r.pz, rx: r.rx, ry: r.ry, rz: r.rz }, anim, type);
      for (const f of fs) { asserts++; const got = f === 'pitch' ? p.rx : p.ry, want = mdl[PN[k]][f]; if (!near(got, want)) fails.push(`entity ${label} ${k}.${f}: 07j ${got.toFixed(4)} java ${want.toFixed(4)}`); }
    }
  }
};
const runAll = () => { run(); entityRun(); };
runAll();
const base = fails.slice(); let breaks = 0;
const wrap = (obj, key, f, label) => {
  const o = obj[key]; obj[key] = (...a) => f(o(...a), a);
  fails.length = 0; let bad; try { runAll(); bad = fails.length > 0; } catch (x) { bad = true; }
  obj[key] = o; if (bad) { breaks++; console.log('   ✓ break caught: ' + label); } else base.push('anti-vacuity: ' + label);
};
const bump = (f, d) => (r) => r && { ...r, [f]: (r[f] || 0) + d };
wrap(ER, 'piglinDelta', bump('rz', 0.03), 'ear roll');
wrap(ER, 'piglinDelta', (r, a) => r && { ...r, rz: r.rz * (a[0] === 'left_ear' ? 1.05 : 1) + (a[0] === 'left_ear' ? 0.01 : 0) }, 'left ear scale');
wrap(ER, 'piglinDanceDelta', bump('dpy', 0.1), 'dance pivotY');
wrap(ER, 'piglinDanceDelta', bump('rz', 0.03), 'dance roll');
wrap(ER, 'piglinDanceDelta', (r, a) => r && a[0] === 'head' ? { ...r, dpx: (r.dpx || 0) + 0.1 } : r, 'dance head pivotX');
wrap(ER, 'piglinPoseDelta', bump('rx', 0.03), 'pose pitch');
wrap(ER, 'piglinPoseDelta', bump('ry', 0.03), 'pose yaw');
wrap(ER, 'piglinPoseDelta', (r, a) => r && a[1] === 'charge' && a[0] === 'left_arm' ? { ...r, ry: r.ry * 1.1 } : r, 'charge lerp yaw');
wrap(ER, 'piglinPoseDelta', (r, a) => r && a[1] === 'admire' && a[0] === 'head' ? { ...r, rx: r.rx + 0.05 } : r, 'admire head pitch');
wrap(Gt, 'tickRamHead', (r, a) => { a[0].ramHeadTicks = Math.min(20, a[0].ramHeadTicks + 1); }, 'goat ram ticks +1');
wrap(Gt, 'tickRamHead', (r, a) => { a[0].xHeadRot += 0.05; }, 'goat head pitch');
wrap(ER, 'piglinActivityOf', () => 'DEFAULT', 'entity activity never reaches the pose');
wrap(ER, 'piglinActivityOf', (r) => r === 'CROSSBOW_CHARGE' ? 'CROSSBOW_HOLD' : r, 'entity charge drawn as hold');
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose12check ================');
console.log(` assertions passed .. ${asserts}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 13 ? 1 : 0);
