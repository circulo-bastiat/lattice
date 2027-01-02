#!/usr/bin/env node
// springflowcheck.mjs — #13123: SpringFeature.createAndScheduleFluidTick. A spring (water source walled in but for one air
// cell) written at generation must be woken by Behave.scanNewColumn and flow into its hole, also on the chunk seam.
// ANTI-VACUITY: edits to the real 07b source must each fail this check.
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const A = (f) => join(MCLITE_ROOT, 'assets', f);
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js', '07b_behaviour.js', '07c_blockentity.js',
  '14b_physics.js', '07f_redstone.js', '07h_entities.js', '07i_entitylist.js'];
const breakers = [
  ['seam x skipped', 'for (var lx = 0; lx < 16; lx++) {', 'for (var lx = 1; lx < 15; lx++) {'],
  ['scan never schedules', 'scheduleFluid(wx, wy, wz, st);\n            n++;', 'n++;'],
];
function run(patch, sx, hx) {
  const M = loadEngine({ extra: EXTRA, dom: false, patch });
  const rdj = (f) => JSON.parse(readFileSync(A(f), 'utf8')), b64 = (f) => readFileSync(A(f)).toString('base64');
  M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  M.Recipes.init({ recipes: b64('recipes.bin'), recipesBytes: rdj('recipes.meta.json').jsonBytes });
  M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
  const cells = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
  const w = { get: (x, y, z) => cells.get(key(x, y, z)) || 0, set: (x, y, z, s) => { if (s) cells.set(key(x, y, z), s); else cells.delete(key(x, y, z)); } };
  w.getBlock = w.get; w.setBlock = w.set; w.getLight = () => 240;
  M.Behave.init(w); M.BlockEntities.init(); M.Redstone.init();
  if (M.Entities && M.Entities.init) M.Entities.init();
  if (M.EntityList && M.EntityList.init) M.EntityList.init();
  if (!M.World) M.World = { getBlock: w.get };
  const S = M.States, B = M.Behave, stone = S.stateOf('stone'), water = S.stateOf('water');
  for (let x = -2; x <= 18; x++) for (let y = -2; y <= 3; y++) for (let z = 6; z <= 10; z++) w.set(x, y, z, stone);
  w.set(sx, 0, 8, water); w.set(hx, 0, 8, 0);
  const sec = M.Section.makeUniform(stone, 0);
  M.Section.setXYZ(sec, sx, 0, 8, water); M.Section.setXYZ(sec, hx, 0, 8, 0);
  const sections = []; sections[4] = sec;           // y0 = 4*16 - 64 = 0
  B.scanNewColumn(0, 0, sections);
  for (let i = 0; i < 40; i++) B.tick();
  return w.get(hx, 0, 8) !== 0;
}
function scene(patch) {
  const fails = []; let pass = 0;
  for (const [sx, hx, nm] of [[8, 9, 'interior'], [0, 1, 'west seam'], [15, 14, 'east seam']]) {
    if (run(patch, sx, hx)) pass++; else fails.push(nm + ' spring did not flow');
  }
  return { pass, fails };
}
const base = scene(undefined);
let caught = 0;
for (const [nm, a, b] of breakers) {
  const r = scene((file, src) => /07b_behaviour/.test(file) ? src.split(a).join(b) : src);
  if (r.fails.length) caught++; else console.log('  NOT CAUGHT:', nm);
}
console.log(`springflowcheck: ${base.pass} pass, ${base.fails.length} fail, ${caught} breaks caught`);
for (const f of base.fails) console.log('  FAIL', f);
process.exit(base.fails.length || caught < breakers.length ? 1 : 0);
