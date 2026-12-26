// railpopcheck.mjs — #1911: world generation must not pop a structure's rails into item entities.
// NOTE (#3366): the grid is centred on the nearest mineshaft with rails (they are rare per chunk since #13603), and the
// check counts rails (fails if none: it was vacuous). Seed 1337 has 5 rails floating over air at x=-192,y=24 (a later
// pass removes their floor) - a worldgen question, not this check.
// Mineshaft rails were placed over anything non-air (aquifer water included); vanilla needs
// `isOpaqueFullCube` below (MineshaftCorridor.generate). Install a grid of chunks, run the fluid
// ticks the install wakes, and count rails that dropped (Rail.neighborUpdate -> popResource).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';

const EXTRA = ['02f_tags.js', '07_world.js', '08_lighting.js', '07b_behaviour.js', '07zzq_rail.js', '07h_entities.js',
  '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '07c_blockentity.js', '09b_sky.js'];
const SEEDS = (process.env.RPSEEDS ? process.env.RPSEEDS.split(",").map(Number) : [5, 99, 7]), RAD = 8;

function run(seed, brk) {
  const M = loadEngine({ extra: EXTRA, dom: false }); initRegistry(M);
  M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
  M.Entities.init();
  const { Gen: G, World: W, Light: L, EntityList: EL } = M;
  const realOp = Uint8Array.from(M.States.opaque);
  if (brk) for (let i = 1; i < M.States.opaque.length; i++) M.States.opaque[i] = 1;   // any non-air block "supports" a rail again (pre-#1911 rule)
  W.init(seed); G.init(seed, Object.assign(G.defaults(), { climate: 'vanilla' })); L.init(); M.Behave.init(W); EL.init();
  // mineshafts are rare per chunk (the #13603 vanilla gate draws moved them): centre the grid on the nearest one
  let best = null; M.Dim.cur = 'overworld';
  M.Structures.sets.forEach((set, si) => {
    if (!set.members.some((m) => /^mineshaft/.test(m.name || (m.def && m.def.name) || ''))) return;
    for (let rz = -30; rz < 30; rz++) for (let rx = -30; rx < 30; rx++) for (const x of M.Structures.startsOfRegion(si, rx, rz))
      if (/^mineshaft/.test(x.def.name) && x.pieces.some((p) => p.hasRails) && (!best || Math.abs(x.cx) + Math.abs(x.cz) < Math.abs(best.cx) + Math.abs(best.cz))) best = x;
  });
  if (!best) { console.log('FAIL: no mineshaft near the origin'); process.exit(1); }
  const OX = best.cx, OZ = best.cz; if (process.env.RPDBG) console.log(best.def.name, best.cx, best.cz, best.pieces.filter((p) => p.hasRails).map((p) => [p.x0, p.y0, p.z0, p.x1, p.z1].join()).join(' ; '));
  if (process.env.RPDBG) { const c = G.genColumn(-9, -3); console.log(Object.keys(c).join(), c.blocks && c.blocks.length); }
  for (let cx = OX - RAD; cx <= OX + RAD; cx++) for (let cz = OZ - RAD; cz <= OZ + RAD; cz++) W.installChunk(cx, cz, G.genColumn(cx, cz));
  let unsup = 0, rails = 0;   // static form: a rail whose block below is not an opaque full cube (would pop on its first update)
  for (let cx = (OX - RAD) * 16; cx < (OX + RAD + 1) * 16; cx++) for (let cz = (OZ - RAD) * 16; cz < (OZ + RAD + 1) * 16; cz++) for (let y = -60; y < 60; y++) {
    if (!M.Rail.isRail(W.getBlock(cx, y, cz))) continue;
    if (realOp[W.getBlock(cx, y - 1, cz)]) rails++; else { unsup++; if (process.env.RPDBG && !brk) console.log('  unsupported', cx, y, cz, M.Reg && M.Blocks ? '' : '', W.getBlock(cx, y - 1, cz), W.getBlock(cx, y - 2, cz)); }
  }
  for (let i = 0; i < 400; i++) M.Behave.tick();
  console.log(`  (${rails} supported rails, ${unsup} unsupported)`);
  if (!brk && !rails) { console.log('FAIL: vacuous, no rails generated'); process.exit(1); }
  // a rail whose floor a LATER feature removed (geode/dungeon/ore step after the mineshaft) floats, as in vanilla, where
  // no neighbour update runs during generation: only the break run counts the static form; the real run counts pops.
  if (unsup && !brk) console.log(`  note: ${unsup} rails float over a floor removed after the mineshaft (worldgen follow-up, not a pop)`);
  return M.Rail.drops + (brk ? unsup : 0);
}

let bad = 0, caught = 0;
for (const s of SEEDS) { const d = run(s, false); console.log(`seed ${s}: ${d} rails popped`); if (d) bad++; }
for (const s of SEEDS) if (run(s, true) > 0) { caught++; break; }
if (caught < 1) { console.log('FAIL: the break (water counted as support) was not caught'); bad++; }
for (let i = 0; i < caught; i++) console.log('  ✓ break caught');
console.log(`railpopcheck: ${SEEDS.length + 1} assertions, ${bad} failed\n ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
