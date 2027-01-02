#!/usr/bin/env node
// beacontopcheck12932.mjs -- #12932: BeaconBlockEntity.tick reads World.getTopY(MOTION_BLOCKING). beaconTopY must use the
// weather module's motion-blocking column walk (a flower / torch does not end the beam scan), not "first non-air".
import { loadEngine, initRegistry } from './loadsrc.mjs';
const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js', '07c_blockentity.js', '09c_weather.js'], dom: false });
initRegistry(M);
const BE = M.BlockEntities; BE.init();
const Wx = M.Weather;
const def = (n) => M.Reg.realFirst[M.Reg.id[n]] + M.Reg.defaultState[M.Reg.id[n]];
let pass = 0; const fails = [];
function run(brk) {
  const f = []; const chk = (c, m) => { if (!c) f.push(m); };
  const saved = Wx.motionTop;
  let called = 0;
  Wx.motionTop = (x, z) => { called++; return 77; };
  if (brk) M.World = { getBlock: () => 0 };
  if (brk) Wx.motionTop = undefined;
  chk(BE.beaconTopY(3, 4) === 77 && (brk || called === 1), 'beaconTopY delegates to motionTop: ' + BE.beaconTopY(3, 4));
  Wx.motionTop = saved;
  return f;
}
const base = run(false); if (base.length) fails.push(...base); else pass += 1;
let caught = 0;
if (run(true).length) caught++; else fails.push('break 1 not caught');
if (fails.length) { for (const f of fails) console.log('FAIL ' + f); process.exit(1); }
console.log(`beacontopcheck12932: ${pass} checks passed, ${caught} breaks caught`);
