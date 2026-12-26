#!/usr/bin/env node
// tntwatercheck.mjs -- #13172: TntEntity.tick() runs updateWaterState() after move() while the fuse is live
// (it skips Entity.baseTick, so the current's push happens there and only there).
// Driven through EntityList.tick. Anti-vacuity: three edited engines must fail.
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
console.log('tntwatercheck -- #13172, primed TNT is pushed by flowing water via Tnt.tick');

function run(patch) {
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  const M = loadEngine({ extra: ['07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07zc_tnt.js'], patch });
  M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
  M.Entities.init();
  M.World = M.World || { getBlock: () => 0 };
  const S = M.States, Ph = M.Physics;
  // water states by fill amount (fluidAmt/9 = surface height); 8 = full source
  const wat = {};
  for (let i = 0; i < S.fluidKind.length; i++) if (S.fluidKind[i] === 1 && !wat[S.fluidAmt[i]]) wat[S.fluidAmt[i]] = i;
  ok(wat[8] && wat[4], 'no water states found');
  const FLOOR = 64; let water = true;
  Ph.shapeAt = (x, y) => (y < FLOOR ? Ph.FULL_CUBE : null);
  Ph.solidAt = (x, y, z) => Ph.shapeAt(x, y, z) !== null;
  Ph.grounded = (x, y, z, d) => y - d < FLOOR;
  Ph.blockAt = (x, y, z) => {
    if (!water || y !== FLOOR || x > 1) return 0;
    return x === 0 ? wat[8] : wat[4];        // level falls toward +x: the flow points +x
  };
  M.EntityList.init();
  M.Tnt.ready = true; M.Tnt.explode = () => { M.exploded = true; };
  const EL = M.EntityList;
  const mk = (fuse) => { EL.clear(); const e = EL.spawn('tnt', 1.5, FLOOR, 0.5); e.fuse = fuse; e.vx = e.vz = 0; return e; };
  let e = mk(80); EL.tick();
  const vWater = e.vx;
  ok(vWater > 0, `TNT in flowing water got vx ${vWater}, expected a push toward +x`);
  ok(vWater < 0.02, `vx ${vWater} after one tick: pushed more than once (one push is 0.014, applied after the move)`);
  water = false; e = mk(80); EL.tick();
  ok(e.vx === 0 && e.vz === 0, `TNT in air got vx ${e.vx}, vz ${e.vz}`);
  water = true; e = mk(1); EL.tick();
  ok(e.removed === true && e.vx === 0, `fuse-expiring tick must not push (vx ${e.vx})`);
  return fails;
}

const good = run();
good.forEach((f) => console.log('  FAIL ' + f));
let breaks = 0;
const brk = (name, patch) => { const f = run(patch); if (f.length) { breaks++; console.log('  break caught: ' + name); } else console.log('  BREAK NOT CAUGHT: ' + name); };
brk('no push in Tnt.tick', (f, s) => f === '07zc_tnt.js' ? s.replace('NS.Physics.fluidPush(e);', '') : s);
brk('push also pre-move generic', (f, s) => f === '07i_entitylist.js' ? s.replace("&& e.type !== 'tnt') Ph.fluidPush", ') Ph.fluidPush') : s);
brk('pushed twice in Tnt.tick', (f, s) => f === '07zc_tnt.js' ? s.replace('NS.Physics.fluidPush(e);', 'NS.Physics.fluidPush(e); NS.Physics.fluidPush(e);') : s);
if (good.length || breaks < 3) { console.log('tntwatercheck FAILED'); process.exit(1); }
console.log(`5 assertions, 0 failures, ${breaks} breaks caught`);
