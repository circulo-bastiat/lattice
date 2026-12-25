#!/usr/bin/env node
// vbinterestboundcheck.mjs — #13621: FindEntityTask.shouldTarget is `squaredDistanceTo <= 8*8` (INCLUSIVE).
import { loadEngine } from './loadsrc.mjs';
const EXTRA = ['02f_tags.js', '07_world.js', '07h_entities.js', '07i_entitylist.js', '07zu_poi.js', '07o_profession.js', '07k_goals.js', '07zv_villagerbrain.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
const VB = M.VB, EL = M.EntityList;
const fails = []; let breaks = 0;
function run(dx) {
  const a = { type: 'villager', x: 0.5, y: 64, z: 0.5, vbWalkTarget: null };
  const b = { type: 'villager', x: 0.5 + dx, y: 64, z: 0.5, vbWalkTarget: null };
  EL.list = [a, b];
  return VB.villagerInterestStart(a);
}
if (!run(8)) fails.push('villager at exactly 8.0 must be targeted (<=)');
if (!run(7.99)) fails.push('7.99 must be targeted'); else breaks++;
if (run(8.01)) fails.push('8.01 must not be targeted'); else breaks++;
if (fails.length) { console.log('FAIL vbinterestboundcheck\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`PASS 3 assertions, 0 failures (${breaks} breaks caught) — FindEntityTask range inclusive`);
