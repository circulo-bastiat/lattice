#!/usr/bin/env node
// vbidlejumpcheck.mjs — #13624: breed/cat FindEntityTask range inclusive (<=); JumpInBedTask needs WALK_TARGET absent and uses NEAREST_BED only.
import { loadEngine } from './loadsrc.mjs';
const EXTRA = ['02f_tags.js', '07_world.js', '07h_entities.js', '07i_entitylist.js', '07zu_poi.js', '07o_profession.js', '07k_goals.js', '07zv_villagerbrain.js', '07zv4_vbidle.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
const VB = M.VB, EL = M.EntityList;
const fails = []; let breaks = 0;
function cat(dx) {
  const a = { type: 'villager', x: 0.5, y: 64, z: 0.5, vbWalkTarget: null };
  EL.list = [a, { type: 'cat', x: 0.5 + dx, y: 64, z: 0.5 }];
  return VB.IDLE_START.catInterest(a);
}
if (!cat(8)) fails.push('cat at exactly 8.0 must be targeted (<=)');
if (!cat(7.99)) fails.push('cat 7.99 must be targeted'); else breaks++;
if (cat(8.01)) fails.push('cat 8.01 must not be targeted'); else breaks++;
const bedE = (o) => Object.assign({ type: 'villager', isBaby: true, x: 0.5, y: 64, z: 0.5, vbWalkTarget: null }, o);
let e = bedE({ vbNearestBed: { x: 5, y: 64, z: 5 } });
if (!VB.IDLE_START.jumpInBed(e) || e.vbWalkTarget.x !== 5) fails.push('baby with NEAREST_BED must start walking to it'); else breaks++;
e = bedE({ vbNearestBed: { x: 5, y: 64, z: 5 }, vbWalkTarget: { x: 1, y: 64, z: 1, range: 0 } });
if (VB.IDLE_START.jumpInBed(e)) fails.push('JumpInBedTask must not start with a WALK_TARGET set'); else breaks++;
e = bedE({});
if (VB.IDLE_START.jumpInBed(e)) fails.push('no NEAREST_BED -> task does nothing'); else breaks++;
if (fails.length) { console.log('FAIL vbidlejumpcheck\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`PASS 6 assertions, 0 failures (${breaks} breaks caught) — idle tasks vs .decomp`);
