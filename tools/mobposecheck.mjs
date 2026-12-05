#!/usr/bin/env node
// mobposecheck.mjs — #13229 batch 1: per-pose setAngles of Ghast, Blaze, Silverfish, Endermite, SnowGolem in 07j
// (ER.setupAnimDelta) vs the Java body parsed out of .decomp and evaluated (never typed in).
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const M = loadEngine({ extra: ['02g_items.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js'], dom: false });
initRegistry(M);
const ER = M.EntityRender;
const DIR = join(MCLITE_ROOT, '.decomp/net/minecraft/client/render/entity/model');
const MH = { sin: Math.sin, cos: Math.cos };
const part = () => ({ pitch: 0, yaw: 0, roll: 0, pivotX: 0, pivotY: 0, pivotZ: 0 });
// Java setAngles body -> JS function(this, $$0..$$5)
function javaFn(cls) {
  const src = readFileSync(join(DIR, cls + '.java'), 'utf8');
  const i = src.indexOf('void setAngles(');
  let b = src.slice(src.indexOf('{', i)); let d = 0, e = 0;
  for (; e < b.length; e++) { if (b[e] === '{') d++; else if (b[e] === '}' && --d === 0) break; }
  b = b.slice(1, e)
    .replace(/MathHelper\./g, 'MH.').replace(/\(float\)\s*/g, '').replace(/\b(int|float)\s+(?=\$\$)/g, 'let ')
    .replace(/(\d)F\b/g, '$1').replace(/Math\.PI\s*\/\s*180\.0/g, 'Math.PI/180.0');
  return new Function('MH', '$$0', '$$1', '$$2', '$$3', '$$4', '$$5', b);
}
const near = (a, c) => Math.abs(a - c) < 2e-3;
const fails = []; const rec = (ok, m) => { if (!ok) fails.push(m); };
const GRID = [[0, 0, 0, 0, 0], [0.7, 0.4, 13.3, 25, -17], [3.1, 1, 47.9, -60, 40], [1, 0.2, 200.5, 170, 80]];
let asserts = 0;
// applies the engine delta onto rest and compares with the Java-assigned field
function cmp(label, d, rest, java, f) {
  asserts++;
  if (!d) return rec(false, label + ': no delta');
  const g = { rx: rest.rx + (d.rx || 0), ry: rest.ry + (d.ry || 0), rz: rest.rz + (d.rz || 0), px: rest.px + (d.dpx || 0), py: rest.py + (d.dpy || 0), pz: rest.pz + (d.dpz || 0) };
  const want = { rx: java.pitch, ry: java.yaw, rz: java.roll, px: java.pivotX, py: java.pivotY, pz: java.pivotZ };
  for (const k of f) rec(near(g[k], want[k]), `${label}.${k}: engine ${g[k]} java ${want[k]}`);
}
const run = () => {
  fails.length = 0; asserts = 0;
  const call = (n, kind, ls, la, hy, hp, age, rest) => ER.setupAnimDelta(n, ls, la, hy, hp, false, kind, { ageInTicks: age, rest });
  const R0 = (o = {}) => ({ rx: 0.1, ry: 0.2, rz: 0.3, px: 1.5, py: -2.5, pz: 0.75, tu: 0, ...o });
  for (const [ls, la, age, hy, hp] of GRID) {
    const tag = `[${ls},${la},${age},${hy},${hp}]`;
    // Ghast
    { const m = { tentacles: Array.from({ length: 9 }, part) }; javaFn('GhastEntityModel').call(m, MH, null, ls, la, age, hy, hp);
      for (let i = 0; i < 9; i++) cmp('ghast t' + i + tag, call('tentacle' + i, 'ghast', ls, la, hy, hp, age, R0({ rx: 0, ry: 0, rz: 0 })), R0({ rx: 0, ry: 0, rz: 0 }), m.tentacles[i], ['rx']); }
    // Blaze
    { const m = { rods: Array.from({ length: 12 }, part), head: part() }; javaFn('BlazeEntityModel').call(m, MH, null, ls, la, age, hy, hp);
      for (let i = 0; i < 12; i++) { const r = R0({ rx: 0, ry: 0, rz: 0 }); cmp('blaze rod' + i + tag, call('part' + i, 'blaze', ls, la, hy, hp, age, r), r, m.rods[i], ['px', 'py', 'pz']); }
      const h = call('head', 'blaze', ls, la, hy, hp, age, { rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 });
      cmp('blaze head' + tag, h, { rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 }, m.head, ['rx', 'ry']); }
    // Silverfish / Endermite
    for (const [kind, cls, bodyKey, nseg] of [['silverfish', 'SilverfishEntityModel', 'body', 7], ['endermite', 'EndermiteEntityModel', 'bodySegments', 4]]) {
      const m = { [bodyKey]: Array.from({ length: nseg }, part), scales: Array.from({ length: 3 }, part) };
      javaFn(cls).call(m, MH, null, ls, la, age, hy, hp);
      for (let i = 0; i < nseg; i++) { const r = R0({ rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 });
        cmp(kind + ' seg' + i + tag, call('seg' + i, kind, ls, la, hy, hp, age, r), r, m[bodyKey][i], ['ry', 'px']); }
      if (kind === 'silverfish') for (let i = 0; i < 3; i++) { const r = R0({ rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0, tu: 20 });
        cmp('silverfish layer' + i + tag, call('seg' + i, kind, ls, la, hy, hp, age, r), r, m.scales[i], i === 0 ? ['ry', 'px'] : ['ry', 'px']); }
    }
    // Snow golem (rest = golden pose: arms at +-5 / +-1, right arm yaw PI)
    { const m = { head: part(), upperBody: part(), leftArm: part(), rightArm: part() };
      m.leftArm.pivotX = 5; m.leftArm.pivotZ = 1; m.rightArm.pivotX = -5; m.rightArm.pivotZ = -1; m.rightArm.yaw = Math.PI;
      const rest = { head: R0({ rx: 0, ry: 0, rz: 0 }), upper_body: R0({ rx: 0, ry: 0, rz: 0 }), left_arm: R0({ rx: 0, ry: 0, rz: 0, px: 5, pz: 1 }), right_arm: R0({ rx: 0, ry: Math.PI, rz: 0, px: -5, pz: -1 }) };
      javaFn('SnowGolemEntityModel').call(m, MH, null, ls, la, age, hy, hp);
      for (const [n, k, f] of [['head', 'head', ['rx', 'ry']], ['upper_body', 'upperBody', ['ry']], ['left_arm', 'leftArm', ['ry', 'px', 'pz']], ['right_arm', 'rightArm', ['ry', 'px', 'pz']]])
        cmp('snow_golem ' + n + tag, call(n, 'snow_golem', ls, la, hy, hp, age, rest[n]), rest[n], m[k], f); }
  }
  return asserts;
};
const n = run();
const o = ER.setupAnimDelta; let breaks = 0;
const wrap = (label, kind, f) => {
  ER.setupAnimDelta = (...a) => { const r = o(...a); return a[6] === kind && r ? f(a[0], { ...r }) : r; };
  let bad; try { run(); bad = fails.length > 0; } catch (e) { bad = true; }
  ER.setupAnimDelta = o; run();
  if (bad) { breaks++; console.log('   ✓ break caught: ' + label); } else fails.push('anti-vacuity: ' + label);
};
const wasFails = fails.slice(); fails.length = 0; run(); const base = fails.slice();
wrap('ghast base pitch 0.4', 'ghast', (nm, r) => ({ ...r, rx: r.rx + 0.05 }));
wrap('blaze ring radius', 'blaze', (nm, r) => nm === 'part9' ? { ...r, dpx: (r.dpx || 0) + 0.5 } : r);
wrap('blaze head yaw', 'blaze', (nm, r) => nm === 'head' ? { ...r, ry: (r.ry || 0) * 0.9 } : r);
wrap('silverfish seg yaw', 'silverfish', (nm, r) => nm === 'seg4' ? { ...r, ry: r.ry * 1.1 } : r);
wrap('silverfish pivotX', 'silverfish', (nm, r) => nm === 'seg6' ? { ...r, dpx: r.dpx * 1.1 } : r);
wrap('endermite pivot', 'endermite', (nm, r) => nm === 'seg0' ? { ...r, dpx: r.dpx + 0.1 } : r);
wrap('snow golem arm radius', 'snow_golem', (nm, r) => nm === 'right_arm' ? { ...r, dpx: r.dpx + 0.2 } : r);
wrap('snow golem body quarter', 'snow_golem', (nm, r) => nm === 'upper_body' ? { ...r, ry: r.ry * 2 } : r);
fails.length = 0; fails.push(...base);
console.log('\n================ mobposecheck ================');
console.log(` assertions passed .. ${n}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails.slice(0, 20)) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length || breaks < 8 ? 1 : 0);
