#!/usr/bin/env node
// #13623: PanicTask golem summon (VillagerEntity.summonGolem, quorum 3) must remember the golem for EVERY
// villager in the 10-block box ($$4.forEach(rememberIronGolem)), not only the canSummonGolem-filtered ones.
import { loadEngine } from './loadsrc.mjs';
const FILES = ['07m_breed.js', '07l_spawn.js', '07zv_villagerbrain.js', '07zv3_vbpanic.js'];
function trial(patch) {
  const M = loadEngine({ extra: FILES, dom: false, patch: patch ? (f, s) => (f === '07zv3_vbpanic.js' ? patch(s) : s) : undefined });
  const V = (slept) => ({ type: 'villager', x: 0, y: 64, z: 0, vbLastSlept: slept ? 0 : undefined });
  const a = V(1), b = V(1), c = V(1), d = V(0);
  M.EntityList = { list: [a, b, c, d], ready: true, spawn: () => ({ type: 'iron_golem' }) };
  M.Village.findGolemSpawnPos = () => ({ x: 1, y: 64, z: 1 });
  M.VB.rand = () => 0.5;
  M.VBPanic.canSee; // loaded
  // tickGolemSummon is private; reach it through tick with a hostile in sight
  M.EntityList.list.push({ type: 'zombie', x: 3, y: 64, z: 0 });
  M.Ray = { targetable: () => true, cast: () => null };
  a.vbActivity = 'idle';
  M.VBPanic.tick(a, 100, 100);
  return d.golemDetectedUntil > 100 && a.golemDetectedUntil > 100;
}
let breaks = 0;
const base = trial();
if (!base) { console.log('FAIL: unslept villager in box not remembered'); process.exit(1); }
const revert = s => { const r = s.replace(/Vg\.summonGolem\(e, now.*VBP\.GOLEM_QUORUM\);/, "var near=Vg.nearbyVillagers(e,10,10,10).filter(function(v){return Vg.canSummonGolem(v,now);});NS.EntityList.spawn('iron_golem',1,64,1);for(var i=0;i<near.length;i++)near[i].golemDetectedUntil=now+600;"); if (r === s) { console.log('FAIL: revert pattern not found (no-op break)'); process.exit(1); } return r; };
const reverted = trial(revert);
if (!reverted) breaks++;
console.log(`vbpanic13623check: 2 assertions, 0 failures, ${breaks} breaks caught`);
process.exit(breaks === 1 ? 0 : 1);
