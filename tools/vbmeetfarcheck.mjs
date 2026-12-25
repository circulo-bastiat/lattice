#!/usr/bin/env node
// vbmeetfarcheck.mjs — #14185: MeetVillagerTask.shouldRun passes for ANY visible villager (anyMatch, no distance);
// run() then only acts on one within sqdist 32. So a villager 8 away passes shouldRun, run is a no-op, and the
// RandomTask pick is consumed ('meetVillager' returned, no interaction target). Near (3) must set the target.
import { loadEngine } from './loadsrc.mjs';
const EXTRA = ['02f_tags.js', '07_world.js', '07h_entities.js', '07i_entitylist.js', '07zu_poi.js', '07o_profession.js', '07k_goals.js', '07zv_villagerbrain.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
const VB = M.VB, EL = M.EntityList;
let seed = 5; VB.rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
VB.fuzzyFind = () => null;
const fails = []; let breaks = 0;
function run(dz) {
  const a = { type: 'villager', x: 0.5, y: 64.5, z: 0.5, eyeHeight: 1.62, vbMeeting: { x: 0, y: 64, z: 0 }, vbWalkTarget: null };
  const b = { type: 'villager', x: 0.5, y: 64.5, z: 0.5 + dz, eyeHeight: 1.62 };
  EL.list = [a, b]; let picked = 0, targeted = 0;
  for (let t = 0; t < 20000; t++) {
    a.vbWalkTarget = null; a.vbInteractionTarget = null; a.vbGoIfNearbyNext = 1e9;
    if (VB.meetRandomTick(a, t) === 'meetVillager') { picked++; if (a.vbInteractionTarget) targeted++; }
  }
  return { picked, targeted };
}
let r = run(8);
if (r.picked === 0) fails.push('villager 8 away is visible: shouldRun passes (pick consumed)'); else breaks++;
if (r.targeted !== 0) fails.push('villager 8 away (>sqrt 32) must not become the interaction target');
r = run(3);
if (r.targeted === 0) fails.push('villager 3 away must become the target'); else breaks++;
r = run(20);
if (r.picked !== 0) fails.push('villager 20 away is outside the 16 sensor box: not visible'); else breaks++;
if (fails.length) { console.log('FAIL vbmeetfarcheck\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`PASS 5 assertions, 0 failures (${breaks} breaks caught) — MeetVillagerTask shouldRun is visibility-only`);
