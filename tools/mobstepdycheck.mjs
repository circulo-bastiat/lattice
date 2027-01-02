#!/usr/bin/env node
// mobstepdycheck.mjs -- #12871 (audit of #4431): EntityList.tickStep keeps dy in distanceTraveled only over a CLIMBABLE
// landing block or powder_snow (.decomp Entity.java:622-628). The old `e.inPowder` flag was never set, so no block kept dy.
import { loadEngine } from './loadsrc.mjs';
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function run(patch) {
  const M = loadEngine({ extra: ['02f_tags.js', '02j_sounds.js', '14b_physics.js', '07i_entitylist.js'], dom: false, patch });
  const EL = M.EntityList, id = (n) => M.States.stateOf(n), out = {};
  for (const n of ['ladder', 'vine', 'powder_snow', 'stone', 'cave_vines']) {
    M.World = { getBlock: () => id(n) };
    const e = { ai: true, type: 'pig', x: 0.5, y: 5.5, z: 0.5, px: 0.5, py: 5.0, pz: 0.5, moveDist: 0, nextStep: 100 };
    EL.tickStep(e);
    out[n] = Math.round(e.moveDist * 1000) / 1000;
  }
  return out;
}
const check = (o) => {
  for (const n of ['ladder', 'vine', 'powder_snow', 'cave_vines']) ok(o[n] === 0.3, n + ' keeps dy: 0.5*0.6=0.3, got ' + o[n]);
  ok(o.stone === 0, 'stone zeroes dy, got ' + o.stone);
};
console.log('mobstepdycheck -- #12871');
check(run());
const breaks = [
  ['no dy ever (the old bug)', (f, s) => f === '07i_entitylist.js' ? s.replace('EL.keepsDy(lw) ? dy * dy : 0', 'e.inPowder ? dy * dy : 0') : s],
  ['dy always', (f, s) => f === '07i_entitylist.js' ? s.replace('EL.keepsDy(lw) ? dy * dy : 0', 'dy * dy') : s],
];
let caught = 0;
for (const [name, patch] of breaks) {
  const b = fails.length; let o; try { o = run(patch); check(o); } catch (e) { fails.push('threw'); }
  const c = fails.length > b; fails.length = b; if (c) { caught++; pass++; console.log('  ✓ break caught: ' + name); } else fails.push('not caught: ' + name);
}
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`${pass} checks passed, 0 failures (${caught} breaks caught)`);
