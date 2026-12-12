#!/usr/bin/env node
// vbboundcheck.mjs — #13621: BlockPos.isWithinDistance is a STRICT `<` (Vec3i.java:192). MeetVillagerTask
// (bell within 4.0) must not run at exactly 4.0; just inside it must. Each case is a pair; the "breaks" are the
// inside-the-gate twins that prove the check can see a run at all.
import { loadEngine } from './loadsrc.mjs';
const EXTRA = ['02f_tags.js', '07_world.js', '07h_entities.js', '07i_entitylist.js', '07zu_poi.js', '07o_profession.js', '07k_goals.js', '07zv_villagerbrain.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
const VB = M.VB, EL = M.EntityList;
let seed = 99; VB.rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
VB.fuzzyFind = () => null;
const fails = []; let breaks = 0;
function meets(dx) {
  const a = { type: 'villager', x: 0.5 + dx, y: 64.5, z: 0.5, eyeHeight: 1.62, vbMeeting: { x: 0, y: 64, z: 0 }, vbWalkTarget: null };
  const b = { type: 'villager', x: 0.5 + dx, y: 64.5, z: 2.5, eyeHeight: 1.62, vbMeeting: { x: 0, y: 64, z: 0 }, vbWalkTarget: null };
  EL.list = [a, b]; let n = 0;
  for (let t = 0; t < 20000; t++) { a.vbWalkTarget = null; a.vbGoIfNearbyNext = 1e9; if (VB.meetRandomTick(a, t) === 'meetVillager') n++; }
  return n;
}
if (meets(4) !== 0) fails.push('villager at exactly 4.0 from the bell must not meet (strict <)');
if (meets(3.99) === 0) fails.push('villager at 3.99 must meet'); else breaks++;
if (meets(4.01) !== 0) fails.push('4.01 must not meet'); else breaks++;
if (fails.length) { console.log('FAIL vbboundcheck\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`PASS 3 assertions, 0 failures (${breaks} breaks caught) — strict < at the 4.0 gate`);
