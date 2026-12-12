#!/usr/bin/env node
// mobpose6check.mjs — #13229 batch 6: per-pose setAngles of Turtle (legs, water/land/digging) and Shulker (lid, head) in 07j vs the Java body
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
  const JT = javaFn('TurtleEntityModel', 'method_17125('), JS = javaFn('ShulkerEntityModel', 'method_17122(');
  for (const [ls, la, age, hy, hp] of GRID) {
    for (const water of [false, true]) for (const ground of [false, true]) for (const dig of [false, true]) {
      const rs = R('turtle').filter((r) => r.tu !== 31 && r.name !== 'egg_belly'); const ms = new Map(rs.map((r) => [r, mk(r)])); const by = (n) => ms.get(rs.find((r) => r.name === n));
      JT.call({ rightHindLeg: by('right_hind_leg'), leftHindLeg: by('left_hind_leg'), rightFrontLeg: by('right_front_leg'), leftFrontLeg: by('left_front_leg'), plastron: {}, child: false, head: by('head'), body: by('body') }, MH, MU,
        { isTouchingWater: () => water, isOnGround: () => ground, isDiggingSand: () => dig, hasEgg: () => false }, ls, la, age, hy, hp);
      for (const r of rs) {
        if (!/leg$/.test(r.name)) continue;
        const d = ER.setupAnimDelta(r.name, ls, la, hy, hp, false, 'turtle', { ageInTicks: age, rest: r, turtle: { inWater: water, onGround: ground, digging: dig, belly: false } }) || {};
        const m = ms.get(r);
        for (const [k, v] of [['pitch', r.rx + (d.rx || 0)], ['yaw', r.ry + (d.ry || 0)], ['roll', r.rz + (d.rz || 0)]]) { asserts++; rec(near(v, m[k]), `turtle[${ls},${la},w=${water},g=${ground},d=${dig}] ${r.name}.${k}: engine ${v} java ${m[k]}`); }
      }
    }
    for (const open of [0, 0.2, 0.31, 0.5, 0.8, 1]) {
      const rs = R('shulker'); const ms = new Map(rs.map((r) => [r, mk(r)])); const by = (n) => ms.get(rs.find((r) => r.name === n));
      JS.call({ lid: Object.assign(by('lid'), { setPivot(x, y, z) { this.pivotX = x; this.pivotY = y; this.pivotZ = z; } }), head: by('head') }, MH, MU,
        { age: 0, getOpenProgress: () => open, headYaw: hy, bodyYaw: 0 }, 0, 0, age, 0, hp);
      for (const r of rs) {
        if (r.name === 'base') continue;
        const sh = { open, age, headYaw: (hy - 180) * Math.PI / 180 };
        const d = ER.setupAnimDelta(r.name, 0, 0, hy, hp, false, 'shulker', { ageInTicks: age, rest: r, shulker: sh }) || {};
        const m = ms.get(r);
        for (const [k, v] of [['pitch', r.rx + (d.rx || 0)], ['yaw', r.ry + (d.ry || 0)], ['pivotY', r.py + (d.dpy || 0)]]) { asserts++; rec(near(v, m[k]), `shulker[open=${open},age=${age},hy=${hy},hp=${hp}] ${r.name}.${k}: engine ${v} java ${m[k]}`); }
      }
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
wrapS('turtle hind swing', (nm, k, r) => k === 'turtle' && nm === 'right_hind_leg' ? { ...r, rx: r.rx * 1.1 } : r);
wrapS('turtle front roll swing', (nm, k, r) => k === 'turtle' && nm === 'left_front_leg' ? { ...r, rz: r.rz * 1.1 } : r);
wrapS('turtle land front yaw', (nm, k, r) => k === 'turtle' && nm === 'right_front_leg' ? { ...r, ry: r.ry * 1.1 } : r);
wrapS('turtle land hind yaw', (nm, k, r) => k === 'turtle' && nm === 'left_hind_leg' ? { ...r, ry: r.ry * 1.1 } : r);
wrapS('turtle land hind pitch not zeroed', (nm, k, r) => k === 'turtle' && nm === 'left_hind_leg' ? { ...r, rx: r.rx + 0.05 } : r);
wrapS('turtle land front roll not zeroed', (nm, k, r) => k === 'turtle' && nm === 'left_front_leg' ? { ...r, rz: r.rz + 0.05 } : r);
wrapS('shulker lid yaw', (nm, k, r) => k === 'shulker' && nm === 'lid' ? { ...r, ry: r.ry * 1.1 } : r);
wrapS('shulker lid lift', (nm, k, r) => k === 'shulker' && nm === 'lid' ? { ...r, dpy: r.dpy + 0.5 } : r);
wrapS('shulker head pitch', (nm, k, r) => k === 'shulker' && nm === 'head' ? { ...r, rx: r.rx * 1.1 } : r);
wrapS('shulker head yaw', (nm, k, r) => k === 'shulker' && nm === 'head' ? { ...r, ry: r.ry + 0.02 } : r);
fails.length = 0; fails.push(...base);
console.log('\n================ mobpose6check ================');
console.log(` assertions passed .. ${n}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 10 ? 1 : 0);
