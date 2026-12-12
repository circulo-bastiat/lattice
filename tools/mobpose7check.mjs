#!/usr/bin/env node
// mobpose7check.mjs — #13229 batch 7: per-pose setAngles/animateModel of QuadrupedEntityModel (pig, cow, sheep legs+head) and SheepEntityModel (eat-grass head pivot+pitch) in 07j vs the Java body
// parsed out of .decomp and evaluated (never typed in). Rests are the golden tsv rows (tools/golden/models-1.18.2.tsv).
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const M = loadEngine({ extra: ['02g_items.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07v_spell.js', '07zzl_shulkerdraw.js', '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js'], dom: false });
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
    .replace(/(\d)F\b/g, '$1').replace(/\$\$0\.(isTouchingWater|isOnGround|isDiggingSand)\(\)/g, '$$$$0.$1()').replace(/Arm\.field_6183/g, '0').replace(/\bVec3d\s+/g, 'let ').replace(/\$\$0 instanceof MerchantEntity/g, 'true').replace(/\(\(MerchantEntity\)\$\$0\)/g, '$$$$0');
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

const R = (layer) => rows(layer);
const run = () => {
  fails.length = 0; asserts = 0;
  const JQ = javaFn('QuadrupedEntityModel', 'setAngles('), JA = javaFn('SheepEntityModel', 'method_17120('), JB = javaFn('SheepEntityModel', 'method_17121(');
  for (const [ls, la, age, hy, hp] of GRID) for (const layer of ['pig', 'sheep']) for (const eg of layer === 'sheep' ? [null, { neckAngle: 0.37, headOverride: 0.61 }, { neckAngle: 1, headOverride: -0.4 }] : [null]) {
    const rs = R(layer).filter((r) => ['head', 'left_front_leg', 'left_hind_leg', 'right_front_leg', 'right_hind_leg'].includes(r.name) && r.tu !== 16);
    const ms = new Map(rs.map((r) => [r, mk(r)])); const by = (n) => ms.get(rs.find((r) => r.name === n));
    const self = { head: by('head'), rightHindLeg: by('right_hind_leg'), leftHindLeg: by('left_hind_leg'), rightFrontLeg: by('right_front_leg'), leftFrontLeg: by('left_front_leg'), headPitchModifier: 0 };
    if (layer === 'sheep') {
      // sheep: super.animateModel (nothing) then pivotY/headPitchModifier from the entity; setAngles = super.setAngles then head.pitch = modifier
      const ent = { getNeckAngle: () => eg ? eg.neckAngle : 0, getHeadAngle: () => eg ? eg.headOverride : hp * Math.PI / 180 };
      JA.call(self, MH, MU, ent, 0, 0, 0);
      JQ.call(self, MH, MU, {}, ls, la, age, hy, hp);
      if (eg) JB.call(self, MH, MU, ent, ls, la, age, hy, hp); else self.head.pitch = hp * Math.PI / 180;
    } else JQ.call(self, MH, MU, {}, ls, la, age, hy, hp);
    for (const r of rs) {
      const d = ER.setupAnimDelta(r.name, ls, la, hy, hp, false, layer, { ageInTicks: age, rest: r, sheepEatGrass: eg || undefined }) || {};
      const m = ms.get(r);
      for (const [k, v] of [['pitch', r.rx + (d.rx || 0)], ['yaw', r.ry + (d.ry || 0)], ['roll', r.rz + (d.rz || 0)], ['pivotY', r.py + (d.dpy || 0)]]) { asserts++; rec(near(v, m[k]), `${layer}[${ls},${la},hy=${hy},hp=${hp},eg=${!!eg}] ${r.name}.${k}: engine ${v} java ${m[k]}`); }
    }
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
const wrapS = (label, f) => test(label, () => { ER.setupAnimDelta = (...a) => { const r = o(...a); return f(a[0], a[6], { rx: 0, ry: 0, rz: 0, dpx: 0, dpy: 0, dpz: 0, ...r }); }; }, () => { ER.setupAnimDelta = o; });
wrapS('quad right hind swing', (nm, k, r) => nm === 'right_hind_leg' ? { ...r, rx: r.rx * 1.1 } : r);
wrapS('quad left hind swing', (nm, k, r) => nm === 'left_hind_leg' ? { ...r, rx: r.rx * 1.1 } : r);
wrapS('quad right front phase', (nm, k, r) => nm === 'right_front_leg' ? { ...r, rx: -r.rx } : r);
wrapS('quad left front swing', (nm, k, r) => nm === 'left_front_leg' ? { ...r, rx: r.rx + 0.03 } : r);
wrapS('pig head pitch', (nm, k, r) => k === 'pig' && nm === 'head' ? { ...r, rx: r.rx * 1.1 } : r);
wrapS('head yaw', (nm, k, r) => nm === 'head' ? { ...r, ry: r.ry * 1.1 + 0.02 } : r);
wrapS('sheep neck pivot', (nm, k, r) => k === 'sheep' && nm === 'head' ? { ...r, dpy: r.dpy * 1.1 } : r);
wrapS('sheep head override added not assigned', (nm, k, r) => k === 'sheep' && nm === 'head' && r.dpy ? { ...r, rx: r.rx + 0.2 } : r);
wrapS('sheep leg roll', (nm, k, r) => k === 'sheep' && /leg/.test(nm) ? { ...r, rz: 0.05 } : r);
wrapS('quad leg yaw', (nm, k, r) => /leg/.test(nm) ? { ...r, ry: 0.05 } : r);
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose7check ================');
console.log(` assertions passed .. ${n}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 10 ? 1 : 0);
